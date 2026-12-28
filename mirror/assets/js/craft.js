((root) => {
  const engine = root.ICOMO_ENGINE;
  const { read, finish, at, lengthOf, corners, tidy, flat, reach, num } = engine;
  const TAU = Math.PI * 2;

  const dice = (text) => {
    let h = 2166136261;
    for (let i = 0; i < text.length; i += 1) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
    return () => {
      h = Math.imul(h ^ (h >>> 15), 2246822507);
      h = Math.imul(h ^ (h >>> 13), 3266489909);
      h ^= h >>> 16;
      return (h >>> 0) / 4294967296;
    };
  };
  const sway = (roll, amp) => {
    const wave = () => {
      const [a, b, p, q] = [30 + roll() * 16, 14 + roll() * 6, roll() * TAU, roll() * TAU];
      return (s) => amp * (0.68 * Math.sin((s / a) * TAU + p) + 0.32 * Math.sin((s / b) * TAU + q));
    };
    return [wave(), wave()];
  };
  const sample = (c, step) => {
    const list = [];
    let far = 0;
    c.segs.forEach((s) => {
      const len = lengthOf(s);
      const turn = s.t === 'L' ? 0 : Math.abs(s.da) / 0.7;
      const n = Math.max(1, Math.round(len / step), Math.ceil(turn));
      for (let i = 0; i < n; i += 1) { const [x, y] = at(s, i / n); list.push([x, y, far + (len * i) / n]); }
      far += len;
    });
    const [x, y] = at(c.segs[c.segs.length - 1], 1);
    if (!c.closed) list.push([x, y, far]);
    return { list, long: far };
  };
  const curve = (pts, closed) => {
    const n = pts.length;
    const of = (i) => (closed ? pts[(i + n) % n] : pts[Math.max(0, Math.min(n - 1, i))]);
    let d = `M${num(pts[0][0])} ${num(pts[0][1])}`;
    for (let i = 0; i < (closed ? n : n - 1); i += 1) {
      const [a, b, c, e] = [of(i - 1), of(i), of(i + 1), of(i + 2)];
      const span = Math.hypot(c[0] - b[0], c[1] - b[1]);
      const hand = (p, q, s) => {
        const l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
        return [((q[0] - p[0]) / l) * span * 0.33 * s, ((q[1] - p[1]) / l) * span * 0.33 * s];
      };
      const h = hand(a, c, 1);
      const k = hand(b, e, -1);
      d += `C${num(b[0] + h[0])} ${num(b[1] + h[1])} ${num(c[0] + k[0])} ${num(c[1] + k[1])} ${num(c[0])} ${num(c[1])}`;
    }
    return closed ? `${d}Z` : d;
  };
  const begin = ({ list, long }, c) => {
    let [best, start, far] = [0, 0, 0];
    c.segs.forEach((s) => { const len = lengthOf(s); if (s.t === 'L' && len > best + 0.01) { best = len; start = far + len * 0.42; } far += len; });
    const n = Math.max(0, list.findIndex((p) => p[2] >= start));
    const zero = list[n][2];
    return { long, list: [...list.slice(n), ...list.slice(0, n)].map(([x, y, q]) => [x, y, (q - zero + long) % long]) };
  };
  const between = (roll, low, high, span) => {
    const [a, b, p, q] = [span * (0.8 + roll() * 0.5), span * (0.34 + roll() * 0.16), roll() * TAU, roll() * TAU];
    return (s) => low + (high - low) * (0.5 + 0.32 * Math.sin((s / a) * TAU + p) + 0.18 * Math.sin((s / b) * TAU + q));
  };
  const ink = (list, roll, w, size, loop) => {
    const wide = 4.6 * size;
    const side = roll() < 0.5 ? 1 : -1;
    const fat = between(roll, -0.04, 0.32, 44);
    const last = list.length - 1;
    const [head, tail] = [list[0][2], list[last][2]];
    const from = loop ? 0 : 0.08 + roll() * 0.12;
    const to = loop ? 0 : roll() * 0.08;
    return list.map(([x, y, q], i) => {
      let [sx, sy, sum] = [0, 0, 0];
      const room = Math.max(0, Math.min(wide, q - head, tail - q));
      for (let k = i; k >= 0 && q - list[k][2] <= room; k -= 1) { const v = 1 - (q - list[k][2]) / (wide + 0.01); sx += list[k][0] * v; sy += list[k][1] * v; sum += v; }
      for (let k = i + 1; k <= last && list[k][2] - q <= room; k += 1) { const v = 1 - (list[k][2] - q) / (wide + 0.01); sx += list[k][0] * v; sy += list[k][1] * v; sum += v; }
      const [a, b] = [list[Math.max(0, i - 1)], list[Math.min(last, i + 1)]];
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      const edge = from * Math.max(0, 1 - (q - head) / 9) + to * Math.max(0, 1 - (tail - q) / 7);
      const e = w * side * (fat(q) * (0.6 + 0.4 * size) + edge) + (roll() - 0.5) * w * 0.04;
      const [mx, my] = [(sx / sum - x) * 1.1 - ((b[1] - a[1]) / l) * e, (sy / sum - y) * 1.1 + ((b[0] - a[0]) / l) * e];
      const cap = loop ? 0.36 * Math.min(1, (q - head) / 3, (tail - q) / 3) : 0.2 + 0.16 * Math.min(1, (q - head) / 5, (tail - q) / 5);
      const k = Math.min(1, (w * cap) / (Math.hypot(mx, my) || 1));
      return [x + mx * k, y + my * k, q];
    });
  };
  const drift = (list, [fx, fy]) => list.map(([x, y, s]) => [x + fx(s), y + fy(s), s]);

  const hem = (list, others) => {
    const [a, b] = [list[list.length - 1], list[0]];
    const near = (pts, p) => pts.reduce((best, q, i) => { const d = Math.hypot(q[0] - p[0], q[1] - p[1]); return d < best[0] ? [d, i] : best; }, [99, 0]);
    const found = others.map((c) => sample(c, 1.6).list).map((pts) => [pts, near(pts, a), near(pts, b)]).find(([, m, n]) => m[0] < 3.4 && n[0] < 3.4 && m[1] !== n[1]);
    if (!found) return [];
    const [pts, [, m], [, n]] = found;
    const go = (way) => { const out = []; for (let i = m; i !== n && out.length < pts.length; i = (i + way + pts.length) % pts.length) out.push(pts[i]); return out; };
    const [x, y] = [go(1), go(-1)];
    return (x.length < y.length ? x : y).filter((q, i) => i % 2).map(([u, v]) => [u, v, a[2]]);
  };

  const packed = (contours) => {
    const all = contours.map((c) => sample(c, 1.6).list);
    return all.some((a, i) => all.some((b, k) => i !== k && a.length > 8 && a.filter((p) => { const d = Math.min(...b.map((q) => Math.hypot(p[0] - q[0], p[1] - q[1]))); return d > 1.2 && d < 2.6; }).length > a.length * 0.6));
  };

  const pen = (icon, set) => {
    const { w, r, g } = set;
    const { shapes: base } = read(icon, 'round');
    const shapes = base.map((s, i) => ({ ...s, i, contours: s.contours.map((c) => corners(tidy(c), s.type === 'D' ? Math.min(r, 1) : r, false)) }));
    const strong = shapes.filter((s) => s.strong);
    const parts = [];
    const add = (s, more) => parts.push({ drawn: true, key: `${s.i}${more.tail || ''}`, type: s.type, accent: Boolean(more.color), contours: s.contours, w, cap: set.cap, join: 'round', ...more });
    [...shapes].reverse().forEach((s) => {
      const lines = [];
      const fills = [];
      s.contours.forEach((c, k) => {
        const roll = dice(`${icon.id}/${s.i}/${k}`);
        const over = strong.filter((q) => q.i < s.i).flatMap((q) => q.contours.map((v) => flat(v)));
        const small = Math.min(1, c.segs.reduce((v, q) => v + lengthOf(q), 0) / 40);
        const free = sway(roll, g * (0.26 + 0.3 * small));
        const { list, long } = c.closed ? begin(sample(c, 0.8), c) : sample(c, 0.8);
        const way = c.closed ? free.map((f) => { const gap = f(long) - f(0); return (v) => f(v) - gap * (v / long); }) : free;
        if (c.closed || s.type === 'B') {
          const rim = list.filter((p, i) => !(i % (long < 24 ? 2 : 3)));
          const rest = c.closed || !s.accent ? [] : hem(list, shapes.filter((q) => q !== s && q.type !== 'D').flatMap((q) => q.contours.filter((v) => v.closed)));
          fills.push(curve([...drift(rim, way), ...rest], true));
        }
        if (s.type === 'D') return;
        const track = c.closed ? [...list, ...list.filter((p) => p[2] < Math.min(3.6, long * 0.12)).map(([x, y, q]) => [x, y, q + long])] : list;
        const runs = [];
        let run = [];
        track.forEach((p) => {
          if (over.length && reach(p[0], p[1], over) < w * 1.5 + 1.2) { if (run.length > 3) runs.push(run); run = []; } else run.push(p);
        });
        if (run.length > 1) runs.push(run);
        const thin = (q) => q.filter((p, i) => !(i % 3) || i === q.length - 1);
        runs.forEach((q) => {
          const main = drift(q, way);
          lines.push(curve(thin(main).map(([x, y, v]) => [x + (roll() - 0.5) * w * 0.04, y + (roll() - 0.5) * w * 0.04, v]), false));
          lines.push(curve(thin(ink(main, roll, w, small, c.closed)), false));
        });
      });
      if (s.type === 'D') { 
        add(s, { mode: 'fill', grow: 0, d: fills.join(''), color: s.accent ? 1 : 0, tail: s.accent ? 'f' : '' });
        const box = engine.boxOf(s.contours);
        if (s.accent && Math.min(box[2] - box[0], box[3] - box[1]) > 7) add(s, { mode: 'stroke', d: fills.join(''), color: 0 });
        return;
      }
      if (lines.length) add(s, { mode: 'stroke', d: lines.join(''), w: w * (packed(s.contours) ? 1.12 : 0.88), color: 0 });
      if (s.accent && s.type === 'B') { const top = parts.pop(); add(s, { mode: 'fill', grow: 0, d: fills.join(''), color: 1, tail: 'f' }); parts.push(top); }
      if (s.accent && s.type !== 'B') { const top = parts.pop(); add(s, { mode: 'stroke', w: w * 2.4, d: lines.join(''), color: 1, tail: 'f' }); parts.push(top); }
    });
    const keep = parts.map((p) => p.d);
    finish(parts, []);
    parts.forEach((p, i) => { p.d = keep[i]; });
    return parts;
  };

  const mix = (hex, to, k) => `#${[1, 3, 5].map((i) => Math.round(parseInt(hex.slice(i, i + 2), 16) * (1 - k) + to * k).toString(16).padStart(2, '0')).join('')}`;
  const shades = (hex) => {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
    const dark = 0.21 * r + 0.72 * g + 0.07 * b < 0.16 && Math.max(r, g, b) < 0.45;
    return dark ? [mix(hex, 255, 0.4), mix(hex, 255, 0.22)] : [mix(hex, 0, 0.24), mix(hex, 0, 0.46)];
  };
  const wallsOf = (data, deep, lean) => {
    const { CompoundPath, Point } = root.paper;
    const item = new CompoundPath({ pathData: data, fillRule: 'nonzero' });
    const side = [[], []];
    const back = [deep, deep];
    (item.children || [item]).forEach((path) => {
      const pieces = path.curves.filter((c) => c.length > 1e-4).flatMap((c) => {
        if (c.isStraight()) return [c.clone()];
        const cut = [[1, 1], [1, -1]].flatMap((v) => c.getTimesWithTangent(new Point(v))).filter((t) => t > 1e-3 && t < 1 - 1e-3).sort((a, b) => a - b);
        const out = [];
        let rest = c.clone();
        let done = 0;
        cut.forEach((t) => {
          const cv = rest.getPart ? rest.getPart(0, (t - done) / (1 - done)) : null;
          if (!cv) return;
          const next = rest.getPart((t - done) / (1 - done), 1);
          out.push(cv);
          rest = next;
          done = t;
        });
        out.push(rest);
        return out;
      });
      const turn = path.clockwise ? 1 : -1;
      const kind = pieces.map((c) => {
        const t = c.getTangentAtTime(0.5);
        const [nx, ny] = [t.y * turn, -t.x * turn];
        if (nx + ny < 1e-3) return -1;
        return nx > ny ? 0 : 1;
      });
      const n = pieces.length;
      const strip = (test, into) => {
        const on = kind.map(test);
        const start = on.findIndex((v, i) => v && !on[(i + n - 1) % n]);
        if (start < 0) return;
        for (let i = 0; i < n; i += 1) {
          const a = (start + i) % n;
          if (!on[a] || on[(a + n - 1) % n]) continue;
          const chain = [];
          for (let k = a; on[k] && chain.length < n; k = (k + 1) % n) chain.push(pieces[k]);
          const q = ([x, y], m) => `${num(x + back[0] * m)} ${num(y + back[1] * m)}`;
          const xy = (p) => [p.x, p.y];
          const go = (m) => chain.map((c) => (c.isStraight() ? `L${q(xy(c.point2), m)}` : `C${q([c.point1.x + c.handle1.x, c.point1.y + c.handle1.y], m)} ${q([c.point2.x + c.handle2.x, c.point2.y + c.handle2.y], m)} ${q(xy(c.point2), m)}`)).join('');
          const home = [...chain].reverse().map((c) => (c.isStraight() ? `L${q(xy(c.point1), 1)}` : `C${q([c.point2.x + c.handle2.x, c.point2.y + c.handle2.y], 1)} ${q([c.point1.x + c.handle1.x, c.point1.y + c.handle1.y], 1)} ${q(xy(c.point1), 1)}`)).join('');
          into.push(`M${q(xy(chain[0].point1), -0.12)}${go(-0.12)}L${q(xy(chain[chain.length - 1].point2), 1)}${home}Z`);
        }
      };
      strip((v) => v >= 0, side[1]);
      strip((v) => v === 0, side[0]);
    });
    return side.map((v) => v.join(''));
  };
  const deepen = (shapes, deep) => {
    const { CompoundPath, Point, Matrix } = root.paper;
    const k = (40 - deep) / 40;
    const fronts = shapes.map((s) => {
      const item = new CompoundPath({ pathData: s.d, fillRule: 'nonzero' });
      item.transform(new Matrix().translate(new Point(4, 4)).scale(k).translate(new Point(-4, -4)));
      return { ...s, d: item.getPathData(null, 2), box: item.bounds };
    });
    const walls = [...fronts].sort((a, b) => (b.box.center.x + b.box.center.y) - (a.box.center.x + a.box.center.y)).reverse().flatMap((s) => {
      const [right, under] = wallsOf(s.d, deep);
      const tone = shades(s.color);
      return [under && { ...s, kind: 'back', id: `${s.id}-under`, d: under, color: tone[1] }, right && { ...s, kind: 'back', id: `${s.id}-side`, d: right, color: tone[0] }].filter(Boolean);
    });
    return [...walls, ...fronts].map(({ box, ...s }) => s);
  };

  const build = (icon, taste, set) => {
    if (taste === 'pen') return pen(icon, set);
    if (taste !== 'deep') return engine.build(icon, taste, set);
    return engine.build(icon, 'solid', { ...set, g: 2.4 }).map((p) => ({ ...p, deep: set.g }));
  };

  root.ICOMO_CRAFT = { build, deepen };
})(window);
