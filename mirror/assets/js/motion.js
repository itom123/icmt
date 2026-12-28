((root) => {
  const EASE = 'cubic-bezier(.65,0,.35,1)';
  const OUT = 'cubic-bezier(.16,1,.3,1)';
  const frames = (stops) => Object.entries(stops).map(([k, v]) => `${k}{${v}}`).join('');
  const squeeze = (stops, end) => Object.fromEntries(Object.entries(stops).map(([k, v]) => [k.split(',').map((p) => `${+(parseFloat(p) * end).toFixed(1)}%`).join(','), v]));
  const leave = (loop, end, stops) => (loop ? frames({ ...squeeze(stops, end), '88%': `${stops['100%']};opacity:1`, '88.1%,100%': `${stops['100%']};opacity:0` }) : frames(stops));
  const rest = (loop, end, stops) => (loop ? frames({ ...squeeze(stops, end), '100%': stops['100%'] }) : frames(stops));

  const still = 'transform:none';
  const go = (v) => `transform:${v}`;
  const acts = {
    hop: { time: 0.8, origin: '24px 42px', stops: { '0%': still, '40%': go('translateY(-6px)'), '72%': go('translateY(1px)'), '100%': still } },
    swing: { time: 1.3, origin: '24px 6px', stops: { '0%': still, '18%': go('rotate(15deg)'), '38%': go('rotate(-12deg)'), '58%': go('rotate(8deg)'), '78%': go('rotate(-4deg)'), '100%': still } },
    spin: { time: 1.2, origin: '24px 24px', stops: { '0%': go('rotate(0deg)'), '100%': go('rotate(360deg)') } },
    beat: { time: 1, origin: '24px 25px', stops: { '0%': still, '20%': go('scale(1.12)'), '42%': still, '62%': go('scale(1.08)'), '100%': still } },
    shake: { time: 0.7, origin: '24px 24px', stops: { '0%': still, '18%': go('translateX(-3px)'), '36%': go('translateX(3px)'), '54%': go('translateX(-2px)'), '72%': go('translateX(2px)'), '100%': still } },
    press: { time: 0.7, origin: '24px 24px', stops: { '0%': still, '35%': go('scale(.86)'), '70%': go('scale(1.04)'), '100%': still } },
    blink: { time: 0.8, origin: '24px 24px', stops: { '0%': still, '40%': go('scaleY(.12)'), '80%': go('scaleY(1.05)'), '100%': still } },
    sway: { time: 2, origin: '24px 24px', stops: { '0%': still, '25%': go('translateX(-3px)'), '75%': go('translateX(3px)'), '100%': still } },
    right: { time: 0.8, origin: '24px 24px', stops: { '0%': still, '45%': go('translateX(5px)'), '100%': still } },
    left: { time: 0.8, origin: '24px 24px', stops: { '0%': still, '45%': go('translateX(-5px)'), '100%': still } },
    up: { time: 0.8, origin: '24px 24px', stops: { '0%': still, '45%': go('translateY(-5px)'), '100%': still } },
    down: { time: 0.8, origin: '24px 24px', stops: { '0%': still, '45%': go('translateY(5px)'), '100%': still } },
    tilt: { time: 1.1, origin: '24px 24px', stops: { '0%': still, '30%': go('rotate(-16deg)'), '62%': go('rotate(8deg)'), '100%': still } },
    nod: { time: 1.6, origin: '24px 44px', stops: { '0%': still, '25%': go('rotate(-8deg)'), '55%': go('rotate(7deg)'), '80%': go('rotate(-3deg)'), '100%': still } },
    look: { time: 1.4, origin: '24px 24px', stops: { '0%': still, '25%': go('translate(-4px,2px)'), '50%': go('translate(1px,-4px)'), '75%': go('translate(4px,2px)'), '100%': still } },
  };
  const casts = {
    spin: 'settings refresh sync loading history compass ball infinity recycle snow goal globe sun fan typhoon tornado wind-power steering-wheel ferris-wheel basketball volleyball tennis baseball bowling cable-drum desk-globe donut cloud-sync full-marks',
    swing: 'bell bell-off alarm key tag hanger lamp badge clock stopwatch umbrella anchor lantern camp-lantern call-bell school-bell doorbell earring necklace price-tag hook fish-hook car-key room-key swing birdcage thermos stethoscope',
    beat: 'heart star sparkle smile bookmark thumbs-up heartbeat fire crown gem bulb magic-wand broadcast wifi signal heart-organ mail-heart file-heart hand-heart user-star love wedding ring flower-mark lungs stomach brain contactless antenna router siren eco candle campfire fireworks laugh new-item co2 radiation mental-care ai',
    shake: 'warning alert phone phone-call trash bug sad ban mute dice battery-low scissors earthquake electric-shock virus angry cry surprise no-photo no-food no-pets no-phone no-parking no-fire no-smoking stop-sign poison drill blender washer chainsaw fax copier shredder printer printer-3d cough headache fever handcuffs file-x cart-remove user-remove drum saw excavator kettle popcorn',
    press: 'cursor pointer button camera check check-circle play play-circle pause stop record power toggle checkbox stamp mouse fullscreen webcam calculator keyboard light-switch stapler fingerprint cart-check mail-check user-check calendar-check file-check clipboard-check checklist vote approval remote game piano card-terminal atm cash-register peace-sign fist',
    blink: 'eye eye-off neutral cat dog baby wink sleepy sleep owl rabbit bear penguin teddy-bear pig cow chicken sheep horse frog robot face-id eyelash eye-test eye-drops glasses goggles bird snowman',
    sway: 'cloud partly-cloudy moon ship wave fish rain wind bath yacht cargo-ship fishing-boat shrimp crab octopus squid turtle whale tsunami flood hot-spring heavy-rain koinobori kite ghost butterfly ladybug dragonfly bee curtain noren laundry cable-car swimming surfing diving snake satellite sauna',
    nod: 'flower sunflower tree pine bamboo tulip rose sprout rice-plant wheat corn cactus christmas-tree bonsai ikebana bouquet flag wave-hand scarecrow leaf maple sakura clover carrot radish senior cane',
    tilt: 'hammer axe pickaxe shovel hoe sickle wrench screwdriver pliers trowel watering-can teapot kitchen-knife frying-pan ladle whisk spoon fork chopsticks cocktail cheers beer wine sake whiskey salt soy-sauce milk brush paint-roller edit broom mop toothbrush razor comb makeup-brush syringe megaphone guitar violin trumpet recorder golf table-tennis badminton magnet eraser bucket',
    right: 'arrow-right chevron-right chevrons-right circle-right to-end caret-right next forward logout login truck car bus train run walk bicycle enter corner-down turn-right swap width shuffle bullet-train subway taxi motorcycle scooter tram ambulance police-car fire-truck garbage-truck dump-truck forklift bulldozer road-roller concrete-mixer tractor food-delivery stroller wheelchair hand-truck pallet conveyor business-trip ski snowboard ice-skate bank-transfer exchange roller-coaster walker share',
    left: 'arrow-left chevron-left chevrons-left circle-left caret-left previous rewind undo turn-left return',
    up: 'arrow-up arrow-up-right arrow-up-left chevron-up chevrons-up circle-up to-top caret-up upload cloud-upload file-upload rocket airplane send trend-up growth height elevator steps takeoff helicopter drone balloon raise-hand price-up escalator stairs ladder sunrise chart-line stock-price',
    down: 'arrow-down arrow-down-right arrow-down-left chevron-down chevrons-down circle-down caret-down download cloud-download file-download trend-down u-turn dropdown drop landing price-down sunset iv-drip faucet shower slide shooting-star',
    look: 'search search-chart zoom-in zoom-out scan target dropper telescope microscope flashlight barcode-scan scanner security-camera',
  };
  const roles = new Map(Object.entries(casts).flatMap(([act, ids]) => ids.split(' ').map((id) => [id, act])));
  const actOf = (id) => roles.get(id) || 'hop';

  const motions = {
    none: { name: 'なし' },
    draw: {
      name: '描く', step: 0.16, once: 0.9, loop: 4, fade: true, ease: EASE,
      parts: (loop) => ({
        line: leave(loop, 0.28, { '0%': 'stroke-dasharray:0 1;opacity:0', '1%': 'opacity:1', '98%': 'stroke-dasharray:1 0', '100%': 'stroke-dasharray:none' }),
        fill: leave(loop, 0.32, { '0%': 'stroke-dasharray:0 1;stroke-width:1.4;fill-opacity:0;opacity:0', '1%': 'opacity:1', '62%': 'stroke-dasharray:1 0;stroke-width:1.4;fill-opacity:0', '100%': 'stroke-dasharray:none;stroke-width:0;fill-opacity:1' }),
        back: leave(loop, 0.32, { '0%,35%': 'transform:translate(-4px,-4px);opacity:0', '100%': still }),
      }),
    },
    build: {
      name: '組む', step: 0.12, once: 0.7, loop: 4, fade: true, ease: OUT,
      parts: (loop) => {
        const f = leave(loop, 0.22, { '0%': 'transform:translate(var(--x),var(--y));opacity:0', '100%': still });
        return { line: f, fill: f, back: f };
      },
    },
    flow: {
      name: '流れる', step: 0.1, once: 1.4, loop: 2.2, ease: 'linear',
      parts: (loop) => {
        const wave = frames({ '0%': 'opacity:1', '50%': 'opacity:.25', '100%': 'opacity:1' });
        const dash = 'stroke-dasharray:.76 .24;stroke-dashoffset:';
        return { line: loop ? frames({ '0%': `${dash}0`, '100%': `${dash}-1` }) : frames({ '0%': `${dash}0`, '99%': `${dash}-1`, '100%': 'stroke-dasharray:none' }), fill: wave, back: wave };
      },
    },
    pulse: {
      name: '脈打つ', step: 0.14, once: 0.9, loop: 1.8, ease: EASE,
      parts: (loop) => ({
        line: rest(loop, 0.6, { '0%': 'stroke-width:var(--w)', '35%': 'stroke-width:var(--lo)', '70%': 'stroke-width:var(--hi)', '100%': 'stroke-width:var(--w)' }),
        fill: rest(loop, 0.6, { '0%': still, '35%': go('scale(.9)'), '70%': go('scale(1.05)'), '100%': still }),
        back: rest(loop, 0.6, { '0%': still, '50%': go('translate(2px,2px)'), '100%': still }),
      }),
    },
    act: { name: 'しぐさ' },
  };

  const css = (id, icon, loop, asked = '') => {
    const m = motions[id];
    if (!m || id === 'none') return '';
    const count = loop ? 'infinite' : '1';
    const name = nameOf(id, icon, loop).split(' ')[1];
    const scope = name + asked;
    const calm = asked ? '' : `@media(prefers-reduced-motion:reduce){.${scope} *{animation:none!important}}`;
    if (id === 'act') {
      const a = acts[actOf(icon)];
      const steady = actOf(icon) === 'spin';
      const time = loop ? +(a.time / (steady ? 0.5 : 0.55)).toFixed(2) : a.time;
      return `.${scope} .icomo__all{transform-box:view-box;transform-origin:${a.origin};animation:${name} ${time}s ${loop && steady ? 'linear' : EASE}${loop ? ' var(--s,0s)' : ''} ${count} both}@keyframes ${name}{${loop && steady ? frames(a.stops) : rest(loop, 0.55, a.stops)}}${calm}`;
    }
    const time = loop ? m.loop : m.once;
    const leaving = loop && m.fade ? `.${scope} .icomo__all{animation:${name}-all ${time}s linear var(--s,0s) infinite both}@keyframes ${name}-all{0%,80%{opacity:1}88%,99.9%{opacity:0}100%{opacity:1}}` : '';
    return `${Object.entries(m.parts(loop)).map(([kind, f]) => `.${scope} .icomo__${kind}{transform-box:view-box;transform-origin:24px 24px;animation:${name}-${kind} ${time}s ${m.ease} ${loop ? 'calc(var(--d,0s) + var(--s,0s))' : 'var(--d,0s)'} ${count} both}@keyframes ${name}-${kind}{${f}}`).join('')}${leaving}${calm}`;
  };
  const nameOf = (id, icon, loop) => `icomo icomo-${id === 'act' ? `act-${actOf(icon)}` : id}${loop ? '' : '-once'}`;

  const slides = [[0, -9], [9, 0], [0, 9], [-9, 0]];
  const time = (id, icon) => (id === 'act' ? acts[actOf(icon)].time : motions[id].once || 0);
  const vars = (id, wait = 0) => (s) => {
    const i = s.order;
    const m = motions[id];
    const [x, y] = slides[i % 4];
    const late = (m.step || 0) * i;
    const list = [`--d:${+((m.fade ? Math.min(late, 0.48) : late) + wait).toFixed(2)}s`];
    if (id === 'build') list.push(`--x:${x}px`, `--y:${y}px`);
    if (id === 'pulse' && s.kind === 'line') list.push(`--w:${+s.w.toFixed(2)}`, `--lo:${+(s.w * 0.55).toFixed(2)}`, `--hi:${+(s.w * 1.25).toFixed(2)}`);
    return list.join(';');
  };

  root.ICOMO_MOTION = { motions, css, nameOf, vars, actOf, time };
})(window);
