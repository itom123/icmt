(() => {
  const { build } = window.ICOMO_CRAFT;
  const zip = window.ICOMO_ZIP;
  const { groups, icons } = window.ICOMO_ICONS;
  const paint = window.ICOMO_PAINT;
  const svg = window.ICOMO_SVG;
  const motion = window.ICOMO_MOTION;

  const TASTES = [
    { id: 'round', name: 'まる線', set: { w: 4, r: 4, g: 2.5, cap: 'round' }, colors: ['#222222', '#1D30F5'] },
    { id: 'angle', name: '角線', set: { w: 4, r: 3, g: 2.5, cap: 'butt' }, colors: ['#0B6B57', '#EE7A2B'] },
    { id: 'gap', name: '切れ目', set: { w: 4, r: 0, g: 2.6, cap: 'butt' }, colors: ['#222222', '#F04E2A'], gap: '切れ目の幅' },
    { id: 'shift', name: 'ずらし面', set: { w: 4, r: 4, g: 3, cap: 'round' }, colors: ['#222222', '#F9B233'], gap: 'ずらす幅' },
    { id: 'solid', name: 'ベタ', set: { w: 4, r: 3, g: 2.2, cap: 'round' }, colors: ['#8C1740', '#E8557A'], only: { medical: ['#222222'] }, gap: 'すき間' },
    { id: 'block', name: '色面', set: { w: 4, r: 0, g: 2.2, cap: 'butt' }, colors: ['#1D30F5', '#F04E2A', '#F5B21A'], gap: 'すき間' },
    { id: 'deep', name: '立体', set: { w: 4, r: 3, g: 3, cap: 'round' }, colors: ['#2FA7E0', '#F5B21A'], gap: '奥行き' },
    { id: 'pen', name: '手書き風', set: { w: 1.8, r: 0.8, g: 0.5, cap: 'round' }, colors: ['#222222', '#5CC3A0'], gap: '線のゆれ', range: { w: [1, 3.4], r: [0, 5], g: [0, 1.4] } },
  ];
  const SWATCHES = [['墨', '#222222'], ['青', '#1D30F5'], ['空', '#2FA7E0'], ['緑', '#0B6B57'], ['若草', '#5CC3A0'], ['黄', '#F5B21A'], ['朱', '#F04E2A'], ['桃', '#E8557A'], ['えんじ', '#8C1740']];
  const RANGES = { w: [2, 5.5], r: [0, 8], g: [1, 4.5] };
  const PNG_SIZES = [128, 256, 512, 1024];
  const HINTS = ['いえ', 'メール', '矢印', 'グラフ', 'お金', '天気'];
  const SHOW = ['home', 'camera', 'crane', 'rice-ball', 'tooth', 'leaf', 'cafe', 'truck', 'chart-bar', 'gift', 'rabbit', 'thunder', 'bicycle', 'book', 'stethoscope', 'umbrella', 'coin', 'fish', 'hospital', 'mail', 'tractor', 'scissors', 'key', 'star', 'shop', 'cat', 'helmet', 'calendar', 'cake', 'heart', 'rocket', 'glasses', 'flower', 'microphone', 'lock', 'snow'];

  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const byId = new Map(icons.map((i) => [i.id, i]));
  const tasteOf = (id) => TASTES.find((t) => t.id === id);

  const KEY = 'icomo-3';
  const store = { tastes: {}, icons: {}, taste: 'round', motion: 'draw', loop: true, move: !calm.matches, last: 'home', picks: [] };
  try {
    const saved = localStorage.getItem(KEY) || '{}';
    if (!/[<>&\\]/.test(saved)) Object.assign(store, JSON.parse(saved));
  } catch (e) { store.tastes = {}; }
  ['tastes', 'icons'].forEach((k) => { if (!store[k] || typeof store[k] !== 'object' || Array.isArray(store[k])) store[k] = {}; });
  store.picks = Array.isArray(store.picks) ? [...new Set(store.picks)].filter((id) => byId.has(id)) : [];
  if (!tasteOf(store.taste)) store.taste = 'round';
  if (!byId.has(store.last)) store.last = 'home';
  if (!motion.motions[store.motion]) store.motion = 'draw';
  let saving = 0;
  const keep = () => {
    clearTimeout(saving);
    saving = setTimeout(() => { try { localStorage.setItem(KEY, JSON.stringify(store)); } catch (e) { saving = 0; } }, 300);
  };

  const state = { view: 'library', icon: store.last, scope: 'one', part: 'all', code: 'svg', picking: false, group: '', words: '', scroll: 0 };
  const FORMS = { wide: [5, 3, 2], left: [3, 2], right: [3, 2] };
  const KINDS = ['draw', 'build'];
  let was = '';
  let side = 0;
  const formOf = (count) => {
    side += 1;
    was = count >= 55 && was !== 'wide' ? 'wide' : ['left', 'right'][side % 2];
    return was;
  };
  const sets = groups.map((g, n) => {
    const own = icons.filter((i) => i.group === g.id);
    const lead = (g.lead || []).map((id) => byId.get(id)).filter(Boolean);
    return { id: g.id, name: g.name, n, form: formOf(own.length), list: [...lead, ...own.filter((i) => !lead.includes(i))], tiles: [], near: false };
  });
  const line = sets.flatMap((g) => g.list);
  const revs = new Map();
  const bump = (k) => revs.set(k, (revs.get(k) || 0) + 1);
  const made = new Map();

  const styleOf = (id, taste) => {
    const base = tasteOf(taste);
    const all = store.tastes[taste] || {};
    const own = (store.icons[id] || {})[taste] || {};
    return { set: { ...base.set, ...all.set, ...own.set }, colors: base.colors.map((c, i) => (own.colors || [])[i] || (all.colors || [])[i] || ((base.only || {})[id] || [])[i] || c) };
  };
  const keyOf = (id, taste) => `${id}|${taste}|${revs.get(taste) || 0}|${revs.get(`${id}|${taste}`) || 0}`;
  const partsOf = (id, taste) => {
    const key = keyOf(id, taste);
    if (made.has(key)) return made.get(key).parts;
    const style = styleOf(id, taste);
    const parts = build(byId.get(id), taste, style.set).map((p) => ({ ...p, hex: style.colors[p.color] || style.colors[1] }));
    if (made.size > icons.length * TASTES.length + 400) made.clear();
    made.set(key, { parts });
    return parts;
  };
  const hexOf = (p) => p.hex;
  const heavy = (id, taste) => svg.needs(partsOf(id, taste)) && !window.paper;
  const shapesOf = (id, taste) => {
    const parts = partsOf(id, taste);
    const memo = made.get(keyOf(id, taste));
    memo.shapes = memo.shapes || svg.shapesOf(parts, hexOf, false);
    return memo.shapes;
  };

  const sheets = new Set();
  const learn = (id, icon, loop, asked) => {
    const name = motion.nameOf(id, icon, loop).split(' ')[1];
    const key = `${name}${asked ? '!' : ''}`;
    if (!sheets.has(key)) {
      const sheet = new CSSStyleSheet();
      sheet.replaceSync(motion.css(id, icon, loop, asked ? '.play' : ''));
      document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
      sheets.add(key);
    }
    return name;
  };
  const longOf = (id, icon, count) => motion.time(id, icon) + count * (motion.motions[id].step || 0);
  const play = (el, id, icon, { loop = false, asked = false } = {}) => {
    if (!el || id === 'none' || (calm.matches && !asked)) return;
    const name = learn(id, icon, loop, asked);
    el.setAttribute('class', `icomo ${name}${asked ? ' play' : ''}`);
    clearTimeout(el.rest);
    if (!loop) el.rest = setTimeout(() => el.setAttribute('class', 'icomo'), (longOf(id, icon, 8) + 1.2) * 1000);
  };
  const liveOf = (id, taste, wait = 0) => svg.live(shapesOf(id, taste), motion.vars(store.motion === 'none' ? 'draw' : store.motion, wait));

  const grid = $('.js-grid');
  const listBox = $('.p-list');
  const scroll = document.scrollingElement;
  const heroBox = $('.js-hero');
  const narrow = matchMedia('(max-width: 767px)');
  const tiles = new Map();
  const dirty = new Set();
  let waiting = [];
  let working = 0;
  let order = 0;

  const drawTile = (t, wait) => {
    const big = Boolean(t.li.dataset.big);
    const show = wait !== undefined && store.move;
    const kind = big ? t.kind : 'draw';
    t.ico.innerHTML = svg.live(shapesOf(t.id, store.taste), motion.vars(kind, show && !big ? wait : 0));
    if (big && store.move) {
      if (t.turn === undefined) { t.turn = order % 3; order += 1; }
      t.ico.style.setProperty('--s', `${t.turn * -1.3}s`);
      play(t.ico.firstElementChild, kind, t.id, { loop: true, asked: calm.matches });
    }
    if (!big && show) play(t.ico.firstElementChild, 'draw', t.id, { asked: calm.matches });
    t.key = keyOf(t.id, store.taste);
    dirty.delete(t.id);
  };
  const seen = (el) => { const r = el.getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight ? r : null; };
  const inView = () => sets.filter((g) => !g.el.hidden && (state.words || seen(g.el))).flatMap((g) => g.tiles).filter((t) => {
    const r = !t.li.hidden && seen(t.li);
    if (r) { t.x = r.left; t.y = Math.max(r.top, 0); }
    return r;
  });
  const waveOf = (t) => (t.x + t.y * 1.4) / 2600;
  const rankOf = (t) => (t.li.hidden || t.set.el.hidden ? 2 : state.words || t.set.near ? 0 : 1);
  const later = window.requestIdleCallback ? (f) => requestIdleCallback(f, { timeout: 400 }) : (f) => setTimeout(f, 30);
  const rest = () => {
    const end = performance.now() + (waiting.length && rankOf(waiting[0]) ? 5 : 9);
    while (waiting.length && performance.now() < end) {
      const t = waiting.shift();
      if (dirty.has(t.id)) drawTile(t);
    }
    working = 0;
    kick();
  };
  const kick = () => {
    if (working || !waiting.length) return;
    working = 1;
    if (rankOf(waiting[0])) later(rest); else requestAnimationFrame(rest);
  };
  const lineUp = () => {
    waiting = [...dirty].map((id) => tiles.get(id)).sort((a, b) => rankOf(a) - rankOf(b));
    kick();
  };
  const watch = new IntersectionObserver((list) => {
    list.forEach((e) => { sets[e.target.dataset.n].near = e.isIntersecting; });
    if (dirty.size) lineUp();
  }, { rootMargin: '80% 0px' });
  const drawTiles = async (wave) => {
    const { taste } = store;
    if (icons.some((i) => heavy(i.id, taste))) {
      try { await svg.load(); } catch (e) { say('変換に使うファイルを読み込めませんでした。ページを開き直してください。'); return; }
      if (taste !== store.taste) return;
    }
    dirty.clear();
    icons.forEach((i) => { if (tiles.get(i.id).key !== keyOf(i.id, taste)) dirty.add(i.id); });
    if (state.view === 'library') inView().forEach((t) => { if (wave || dirty.has(t.id)) drawTile(t, wave ? waveOf(t) : undefined); });
    lineUp();
  };
  const sizeUp = (t, size) => {
    const now = size ? String(size) : '';
    if ((t.li.dataset.big || '') === now) return;
    if (now) t.li.dataset.big = now; else delete t.li.dataset.big;
    t.key = '';
    dirty.add(t.id);
  };
  const arrange = (count) => {
    const flat = Boolean(state.words);
    grid.toggleAttribute('data-flat', flat);
    sets.forEach((g) => {
      const form = narrow.matches && g.form === 'wide' ? 'left' : g.form;
      if (flat) delete g.grid.dataset.form; else g.grid.dataset.form = form;
      if (!flat) g.tiles.forEach((t, n) => sizeUp(t, FORMS[form][n]));
    });
    if (flat) tiles.forEach((t) => sizeUp(t, t.li.hidden ? 0 : count <= 6 ? 3 : count <= 24 ? 2 : 0));
  };
  narrow.addEventListener('change', () => filter());

  const SPOTS = ['8', '5', '3', '2', '1a', '1b'];
  const BEATS = [0, 0.5, 0.81, 1, 1.12, 1.19];
  const goldBox = $('.js-gold-list');
  const models = SHOW.filter((id) => byId.has(id));
  let scene = 0;
  let next = 0;
  const drawSpot = (el, n, wait) => {
    const taste = TASTES[(n + scene) % TASTES.length].id;
    const id = models[(scene * SPOTS.length + n) % models.length];
    const kind = ['round', 'angle', 'gap', 'pen'].includes(taste) ? 'draw' : 'build';
    const ico = $('.p-gold__ico', el);
    el.dataset.id = id;
    el.dataset.taste = taste;
    el.setAttribute('aria-label', `${byId.get(id).name}・${tasteOf(taste).name}`);
    ico.innerHTML = svg.live(shapesOf(id, taste), motion.vars(kind, wait));
    if (store.move) play(ico.firstElementChild, kind, id, { asked: calm.matches });
  };
  const turnGold = () => {
    clearTimeout(next);
    if (!store.move) return;
    next = setTimeout(() => {
      const busy = document.hidden || state.view !== 'library' || !seen(goldBox) || goldBox.matches(':hover, :focus-within');
      if (busy) { turnGold(); return; }
      scene += 1;
      $$('.js-gold-spot').forEach((el, n) => {
        const out = $('.p-gold__ico', el).animate([{ opacity: 1 }, { opacity: 0 }], { duration: 320, delay: BEATS[n] * 420, fill: 'forwards' });
        out.onfinish = () => { drawSpot(el, n, BEATS[n] * 0.58); out.cancel(); };
      });
      turnGold();
    }, 6500);
  };
  const drawGold = async () => {
    const spots = $$('.js-gold-spot');
    const list = spots.map((el, n) => [el, n]);
    const hard = ([, n]) => heavy(models[(scene * SPOTS.length + n) % models.length], TASTES[(n + scene) % TASTES.length].id);
    const wait = list.filter(hard);
    list.filter((v) => !wait.includes(v)).forEach(([el, n]) => drawSpot(el, n, BEATS[n]));
    if (wait.length) {
      try { await svg.load(); } catch (e) { return; }
      wait.forEach(([el, n]) => drawSpot(el, n, Math.max(0, BEATS[n] - 0.3)));
    }
    turnGold();
  };
  const setMove = (on) => {
    store.move = on;
    keep();
    document.body.dataset.move = on ? 'on' : 'off';
    $('.js-stop').setAttribute('aria-pressed', String(!on));
  };

  const say = (text) => { $('.js-say').textContent = text; };
  const copyText = async (text) => {
    try { await navigator.clipboard.writeText(text); return true; } catch (e) {
      const area = document.createElement('textarea');
      area.value = text;
      area.className = 'c-hide';
      const host = $('dialog[open]') || document.body;
      host.append(area);
      area.select();
      const ok = document.execCommand('copy');
      area.remove();
      return ok;
    }
  };
  const flash = (btn, ok, label) => {
    const el = $('.js-copy-label', btn);
    const text = ok ? 'コピーしました' : 'コピーできませんでした';
    say(label ? `${label}を${text}` : text);
    if (ok) btn.dataset.done = '1';
    if (el) { el.dataset.was = el.dataset.was || el.textContent; el.textContent = text; }
    clearTimeout(btn.wait);
    btn.wait = setTimeout(() => {
      delete btn.dataset.done;
      if (el) { el.textContent = el.dataset.was; delete el.dataset.was; }
    }, 1800);
  };
  const motionOf = (id) => (store.motion === 'none' ? null : { css: motion.css(store.motion, id, store.loop), name: motion.nameOf(store.motion, id, store.loop), vars: motion.vars(store.motion) });
  const codeOf = async (id, { moving = false, outline = false, react = false } = {}) => {
    const parts = partsOf(id, store.taste);
    if (svg.needs(parts, outline)) await svg.load();
    const shapes = svg.shapesOf(parts, hexOf, outline);
    const move = moving ? motionOf(id) : null;
    if (react) return svg.react(shapes, { id, title: byId.get(id).name, motion: move && { ...move, key: `${id}-${store.taste}` } });
    return svg.markup(shapes, { title: byId.get(id).name, motion: move });
  };
  const copyIcon = async (btn, id, options) => {
    let ok = false;
    try {
      const code = codeOf(id, options);
      if (window.ClipboardItem && navigator.clipboard && navigator.clipboard.write) {
        try {
          await navigator.clipboard.write([new ClipboardItem({ 'text/plain': code.then((c) => new Blob([c], { type: 'text/plain' })) })]);
          ok = true;
        } catch (e) { ok = await copyText(await code); }
      } else ok = await copyText(await code);
    } catch (e) { ok = false; }
    flash(btn, ok, byId.get(id).name);
    if (ok) count('コピー', options && options.moving ? 'motion' : 'svg', { アイコン: byId.get(id).name });
  };
  const SENT_AS = { svg: 'SVG', motion: '動きつきSVG', react: 'React', 'react-move': 'React・動きつき' };
  const count = (name, kind, what) => {
    if (window.ICOMO_VISIT) window.ICOMO_VISIT(name, { ...what, テイスト: tasteOf(store.taste).name, 形式: SENT_AS[kind] || `PNG ${kind}px` });
  };
  const saveBlob = (blob, name) => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    say(`${name}を保存しました`);
  };

  let turn = 0;
  const drawHero = async (moving, asked) => {
    turn += 1;
    const mine = turn;
    if (TASTES.some((t) => heavy(state.icon, t.id))) {
      try { await svg.load(); } catch (e) { say('変換に使うファイルを読み込めませんでした。ページを開き直してください。'); return; }
      if (mine !== turn) return;
    }
    heroBox.innerHTML = liveOf(state.icon, store.taste);
    if (moving) play(heroBox.firstElementChild, store.motion, state.icon, { loop: store.loop, asked });
    $$('.js-real').forEach((el) => { el.innerHTML = svg.live(shapesOf(state.icon, store.taste), motion.vars('draw'), el.dataset.size); });
    $$('.js-sample').forEach((el) => {
      el.innerHTML = svg.live(shapesOf(state.icon, el.dataset.taste), motion.vars('draw'));
    });
  };
  const drawTasteChips = () => $$('.js-chip').forEach((el) => {
    const { taste } = el.dataset;
    if (!heavy('home', taste)) el.innerHTML = svg.live(shapesOf('home', taste), motion.vars('draw'));
  });

  const adjust = $('.js-adjust');
  const optHtml = (name, items, now) => items.map(([v, label, hex]) => `<label class="c-opt"><input type="radio" name="${name}" value="${v}"${v === now ? ' checked' : ''}>${hex ? `<span class="c-opt__dot" style="--c:${hex}"></span>` : ''}<span>${label}</span></label>`).join('');
  const wide = () => state.view === 'library' || state.scope === 'all';
  const PARTS = [['base', 'ベース', [0]], ['accent', 'アクセント', [1, 2]]];
  const targets = () => {
    const { colors } = styleOf(wide() ? '' : state.icon, store.taste);
    const used = new Set(wide() ? colors.map((c, i) => i) : partsOf(state.icon, store.taste).map((p) => p.color));
    return PARTS.map(([key, name, list]) => [key, name, [...new Set(list.filter((i) => used.has(i)).map((i) => colors[i]))]]).filter(([, , list]) => list.length);
  };
  const partOf = (key) => (partsOf(state.icon, store.taste).find((p) => p.key === key).color ? 'accent' : 'base');
  const markPart = (key = state.part, stay = false) => {
    clearTimeout(heroBox.wait);
    if (state.view !== 'studio' || key === 'all') { delete heroBox.dataset.pick; return; }
    $$('path', heroBox).forEach((p) => { if (partOf(p.dataset.key) === key) p.dataset.on = '1'; else delete p.dataset.on; });
    heroBox.dataset.pick = '1';
    if (!stay) heroBox.wait = setTimeout(() => { delete heroBox.dataset.pick; }, 700);
  };
  const syncAdjust = () => {
    const taste = tasteOf(store.taste);
    const list = targets();
    if (state.part !== 'all' && !list.some(([k]) => k === state.part)) state.part = 'all';
    const { set } = styleOf(wide() ? '' : state.icon, store.taste);
    const listView = state.view === 'library';
    $('.js-scope-row').hidden = listView;
    $('.js-motion-row').hidden = listView;
    $('.js-play-row').hidden = listView || store.motion === 'none';
    $('.js-scope').innerHTML = optHtml('scope', [['one', 'このアイコンだけ'], ['all', `${icons.length}種ぜんぶ`]], state.scope);
    $('.js-panel-ttl').textContent = `${taste.name}の全アイコンを調整`;
    $('.js-part').innerHTML = optHtml('part', [...(list.length > 1 ? [['all', '全体']] : []), ...list.map(([k, name, [hex]]) => [k, name, hex])], list.length > 1 ? state.part : list[0][0]);
    const picked = [...new Set(list.filter(([k]) => state.part === 'all' || k === state.part).flatMap(([, , c]) => c))];
    const now = (picked.length === 1 ? picked[0] : '').toUpperCase();
    $('.js-swatch').innerHTML = SWATCHES.map(([name, c]) => `<button class="c-color__chip" type="button" data-color="${c}" aria-label="${name}" aria-pressed="${c === now}" style="--c:${c}"></button>`).join('');
    $('.js-color').value = (now || picked[0]).toLowerCase();
    if (document.activeElement !== $('.js-hex')) { $('.js-hex').value = now; $('.js-hex').placeholder = now ? '' : '複数の色'; }
    $$('.js-range').forEach((row) => {
      const k = row.dataset.key;
      const input = $('input', row);
      const [low, high] = (taste.range || {})[k] || RANGES[k];
      input.min = low;
      input.max = high;
      input.value = set[k];
      $('output', row).textContent = (+input.value).toFixed(1);
      row.hidden = k === 'g' && !taste.gap;
    });
    $('.js-gap-ttl').textContent = taste.gap || 'すき間';
    $('.js-cap').innerHTML = optHtml('cap', [['round', '丸い'], ['butt', '平ら']], set.cap);
    $('.js-motion').innerHTML = optHtml('motion', Object.entries(motion.motions).map(([k, m]) => [k, m.name]), store.motion);
    $('.js-loop').checked = store.loop;
    $('.js-copy-motion').hidden = store.motion === 'none';
  };

  let again = 0;
  const changed = () => {
    bump(wide() ? store.taste : `${state.icon}|${store.taste}`);
    keep();
    drawTiles(false);
    if (state.view !== 'studio') { drawTasteChips(); return; }
    drawHero(false);
    clearTimeout(again);
    if (store.loop) again = setTimeout(() => drawHero(true), 900);
  };
  const slotFor = () => {
    if (wide()) {
      store.tastes[store.taste] = store.tastes[store.taste] || {};
      return store.tastes[store.taste];
    }
    store.icons[state.icon] = store.icons[state.icon] || {};
    store.icons[state.icon][store.taste] = store.icons[state.icon][store.taste] || {};
    return store.icons[state.icon][store.taste];
  };
  const setValue = (k, v) => {
    const slot = slotFor();
    slot.set = { ...slot.set, [k]: v };
    changed();
  };
  const setColor = (hex) => {
    const slot = slotFor();
    const c = hex.toUpperCase();
    const list = PARTS.filter(([k]) => state.part === 'all' || state.part === k).flatMap(([, , n]) => n);
    slot.colors = [0, 1, 2].map((i) => (list.includes(i) ? c : (slot.colors || [])[i] || null));
    changed();
  };

  adjust.addEventListener('submit', (e) => e.preventDefault());
  adjust.addEventListener('input', (e) => {
    const el = e.target;
    if (el.type === 'range') {
      setValue(el.closest('.js-range').dataset.key, +el.value);
      $('output', el.parentNode).textContent = (+el.value).toFixed(1);
      return;
    }
    if (el.matches('.js-color')) { setColor(el.value); syncAdjust(); return; }
    if (el.matches('.js-hex')) {
      const v = el.value.normalize('NFKC').trim().replace(/^#?/, '#');
      const full = /^#[0-9a-f]{3}$/i.test(v) ? `#${[...v.slice(1)].map((c) => c + c).join('')}` : v;
      if (/^#[0-9a-f]{6}$/i.test(full)) { setColor(full); syncAdjust(); }
    }
  });
  adjust.addEventListener('change', (e) => {
    const el = e.target;
    const refocus = () => { const same = $(`input[name="${el.name}"][value="${el.value}"]`, adjust); if (same) same.focus({ preventScroll: true }); };
    if (el.name === 'scope') { state.scope = el.value; state.part = 'all'; syncAdjust(); refocus(); }
    if (el.name === 'part') { state.part = el.value; syncAdjust(); refocus(); markPart(); }
    if (el.name === 'cap') setValue('cap', el.value);
    if (el.name === 'motion') { store.motion = el.value; keep(); syncAdjust(); refocus(); drawHero(true, true); }
    if (el.matches('.js-loop')) { store.loop = el.checked; keep(); drawHero(true, true); }
    if (el.matches('.js-hex')) syncAdjust();
  });
  adjust.addEventListener('click', (e) => {
    const chip = e.target.closest('[data-color]');
    if (!chip) return;
    const { color } = chip.dataset;
    setColor(color);
    syncAdjust();
    $(`[data-color="${color}"]`, adjust).focus({ preventScroll: true });
  });
  $('.js-part').addEventListener('pointerover', (e) => {
    const opt = e.pointerType === 'mouse' && e.target.closest('.c-opt');
    if (opt) markPart($('input', opt).value, true);
  });
  $('.js-part').addEventListener('pointerleave', () => markPart('all'));
  $('.js-play').addEventListener('click', () => drawHero(true, true));
  $$('.js-reset').forEach((b) => b.addEventListener('click', () => {
    if (wide()) delete store.tastes[store.taste];
    else if (store.icons[state.icon]) delete store.icons[state.icon][store.taste];
    state.part = 'all';
    changed();
    syncAdjust();
    say('初期値に戻しました');
  }));
  $('.js-tabs').addEventListener('click', (e) => {
    const tab = e.target.closest('[data-tab]');
    if (!tab) return;
    $('.js-studio').dataset.tab = tab.dataset.tab;
    $$('[data-tab]', e.currentTarget).forEach((b) => b.setAttribute('aria-pressed', String(b === tab)));
  });

  const tileHtml = (i, n) => `<li class="c-cell js-tile" data-id="${i.id}" style="--i:${n}"><button class="c-cell__btn js-open" type="button"><span class="c-cell__ico" data-act="${motion.actOf(i.id)}"></span><span class="c-cell__name">${i.name}</span></button><button class="c-cell__copy js-quick" type="button" aria-label="${i.name}のSVGをコピー"><svg viewBox="0 0 48 48" aria-hidden="true"><rect x="17" y="17" width="25" height="25" rx="4"/><path d="M10 31H6V6H31V10"/></svg></button></li>`;
  const drawFrame = () => {
    grid.innerHTML = sets.map((g) => `<section class="p-set" data-n="${g.n}" aria-labelledby="set-${g.id}"><h2 class="p-set__ttl" id="set-${g.id}">${g.name}<span>${g.list.length}</span></h2><ul class="p-set__grid">${g.list.map(tileHtml).join('')}</ul></section>`).join('');
    $$('.p-set', grid).forEach((el) => {
      const g = sets[el.dataset.n];
      g.el = el;
      g.grid = $('.p-set__grid', el);
      g.tiles = $$('.js-tile', el).map((li, n) => ({ id: li.dataset.id, li, set: g, kind: KINDS[(g.n + n) % KINDS.length], ico: $('.c-cell__ico', li), key: '' }));
      g.tiles.forEach((t) => tiles.set(t.id, t));
      watch.observe(el);
    });
    goldBox.innerHTML = SPOTS.map((k) => `<button class="p-gold__cell js-gold-spot" type="button" data-cell="${k}"><span class="p-gold__ico"></span></button>`).join('');
    $('.js-cat').innerHTML = [{ id: '', name: 'すべて', list: icons }, ...sets].map((g) => `<li><button class="p-list__cat-btn js-cat-btn" type="button" data-group="${g.id}"><span>${g.name}</span><span>${g.list.length}</span></button></li>`).join('');
    $('.js-taste').innerHTML = TASTES.map((t) => `<label class="c-taste"><input type="radio" name="taste" value="${t.id}"${t.id === store.taste ? ' checked' : ''}><span class="c-taste__ico js-chip" data-taste="${t.id}"></span><span class="c-taste__name">${t.name}</span></label>`).join('');
    $('.js-studio-taste').innerHTML = TASTES.map((t) => `<label class="c-pick"><input type="radio" name="studio-taste" value="${t.id}"${t.id === store.taste ? ' checked' : ''}><span class="c-pick__ico js-sample" data-taste="${t.id}"></span><span>${t.name}</span></label>`).join('');
    $('.js-hint').innerHTML = HINTS.map((w) => `<button class="c-opt js-hint-btn" type="button">${w}</button>`).join('');
  };

  const setTaste = (id) => {
    if (id === store.taste) return;
    store.taste = id;
    state.part = 'all';
    keep();
    $$('input[name="taste"], input[name="studio-taste"]').forEach((i) => { i.checked = i.value === id; });
    syncAdjust();
    drawTiles(state.view === 'library');
    if (state.view === 'studio') drawHero(true);
  };
  $('.js-taste').addEventListener('change', (e) => setTaste(e.target.value));
  $('.js-studio-taste').addEventListener('change', (e) => setTaste(e.target.value));

  const pool = () => {
    const list = line.filter((i) => !tiles.get(i.id).li.hidden && !tiles.get(i.id).set.el.hidden);
    return list.some((i) => i.id === state.icon) && list.length > 1 ? list : line;
  };
  const showIcon = (id) => {
    state.icon = id;
    store.last = id;
    state.part = 'all';
    keep();
    $('.js-name').textContent = byId.get(id).name;
    $('.js-en').textContent = byId.get(id).title;
    const list = pool();
    const n = list.findIndex((v) => v.id === id);
    state.prev = list[(n - 1 + list.length) % list.length].id;
    state.next = list[(n + 1) % list.length].id;
    $('.js-prev').setAttribute('aria-label', `前のアイコン ${byId.get(state.prev).name}`);
    $('.js-next').setAttribute('aria-label', `次のアイコン ${byId.get(state.next).name}`);
    syncAdjust();
    syncPick();
    drawHero(true);
  };

  const tray = $('.js-tray');
  const drawTray = () => {
    const count = store.picks.length;
    const on = state.view === 'library' && $('.js-panel').hidden && (state.picking || count > 0);
    tray.hidden = !on;
    document.body.toggleAttribute('data-tray', on);
    $('.js-tray-txt').textContent = count ? `${count}個 選択中` : '保存したいアイコンを押してください';
    $('.js-bag-open').hidden = !count;
  };
  const markPick = (id) => {
    const { li } = tiles.get(id);
    const on = store.picks.includes(id);
    li.toggleAttribute('data-pick', on);
    if (state.picking) $('.js-open', li).setAttribute('aria-pressed', String(on)); else $('.js-open', li).removeAttribute('aria-pressed');
  };
  const syncPick = () => {
    const on = store.picks.includes(state.icon);
    $('.js-pick').setAttribute('aria-pressed', String(on));
    $('.js-pick span').textContent = on ? '選択中' : '選ぶ';
  };
  const setPicks = (list) => {
    const changing = [...new Set([...store.picks, ...list])].filter((id) => store.picks.includes(id) !== list.includes(id));
    store.picks = list;
    keep();
    changing.forEach(markPick);
    syncPick();
    drawTray();
  };
  const togglePick = (id) => {
    const on = store.picks.includes(id);
    setPicks(on ? store.picks.filter((v) => v !== id) : [...store.picks, id]);
    say(`${byId.get(id).name}を${on ? '外しました' : '選びました'}。${store.picks.length}個 選択中`);
  };
  const setPicking = (on) => {
    state.picking = on;
    document.body.toggleAttribute('data-picking', on);
    $('.js-picking').setAttribute('aria-pressed', String(on));
    icons.forEach((i) => markPick(i.id));
    drawTray();
  };
  $('.js-picking').addEventListener('click', () => {
    closePanel();
    setPicking(!state.picking);
    if (state.picking && scroll.scrollTop < listBox.offsetTop) scroll.scrollTop = listBox.offsetTop;
  });
  $('.js-pick').addEventListener('click', () => togglePick(state.icon));

  const closePanel = () => {
    $('.js-panel').hidden = true;
    drawTray();
    $('.js-panel-open').setAttribute('aria-expanded', 'false');
  };
  const show = (view, id) => {
    const from = state.view;
    if (from === 'library' && view === 'studio') state.scroll = scroll.scrollTop;
    state.view = view;
    closePanel();
    const studio = view === 'studio';
    document.body.dataset.view = view;
    $$('.js-library').forEach((el) => { el.hidden = studio; });
    $('.js-studio').hidden = !studio;
    if (studio) {
      $('.js-dock').append(adjust);
      document.title = `${byId.get(id).name}のアイコン | ICOMO`;
      showIcon(id);
      if (from !== 'studio' || document.activeElement === document.body) $('.js-name').focus({ preventScroll: true });
      else say(byId.get(id).name);
      return;
    }
    turn += 1;
    $('.js-panel-body').append(adjust);
    document.title = 'SVG・PNGのアイコン集 ICOMO';
    if (from === 'studio') {
      scroll.scrollTop = state.scroll;
      drawTiles(false);
      const back = tiles.get(state.icon);
      if (!back.li.hidden && !back.set.el.hidden) $('.js-open', back.li).focus({ preventScroll: true });
    }
  };
  const route = () => {
    const [view, id] = location.hash.replace('#', '').split('/');
    if (view === 'studio') show('studio', byId.has(id) ? id : state.icon);
    else show('library');
  };

  const plain = (v) => v.normalize('NFKC').toLowerCase().replace(/[\u30a1-\u30f6]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));
  const kanji = /[\u4e00-\u9fff]/;
  const hits = (term, words) => words.some((w) => {
    if (w === term) return true;
    if (term.length === 1) return kanji.test(term) ? w.includes(term) : w.startsWith(term);
    return w.includes(term) || ((w.length > 2 || kanji.test(w)) && w.length > 1 && term.includes(w));
  });
  const index = new Map(icons.map((i) => [i.id, [i.name, i.title, i.id, ...i.words].map(plain)]));
  const word = $('.js-word');
  const filter = (moved) => {
    const terms = state.words.split(/[\s、。,]+/).filter(Boolean);
    const strict = icons.some((i) => terms.every((v) => hits(v, index.get(i.id))));
    let count = 0;
    icons.forEach((i) => {
      const t = tiles.get(i.id);
      const ok = !terms.length || terms[strict ? 'every' : 'some']((v) => hits(v, index.get(i.id)));
      t.li.hidden = !ok;
      if (ok && (terms.length || !state.group || i.group === state.group)) count += 1;
    });
    sets.forEach((g) => { g.el.hidden = !terms.length && Boolean(state.group) && g.id !== state.group; });
    arrange(count);
    $$('.js-cat-btn').forEach((b) => { if (b.dataset.group === state.group) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current'); });
    $('.js-num').textContent = terms.length ? `${count}件` : `${count}種`;
    $('.js-clear').hidden = !word.value;
    $('.js-empty').hidden = count > 0;
    if (moved) scroll.scrollTop = listBox.offsetTop;
    if (dirty.size) { inView().forEach((t) => { if (dirty.has(t.id)) drawTile(t); }); lineUp(); }
  };
  const search = (composing) => {
    let text = plain(word.value);
    if (composing) text = text.replace(/[a-z]+$/, '');
    if (text === state.words) return;
    state.words = text;
    if (text) state.group = '';
    filter(true);
  };
  const seek = (text) => { word.value = text; search(false); word.focus(); };
  word.addEventListener('input', (e) => search(e.isComposing));
  word.addEventListener('compositionend', () => search(false));
  $('.js-clear').addEventListener('click', () => seek(''));
  $('.js-hint').addEventListener('click', (e) => { const b = e.target.closest('.js-hint-btn'); if (b) seek(b.textContent); });
  $('.js-search').addEventListener('submit', (e) => {
    e.preventDefault();
    word.blur();
  });
  $('.js-cat').addEventListener('click', (e) => {
    const b = e.target.closest('.js-cat-btn');
    if (!b) return;
    word.value = '';
    state.words = '';
    state.group = b.dataset.group;
    filter(true);
    if (!icons.some((i) => heavy(i.id, store.taste))) inView().forEach((t) => drawTile(t, waveOf(t)));
  });

  grid.addEventListener('pointerover', (e) => {
    if (e.pointerType !== 'mouse') return;
    const li = e.target.closest('.js-tile');
    if (!li || li.contains(e.relatedTarget) || store.motion === 'none') return;
    const t = tiles.get(li.dataset.id);
    if (!t.key || li.dataset.big) return;
    t.ico.innerHTML = liveOf(t.id, store.taste);
    play(t.ico.firstElementChild, store.motion, t.id);
  });
  grid.addEventListener('click', (e) => {
    const li = e.target.closest('.js-tile');
    if (!li) return;
    const quick = e.target.closest('.js-quick');
    if (quick) copyIcon(quick, li.dataset.id);
    else if (state.picking) togglePick(li.dataset.id);
    else if (e.target.closest('.js-open')) location.hash = `#studio/${li.dataset.id}`;
  });

  $('.js-stage').addEventListener('click', (e) => {
    if (e.target.closest('button')) return;
    const hit = e.target.closest('path');
    if (!hit) { drawHero(true, true); return; }
    state.part = partOf(hit.dataset.key);
    syncAdjust();
    markPart();
    say(`${state.part === 'base' ? 'ベース' : 'アクセント'}を選びました`);
  });
  const move = (e, id) => { if (e.detail) e.currentTarget.blur(); location.hash = `#studio/${id}`; };
  $('.js-prev').addEventListener('click', (e) => move(e, state.prev));
  $('.js-next').addEventListener('click', (e) => move(e, state.next));
  addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !$('.js-panel').hidden) { closePanel(); $('.js-panel-open').focus(); return; }
    if (e.key === 'Escape' && state.picking && state.view === 'library' && !$('dialog[open]') && e.target !== word) { setPicking(false); $('.js-picking').focus(); return; }
    if (e.altKey || e.ctrlKey || e.metaKey || $('dialog[open]')) return;
    if (state.view !== 'studio' || e.target.closest('input')) return;
    if (e.key === 'ArrowRight') $('.js-next').click();
    if (e.key === 'ArrowLeft') $('.js-prev').click();
  });
  $('.js-copy').addEventListener('click', (e) => copyIcon(e.currentTarget, state.icon));
  $('.js-copy-motion').addEventListener('click', (e) => copyIcon(e.currentTarget, state.icon, { moving: true }));

  $('.js-panel-open').addEventListener('click', () => {
    const panel = $('.js-panel');
    if (!panel.hidden) { closePanel(); return; }
    state.part = 'all';
    if (scroll.scrollTop < listBox.offsetTop) scroll.scrollTop = listBox.offsetTop;
    panel.hidden = false;
    drawTray();
    $('.js-panel-open').setAttribute('aria-expanded', 'true');
    syncAdjust();
    $('.js-panel-close').focus();
  });
  $('.js-panel-close').addEventListener('click', () => { closePanel(); $('.js-panel-open').focus(); });

  const dialog = $('.js-save');
  const itemsHtml = () => {
    const item = (type, name, note) => `<li><button class="p-save__item" type="button" data-save="${type}"><span>${name}</span><span>${note}</span></button></li>`;
    return item('svg', 'SVG', '拡大しても荒れない')
      + (store.motion === 'none' ? '' : item('motion', '動きつきSVG', `${motion.motions[store.motion].name}・${store.loop ? 'くり返す' : '1回'}`))
      + PNG_SIZES.map((n) => item(n, `PNG ${n}px`, '背景は透明')).join('');
  };
  const fileOf = async (id, type, outline) => {
    const name = `icomo-${id}-${store.taste}`;
    if (type === 'svg' || type === 'motion') {
      const code = await codeOf(id, { outline: type === 'svg' && outline, moving: type === 'motion' });
      return { name: `${name}${type === 'motion' ? `-${store.motion}` : ''}.svg`, blob: new Blob([code], { type: 'image/svg+xml' }) };
    }
    const n = +type;
    const c = document.createElement('canvas');
    c.width = n;
    c.height = n;
    if (store.taste === 'deep') {
      await svg.load();
      paint.shapes(c.getContext('2d'), shapesOf(id, store.taste), n);
    } else paint.draw(c.getContext('2d'), partsOf(id, store.taste), n, hexOf);
    const blob = await new Promise((done) => { c.toBlob(done, 'image/png'); });
    if (!blob) throw new Error('png');
    return { name: `${name}-${n}.png`, blob };
  };
  const drawSave = async () => {
    $('.js-save-list').innerHTML = itemsHtml();
    const kinds = [['svg', 'SVG'], ['react', 'React'], ...(store.motion === 'none' ? [] : [['react-move', 'React・動きつき']])];
    if (!kinds.some(([k]) => k === state.code)) state.code = 'svg';
    $('.js-code-kind').innerHTML = optHtml('code-kind', kinds, state.code);
    await drawCode();
  };
  const drawCode = async () => {
    const code = $('.js-code');
    const kind = state.code;
    const moving = kind === 'react-move';
    try { const text = await codeOf(state.icon, { react: kind !== 'svg', moving, outline: !moving && $('.js-outline').checked }); if (kind === state.code) code.textContent = text; } catch (e) { code.textContent = '変換に使うファイルを読み込めませんでした。ページを開き直してください。'; }
  };
  $('.js-save-open').addEventListener('click', () => { dialog.showModal(); drawSave(); });
  $('.js-save-close').addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', (e) => { if (e.target === dialog) dialog.close(); });
  $('.js-outline').addEventListener('change', drawCode);
  $('.js-code-kind').addEventListener('change', (e) => { state.code = e.target.value; drawCode(); });
  $('.js-code-copy').addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    const { code, icon } = state;
    const ok = await copyText($('.js-code').textContent);
    flash(btn, ok);
    if (ok) count('コピー', code, { アイコン: byId.get(icon).name });
  });
  $('.js-save-list').addEventListener('click', async (e) => {
    const b = e.target.closest('[data-save]');
    if (!b) return;
    try {
      const { name, blob } = await fileOf(state.icon, b.dataset.save, $('.js-outline').checked);
      saveBlob(blob, name);
      count('保存', b.dataset.save, { アイコン: byId.get(state.icon).name });
    } catch (err) { say('保存できませんでした。ページを開き直してください。'); }
  });

  const bag = $('.js-bag');
  const bagState = $('.js-bag-state');
  let packing = 0;
  const drawBag = async () => {
    const { taste, picks } = store;
    $('.js-bag-num').textContent = `${picks.length}個のアイコン`;
    $('.js-bag-taste').innerHTML = optHtml('bag-taste', TASTES.map((t) => [t.id, t.name]), taste);
    $('.js-bag-list').innerHTML = itemsHtml();
    if (picks.some((id) => heavy(id, taste))) {
      try { await svg.load(); } catch (e) { bagState.textContent = '変換に使うファイルを読み込めませんでした。ページを開き直してください。'; return; }
      if (taste !== store.taste || picks !== store.picks) return;
    }
    $('.js-bag-picks').innerHTML = picks.map((id) => `<li><button class="p-save__pick" type="button" data-id="${id}" aria-label="${byId.get(id).name}を外す">${svg.live(shapesOf(id, taste), motion.vars('draw'))}</button></li>`).join('');
  };
  $('.js-bag-open').addEventListener('click', () => { bagState.textContent = ''; bag.showModal(); drawBag(); });
  $('.js-bag-close').addEventListener('click', () => bag.close());
  bag.addEventListener('click', (e) => { if (e.target === bag) bag.close(); });
  bag.addEventListener('close', () => {
    packing += 1;
    $('.js-bag-body').inert = false;
    if (tray.hidden) $('.js-picking').focus({ preventScroll: true });
  });
  $('.js-bag-taste').addEventListener('change', async (e) => {
    const { value } = e.target;
    setTaste(value);
    drawBag();
    $(`.js-bag-taste [value="${value}"]`).focus({ preventScroll: true });
  });
  $('.js-bag-picks').addEventListener('click', (e) => {
    const b = e.target.closest('[data-id]');
    if (!b) return;
    const n = store.picks.indexOf(b.dataset.id);
    togglePick(b.dataset.id);
    if (!store.picks.length) { bag.close(); return; }
    b.parentNode.remove();
    $('.js-bag-num').textContent = `${store.picks.length}個のアイコン`;
    ($$('.p-save__pick', bag)[Math.min(n, store.picks.length - 1)] || $('.js-bag-num')).focus();
  });
  $('.js-bag-clear').addEventListener('click', () => { setPicks([]); bag.close(); say('すべて外しました'); });
  $('.js-bag-list').addEventListener('click', async (e) => {
    const b = e.target.closest('[data-save]');
    if (!b) return;
    const type = b.dataset.save;
    const ids = store.picks;
    packing += 1;
    const mine = packing;
    const files = [];
    let from = performance.now();
    $('.js-bag-body').inert = true;
    bagState.textContent = `作成中 0 / ${ids.length}`;
    try {
      for (const id of ids) {
        const { name, blob } = await fileOf(id, type, $('.js-bag-outline').checked);
        files.push({ name, data: new Uint8Array(await blob.arrayBuffer()) });
        if (performance.now() - from > 60) {
          bagState.textContent = `作成中 ${files.length} / ${ids.length}`;
          await new Promise((next) => { setTimeout(next); });
          from = performance.now();
        }
        if (mine !== packing) return;
      }
      const kind = type === 'svg' ? 'svg' : type === 'motion' ? `svg-${store.motion}` : `png-${type}`;
      const name = `icomo-${store.taste}-${kind}.zip`;
      saveBlob(zip(files), name);
      count('まとめて保存', type, { 個数: files.length });
      bagState.textContent = `${files.length}個を ${name} に保存しました`;
    } catch (err) { bagState.textContent = '保存できませんでした。ページを開き直してください。'; }
    $('.js-bag-body').inert = false;
    b.focus({ preventScroll: true });
  });

  goldBox.addEventListener('click', (e) => {
    const spot = e.target.closest('.js-gold-spot');
    if (!spot) return;
    setTaste(spot.dataset.taste);
    location.hash = `#studio/${spot.dataset.id}`;
  });
  $('.js-stop').addEventListener('click', () => {
    setMove(!store.move);
    drawGold();
    icons.forEach((i) => { if (tiles.get(i.id).li.dataset.big) { tiles.get(i.id).key = ''; dirty.add(i.id); } });
    lineUp();
  });

  const BOUNCE = [[1, 1], [1.26, 0.76], [0.82, 1.22], [1.13, 0.89], [0.94, 1.07], [1.03, 0.98], [1, 1]].map(([x, y], n) => ({ transform: `scale(${x}, ${y})`, offset: [0, 0.16, 0.36, 0.55, 0.72, 0.87, 1][n], easing: 'ease-in-out' }));
  const bounce = (btn) => {
    if (calm.matches) return;
    const ico = $('.c-go__ico', btn);
    ico.getAnimations().forEach((a) => a.cancel());
    ico.animate(BOUNCE, { duration: 760 });
  };
  $$('.c-go').forEach((btn) => {
    btn.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') bounce(btn); });
    btn.addEventListener('click', () => bounce(btn));
  });

  drawFrame();
  setMove(store.move);
  store.picks.forEach(markPick);
  filter();
  drawTasteChips();
  syncAdjust();
  addEventListener('hashchange', route);
  route();
  drawGold();
  drawTiles(true);
  svg.load().then(drawTasteChips, () => 0);
})();
