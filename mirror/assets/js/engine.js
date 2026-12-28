((root) => {
  const TAU = Math.PI * 2;
  const RAD = Math.PI / 180;
  const num = (v) => +(Math.round(v * 100) / 100).toFixed(2);
  const hyp = Math.hypot;

  const arcOf = (x0, y0, x1, y1, radius, cw, large) => {
    const dx = x1 - x0;
    const dy = y1 - y0;
    const chord = hyp(dx, dy);
    const r = Math.max(radius, chord / 2);
    const h = Math.sqrt(Math.max(0, r * r - (chord * chord) / 4));
    const side = cw === large ? -1 : 1;
    const cx = (x0 + x1) / 2 + (-dy / chord) * h * -side;
    const cy = (y0 + y1) / 2 + (dx / chord) * h * -side;
    const pick = (qx, qy) => {
      const a0 = Math.atan2(y0 - qy, x0 - qx);
      let da = Math.atan2(y1 - qy, x1 - qx) - a0;
      if (cw) while (da <= 1e-9) da += TAU;
      else while (da >= -1e-9) da -= TAU;
      return { t: 'A', cx: qx, cy: qy, rx: r, ry: r, a0, da };
    };
    const one = pick(cx, cy);
    const fits = Math.abs(one.da) > Math.PI + 1e-6 === large;
    if (fits || h < 1e-6) return one;
    return pick(x0 + x1 - cx, y0 + y1 - cy);
  };

  const at = (s, t) => (s.t === 'L'
    ? [s.x0 + (s.x1 - s.x0) * t, s.y0 + (s.y1 - s.y0) * t]
    : [s.cx + s.rx * Math.cos(s.a0 + s.da * t), s.cy + s.ry * Math.sin(s.a0 + s.da * t)]);
  const tangent = (s, t) => {
    if (s.t === 'L') {
      const l = hyp(s.x1 - s.x0, s.y1 - s.y0) || 1;
      return [(s.x1 - s.x0) / l, (s.y1 - s.y0) / l];
    }
    const a = s.a0 + s.da * t;
    const g = Math.sign(s.da);
    const x = -s.rx * Math.sin(a) * g;
    const y = s.ry * Math.cos(a) * g;
    const l = hyp(x, y) || 1;
    return [x / l, y / l];
  };
  const lengthOf = (s) => (s.t === 'L' ? hyp(s.x1 - s.x0, s.y1 - s.y0) : Math.abs(s.da) * (s.rx + s.ry) / 2);
  const line = (a, b, k = 1) => ({ t: 'L', x0: a[0], y0: a[1], x1: b[0], y1: b[1], k });

  const readPath = (tokens, closed) => {
    const segs = [];
    let from = null;
    let first = null;
    let bend = null;
    const add = (to, k) => {
      const hub = bend && /^([()])@(-?[\d.]+),(-?[\d.]+)$/.exec(bend);
      if (hub) {
        const cx = +hub[2];
        const cy = +hub[3];
        const r = (hyp(from[0] - cx, from[1] - cy) + hyp(to[0] - cx, to[1] - cy)) / 2;
        const a0 = Math.atan2(from[1] - cy, from[0] - cx);
        let da = Math.atan2(to[1] - cy, to[0] - cx) - a0;
        if (hub[1] === ')') while (da <= 1e-9) da += TAU;
        else while (da >= -1e-9) da -= TAU;
        segs.push({ t: 'A', cx, cy, rx: r, ry: r, a0, da, k });
      } else if (bend) {
        const m = /^([()])([()]?)([\d.]+)$/.exec(bend);
        segs.push({ ...arcOf(from[0], from[1], to[0], to[1], +m[3], m[1] === ')', Boolean(m[2])), k });
      } else segs.push(line(from, to, k));
      bend = null;
    };
    tokens.forEach((tk) => {
      if (/^[()]/.test(tk)) { bend = tk; return; }
      const [xy, k] = tk.split('*');
      const p = xy.split(',').map(Number);
      p.k = k === undefined ? 1 : +k;
      if (from) add(p, p.k);
      else first = p;
      from = p;
    });
    if (closed && (bend || hyp(from[0] - first[0], from[1] - first[1]) > 1e-6)) add(first, first.k);
    return { closed, segs };
  };
  const rect = (x, y, w, h, k = 1) => readPath([`${x},${y}*${k}`, `${x + w},${y}*${k}`, `${x + w},${y + h}*${k}`, `${x},${y + h}*${k}`], true);
  const circle = (cx, cy, r) => ({ closed: true, segs: [{ t: 'A', cx, cy, rx: r, ry: r, a0: -Math.PI / 2, da: TAU, k: 0 }] });
  const pill = (x, y, w, h) => {
    const r = Math.min(w, h) / 2;
    return w > h
      ? readPath([`${x + r},${y}`, `${x + w - r},${y}`, `)${r}`, `${x + w - r},${y + h}`, `${x + r},${y + h}`, `)${r}`], true)
      : readPath([`${x},${y + h - r}`, `${x},${y + r}`, `)${r}`, `${x + w},${y + r}`, `${x + w},${y + h - r}`, `)${r}`], true);
  };

  const prims = {
    p: (t) => readPath(t, false),
    z: (t) => readPath(t, true),
    r: (t) => rect(...t[0].split(',').map(Number)),
    s: (t) => pill(...t[0].split(',').map(Number)),
    c: (t) => circle(...t[0].split(',').map(Number)),
    o: (t) => ({ ...circle(...t[0].split(',').map(Number)), rigid: true }),
    a: (t) => {
      const [cx, cy, r, a0, a1] = t[0].split(',').map(Number);
      return { closed: false, segs: [{ t: 'A', cx, cy, rx: r, ry: r, a0: a0 * RAD, da: (a1 - a0) * RAD, k: 1 }] };
    },
  };

  const spin = (c, deg) => {
    const a = deg * RAD;
    const co = Math.cos(a);
    const si = Math.sin(a);
    const go = (x, y) => [24 + (x - 24) * co - (y - 24) * si, 24 + (x - 24) * si + (y - 24) * co];
    return {
      ...c,
      segs: c.segs.map((s) => {
        if (s.t === 'L') return { ...line(go(s.x0, s.y0), go(s.x1, s.y1), s.k) };
        const [cx, cy] = go(s.cx, s.cy);
        return { ...s, cx, cy, a0: s.a0 + a };
      }),
    };
  };

  const polar = (text) => text.replace(/(-?[\d.]+),(-?[\d.]+)~([\d.]+)<(-?[\d.]+)/g, (m, x, y, r, a) => `${(+x + r * Math.cos(a * RAD)).toFixed(3)},${(+y + r * Math.sin(a * RAD)).toFixed(3)}`);
  const readShape = (text) => {
    const tokens = polar(text).trim().split(/\s+/);
    const head = tokens.shift();
    const role = head[0];
    const flags = head.slice(1);
    let turn = 0;
    const rest = tokens.filter((t) => {
      if (t[0] !== '@') return true;
      turn = +t.slice(1);
      return false;
    });
    let prim = /^\d/.test(rest[0]) ? 'o' : rest.shift();
    const groups = [[]];
    rest.forEach((t) => (t === '+' ? groups.push([]) : groups[groups.length - 1].push(t)));
    const contours = groups.map((g) => {
      if (/^[a-z]$/.test(g[0])) prim = g.shift();
      const c = prims[prim](g);
      return turn ? spin(c, turn) : c;
    });
    if (role.toUpperCase() === 'L') contours.forEach(soften);
    return { role, accent: role === role.toLowerCase(), type: role.toUpperCase(), strong: flags.includes('%'), over: flags.includes('!'), weld: flags.includes('='), sober: flags.includes('^'), contours };
  };

  const soften = (c) => {
    if (c.closed) return;
    const turns = [];
    c.segs.forEach((s, i) => {
      const q = c.segs[i + 1];
      if (!q || s.t !== 'L' || q.t !== 'L') return;
      const [ax, ay] = tangent(s, 1);
      const [bx, by] = tangent(q, 0);
      turns.push([s, Math.sign(ax * by - ay * bx)]);
    });
    const zigzag = turns.some(([, g], i) => i && g !== turns[i - 1][1]);
    const f = zigzag ? 0.35 : turns.length === 1 ? 0.5 : 1;
    turns.forEach(([s]) => { s.k *= f; });
  };

  const joinTips = (shapes) => {
    const ends = [];
    shapes.forEach((s, i) => s.contours.forEach((c, k) => {
      if (!c.closed) ends.push([at(c.segs[0], 0), i, k], [at(c.segs[c.segs.length - 1], 1), i, k]);
    }));
    shapes.forEach((s, i) => {
      if (s.type !== 'L') return;
      s.contours.forEach((c, k) => {
        if (c.closed) return;
        c.segs.slice(0, -1).forEach((q) => {
          const [x, y] = at(q, 1);
          if (ends.some(([p, a, b]) => (a !== i || b !== k) && hyp(p[0] - x, p[1] - y) < 0.6)) q.k = 0;
        });
      });
    });
    return shapes;
  };

  const boxOf = (contours) => {
    const b = [1e9, 1e9, -1e9, -1e9];
    contours.forEach((c) => flat(c, 2).forEach(([x, y]) => {
      b[0] = Math.min(b[0], x); b[1] = Math.min(b[1], y); b[2] = Math.max(b[2], x); b[3] = Math.max(b[3], y);
    }));
    return b;
  };

  const octagon = (c) => {
    const n = c.segs.length;
    const step = 45 * RAD;
    const segs = [];
    c.segs.forEach((s, i) => {
      if (s.t === 'L') { segs.push(s); return; }
      const g = Math.sign(s.da);
      const turn = Math.abs(s.da);
      const spot = (u, reachOut) => [s.cx + s.rx * reachOut * Math.cos(s.a0 + g * u), s.cy + s.ry * reachOut * Math.sin(s.a0 + g * u)];
      if (turn > TAU - 1e-3) {
        const f = 1 / Math.cos(step / 2);
        const pts = Array.from({ length: 8 }, (_, k) => {
          const a = g * (step / 2 + k * step);
          return [s.cx + s.rx * f * Math.cos(a), s.cy + s.ry * f * Math.sin(a)];
        });
        pts.forEach((p, k) => segs.push(line(p, pts[(k + 1) % 8], 0)));
        return;
      }
      const sharp = (p, q) => {
        if (!p || !q) return false;
        const [ax, ay] = tangent(p, 1);
        const [bx, by] = tangent(q, 0);
        return ax * bx + ay * by < 0.9;
      };
      const before = i || c.closed ? c.segs[(i - 1 + n) % n] : null;
      const after = i < n - 1 || c.closed ? c.segs[(i + 1) % n] : null;
      const flats = [];
      const base = ((-s.a0 * g) % step + step) % step;
      for (let u = base; u < turn - 0.2; u += step) if (u > 0.2) flats.push(u);
      if (!flats.length && turn > 40 * RAD) flats.push(turn / 2);
      const bends = [];
      const bend = (u, v) => bends.push([(u + v) / 2, 1 / Math.cos((v - u) / 2)]);
      flats.slice(1).forEach((v, k) => bend(flats[k], v));
      const far = 56 * RAD;
      const openHead = !(sharp(before, s) && bends.length && bends[0][0] < far);
      const openTail = !(sharp(s, after) && bends.length && turn - bends[bends.length - 1][0] < far);
      if (!flats.length) { if (turn > 25 * RAD) bend(0, turn); }
      else {
        if (openHead) bends.unshift([flats[0] / 2, 1 / Math.cos(flats[0] / 2)]);
        if (openTail) bend(flats[flats.length - 1], turn);
      }
      const all = [at(s, 0), ...bends.map(([u, f]) => spot(u, f)), at(s, 1)];
      for (let k = 0; k < all.length - 1; k += 1) segs.push(line(all[k], all[k + 1], k === all.length - 2 ? s.k : 0));
    });
    return tidy({ ...c, segs });
  };

  const tidy = (c) => {
    let segs = c.segs.filter((s) => lengthOf(s) > 0.02);
    const merge = (list) => {
      const out = [];
      list.forEach((s) => {
        const p = out[out.length - 1];
        if (p && p.t === 'L' && s.t === 'L') {
          const [ax, ay] = tangent(p, 0);
          const [bx, by] = tangent(s, 0);
          if (ax * bx + ay * by > 0.9998) {
            out[out.length - 1] = line([p.x0, p.y0], [s.x1, s.y1], s.k);
            return;
          }
        }
        out.push(s);
      });
      return out;
    };
    segs = merge(segs);
    if (c.closed && segs.length > 3) {
      const a = segs[segs.length - 1];
      const b = segs[0];
      if (a.t === 'L' && b.t === 'L') {
        const [ax, ay] = tangent(a, 0);
        const [bx, by] = tangent(b, 0);
        if (ax * bx + ay * by > 0.9998) {
          segs = [line([a.x0, a.y0], [b.x1, b.y1], b.k), ...segs.slice(1, -1)];
        }
      }
    }
    return { ...c, segs };
  };

  const corners = (c, radius, cut) => {
    const { segs, closed } = c;
    const n = segs.length;
    const want = segs.map((s, i) => {
      if (!closed && i === n - 1) return null;
      const q = segs[(i + 1) % n];
      if (s.t !== 'L' || q.t !== 'L' || n < 2) return null;
      const [ax, ay] = tangent(s, 1);
      const [bx, by] = tangent(q, 0);
      const cross = ax * by - ay * bx;
      const turn = Math.atan2(cross, ax * bx + ay * by);
      const phi = Math.abs(turn);
      if (phi < 0.05 || phi > 3.1) return null;
      if (cut && phi < 58 * RAD) return null;
      const sharp = 1 / Math.sin((Math.PI - phi) / 2) - 1;
      const r = radius * s.k * Math.min(1, 0.5 / sharp);
      if (r <= 0.01) return null;
      return { turn, phi, t: cut ? r * Math.min(1, 1 / Math.tan((Math.PI - phi) / 2)) : r * Math.tan(phi / 2) };
    });
    segs.forEach((s, i) => {
      if (s.t !== 'L') return;
      const a = want[(i - 1 + n) % n];
      const b = want[i];
      const before = closed || i > 0 ? a : null;
      const sum = (before ? before.t : 0) + (b ? b.t : 0);
      const len = lengthOf(s) * 0.999;
      if (sum > len) {
        const f = len / sum;
        if (before) before.t *= f;
        if (b) b.t *= f;
      }
    });
    const out = [];
    segs.forEach((s, i) => {
      const before = closed || i > 0 ? want[(i - 1 + n) % n] : null;
      const after = want[i];
      if (s.t !== 'L') { out.push(s); return; }
      const [dx, dy] = tangent(s, 0);
      const p0 = before ? [s.x0 + dx * before.t, s.y0 + dy * before.t] : [s.x0, s.y0];
      const p1 = after ? [s.x1 - dx * after.t, s.y1 - dy * after.t] : [s.x1, s.y1];
      if (hyp(p1[0] - p0[0], p1[1] - p0[1]) > 0.03) out.push(line(p0, p1, 0));
      if (!after) return;
      const q = segs[(i + 1) % n];
      const [ex, ey] = tangent(q, 0);
      const p2 = [q.x0 + ex * after.t, q.y0 + ey * after.t];
      if (cut) { out.push(line(p1, p2, 0)); return; }
      const g = Math.sign(after.turn);
      const r = after.t / Math.tan(after.phi / 2);
      const cx = p1[0] - dy * g * r;
      const cy = p1[1] + dx * g * r;
      out.push({ t: 'A', cx, cy, rx: r, ry: r, a0: Math.atan2(p1[1] - cy, p1[0] - cx), da: after.turn, k: 0 });
    });
    return { ...c, segs: out };
  };

  const flat = (c, step = 0.8) => {
    const pts = [];
    c.segs.forEach((s, i) => {
      if (!i) pts.push(at(s, 0));
      const n = s.t === 'L' ? 1 : Math.max(2, Math.ceil(lengthOf(s) / step));
      for (let k = 1; k <= n; k += 1) pts.push(at(s, k / n));
    });
    return pts;
  };
  const inside = (x, y, polys) => {
    let hit = false;
    polys.forEach((p) => {
      for (let i = 0, j = p.length - 1; i < p.length; j = i, i += 1) {
        const [xi, yi] = p[i];
        const [xj, yj] = p[j];
        if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit;
      }
    });
    return hit;
  };
  const reach = (x, y, polys) => {
    let best = 1e9;
    polys.forEach((p) => {
      for (let i = 1; i < p.length; i += 1) {
        const [ax, ay] = p[i - 1];
        const [bx, by] = p[i];
        const dx = bx - ax;
        const dy = by - ay;
        const l = dx * dx + dy * dy || 1;
        const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / l));
        const d = hyp(ax + dx * t - x, ay + dy * t - y);
        if (d < best) best = d;
      }
    });
    return best;
  };

  const slice = (c, u0, u1) => {
    const n = c.segs.length;
    const segs = [];
    for (let i = Math.floor(u0); i < u1 - 1e-6; i += 1) {
      const s = c.segs[((i % n) + n) % n];
      const a = Math.max(0, u0 - i);
      const b = Math.min(1, u1 - i);
      if (b - a < 1e-6) continue;
      if (s.t === 'L') segs.push(line(at(s, a), at(s, b), 0));
      else segs.push({ ...s, a0: s.a0 + s.da * a, da: s.da * (b - a) });
    }
    return tidy({ closed: false, segs });
  };
  const total = (c) => c.segs.reduce((v, s) => v + lengthOf(s), 0);

  const walk = (c, u, dist) => {
    const n = c.segs.length;
    const g = Math.sign(dist);
    let left = Math.abs(dist);
    let v = u;
    while (left > 1e-6) {
      if (!c.closed && (g > 0 ? v >= n - 1e-9 : v <= 1e-9)) break;
      const i = g > 0 ? Math.floor(v + 1e-9) : Math.ceil(v - 1e-9) - 1;
      const l = lengthOf(c.segs[((i % n) + n) % n]) || 1;
      const go = Math.min((g > 0 ? i + 1 - v : v - i) * l, left);
      v += (g * go) / l;
      left -= go;
    }
    return v;
  };
  const flip = (c) => ({ ...c, segs: [...c.segs].reverse().map((s) => (s.t === 'L' ? { ...s, x0: s.x1, y0: s.y1, x1: s.x0, y1: s.y0 } : { ...s, a0: s.a0 + s.da, da: -s.da })) });
  const stretch = (c, far) => {
    if (c.closed) return c;
    const head = c.segs[0];
    const tail = c.segs[c.segs.length - 1];
    const a = at(head, 0);
    const b = at(tail, 1);
    const [ax, ay] = tangent(head, 0);
    const [bx, by] = tangent(tail, 1);
    return { ...c, segs: [line([a[0] - ax * far, a[1] - ay * far], a, 0), ...c.segs, line(b, [b[0] + bx * far, b[1] + by * far], 0)] };
  };

  const shiftSeg = (s, off) => {
    const move = (t) => {
      const [x, y] = at(s, t);
      const [tx, ty] = tangent(s, t);
      return [x - ty * off, y + tx * off];
    };
    if (s.t === 'L') return { t: 'L', p0: move(0), p1: move(1) };
    const r = s.rx - Math.sign(s.da) * off;
    if (r <= 0.02) return null;
    return { t: 'A', cx: s.cx, cy: s.cy, r, a0: s.a0, da: s.da, p0: move(0), p1: move(1) };
  };
  const sweepTo = (s, x, y) => {
    const u = (((Math.atan2(y - s.cy, x - s.cx) - s.a0) * Math.sign(s.da)) % TAU + TAU) % TAU;
    return u > TAU - 1e-3 ? 0 : u;
  };
  const meet = (a, b) => {
    const spots = [];
    const lineOf = (s) => [s.p0[0], s.p0[1], s.p1[0] - s.p0[0], s.p1[1] - s.p0[1]];
    if (a.t === 'L' && b.t === 'L') {
      const [x1, y1, dx1, dy1] = lineOf(a);
      const [x2, y2, dx2, dy2] = lineOf(b);
      const k = dx1 * dy2 - dy1 * dx2;
      if (Math.abs(k) > 1e-9) {
        const t = ((x2 - x1) * dy2 - (y2 - y1) * dx2) / k;
        spots.push([x1 + dx1 * t, y1 + dy1 * t]);
      }
    } else if (a.t === 'A' && b.t === 'A') {
      const dx = b.cx - a.cx;
      const dy = b.cy - a.cy;
      const d = hyp(dx, dy);
      if (d > 1e-6 && d < a.r + b.r && d > Math.abs(a.r - b.r)) {
        const m = (a.r * a.r - b.r * b.r + d * d) / (2 * d);
        const h = Math.sqrt(Math.max(0, a.r * a.r - m * m));
        [1, -1].forEach((g) => spots.push([a.cx + (dx * m - g * dy * h) / d, a.cy + (dy * m + g * dx * h) / d]));
      }
    } else {
      const arc = a.t === 'A' ? a : b;
      const [x, y, dx, dy] = lineOf(a.t === 'A' ? b : a);
      const fx = x - arc.cx;
      const fy = y - arc.cy;
      const A = dx * dx + dy * dy;
      const B = 2 * (fx * dx + fy * dy);
      const D = B * B - 4 * A * (fx * fx + fy * fy - arc.r * arc.r);
      if (D >= 0 && A > 1e-9) [1, -1].forEach((g) => { const t = (-B + g * Math.sqrt(D)) / (2 * A); spots.push([x + dx * t, y + dy * t]); });
    }
    const on = (s, [x, y]) => {
      if (s.t === 'L') {
        const [px, py, dx, dy] = lineOf(s);
        const t = ((x - px) * dx + (y - py) * dy) / (dx * dx + dy * dy || 1);
        return t > -1e-3 && t < 1 + 1e-3;
      }
      return sweepTo(s, x, y) <= Math.abs(s.da) + 1e-3;
    };
    const good = spots.filter((p) => on(a, p) && on(b, p));
    good.sort((p, q) => hyp(p[0] - a.p1[0], p[1] - a.p1[1]) - hyp(q[0] - a.p1[0], q[1] - a.p1[1]));
    return good[0];
  };
  const clipEnd = (s, p) => {
    if (s.t === 'A') s.da = Math.sign(s.da) * sweepTo(s, p[0], p[1]);
    s.p1 = p;
  };
  const clipStart = (s, p) => {
    if (s.t === 'A') {
      const cut = Math.sign(s.da) * sweepTo(s, p[0], p[1]);
      s.a0 += cut;
      s.da -= cut;
    }
    s.p0 = p;
  };

  const sideOf = (c, off, join) => {
    const h = Math.abs(off);
    const segs = c.segs.filter((s) => lengthOf(s) > 1e-3);
    const n = segs.length;
    const kept = segs.map((s, i) => ({ i, s, o: shiftSeg(s, off) })).filter((v) => v.o);
    const links = [];
    kept.forEach((v, k) => {
      const next = kept[(k + 1) % kept.length];
      if (!c.closed && k === kept.length - 1) return;
      const a = v.o.p1;
      const b = next.o.p0;
      if (hyp(a[0] - b[0], a[1] - b[1]) < 0.01) return;
      const [ax, ay] = tangent(v.s, 1);
      const [bx, by] = tangent(next.s, 0);
      const turn = ax * by - ay * bx;
      const dot = ax * bx + ay * by;
      const straight = (next.i - v.i + n) % n === 1 || n === 1;
      const cusp = dot < -0.999 && Math.abs(turn) < 0.03;
      const p = at(v.s, 1);
      if (straight && (cusp || turn * off < 0)) {
        const ratio = 1 / Math.sqrt(Math.max(1e-6, (1 + dot) / 2));
        if (join === 'round') {
          const a0 = Math.atan2(a[1] - p[1], a[0] - p[0]);
          const g = off < 0 ? 1 : -1;
          const da = (((Math.atan2(b[1] - p[1], b[0] - p[0]) - a0) * g) % TAU + TAU) % TAU;
          links[k] = [{ t: 'A', cx: p[0], cy: p[1], rx: h, ry: h, a0, da: da * g, k: 0 }];
        } else if (ratio <= 4) {
          const mx = -ay - by;
          const my = ax + bx;
          const l = hyp(mx, my) || 1;
          const q = [p[0] + (mx / l) * off * ratio, p[1] + (my / l) * off * ratio];
          links[k] = [line(a, q, 0), line(q, b, 0)];
        } else links[k] = [line(a, b, 0)];
        return;
      }
      const q = meet(v.o, next.o);
      if (q) { clipEnd(v.o, q); clipStart(next.o, q); return; }
      links[k] = [line(a, p, 0), line(p, b, 0)];
    });
    return kept.flatMap(({ o }, k) => [
      o.t === 'L' ? line(o.p0, o.p1, 0) : { t: 'A', cx: o.cx, cy: o.cy, rx: o.r, ry: o.r, a0: o.a0, da: o.da, k: 0 },
      ...(links[k] || []),
    ]);
  };

  const areaOf = (c) => {
    let v = 0;
    const pts = c.segs.flatMap((s) => [0, 0.25, 0.5, 0.75].map((t) => at(s, t)));
    pts.forEach(([x, y], i) => { const [u, w] = pts[(i + 1) % pts.length]; v += x * w - u * y; });
    return v;
  };
  const growOf = (c, h, join) => ({ closed: true, segs: sideOf(c, areaOf(c) > 0 ? -h : h, join) });

  const crossAt = (s, tip) => {
    if (s.t === 'L') {
      const a = (s.x0 - tip.x) * tip.nx + (s.y0 - tip.y) * tip.ny;
      const b = (s.x1 - tip.x) * tip.nx + (s.y1 - tip.y) * tip.ny;
      return a * b > 0 || Math.abs(a - b) < 1e-9 ? [] : [a / (a - b)];
    }
    const d = ((tip.x - s.cx) * tip.nx + (tip.y - s.cy) * tip.ny) / s.rx;
    if (Math.abs(d) >= 1) return [];
    const mid = Math.atan2(tip.ny, tip.nx);
    return [1, -1].map((g) => {
      const a = mid + g * Math.acos(d);
      return ((((a - s.a0) * Math.sign(s.da)) % TAU + TAU) % TAU) / Math.abs(s.da);
    }).filter((t) => t <= 1).sort((p, q) => p - q);
  };
  const cutTail = (segs, tip) => {
    if (!tip) return segs;
    let best = null;
    segs.forEach((s, i) => crossAt(s, tip).forEach((t) => {
      const [x, y] = at(s, t);
      const d = hyp(x - tip.x, y - tip.y);
      if (!best || d < best.d - 1e-6 || (d < best.d + 1e-6 && i + t > best.i + best.t)) best = { d, i, t };
    }));
    if (!best || best.d > tip.far) return segs;
    const s = segs[best.i];
    return [...segs.slice(0, best.i), s.t === 'L' ? line(at(s, 0), at(s, best.t), 0) : { ...s, da: s.da * best.t }];
  };
  const cutBoth = (segs, head, tail) => {
    const half = cutTail(segs, tail);
    return head ? flip({ segs: cutTail(flip({ segs: half }).segs, head) }).segs : half;
  };
  const outlineOf = (c, w, cap, join) => {
    const h = w / 2;
    if (c.closed) return [c, flip(c)].map((q) => ({ closed: true, segs: sideOf(q, h, join) })).filter((q) => q.segs.length);
    const [head, tail] = c.tips || [];
    const a = cutBoth(sideOf(c, h, join), head, tail);
    const b = cutBoth(sideOf(flip(c), h, join), tail, head);
    if (!a.length || !b.length) return [];
    const ends = [at(c.segs[c.segs.length - 1], 1), at(c.segs[0], 0)];
    const lid = (from, to, i, tip) => {
      if (tip || cap !== 'round') return line(from, to, 0);
      const [x, y] = ends[i];
      return { t: 'A', cx: x, cy: y, rx: h, ry: h, a0: Math.atan2(from[1] - y, from[0] - x), da: -Math.PI, k: 0 };
    };
    const first = (v) => at(v[0], 0);
    const last = (v) => at(v[v.length - 1], 1);
    return [{ closed: true, segs: [...a, lid(last(a), first(b), 0, tail), ...b, lid(last(b), first(a), 1, head)] }];
  };

  const inkOf = (contours) => {
    const box = boxOf(contours);
    return { segs: contours.flatMap((c) => c.segs), box: [box[0] - 0.2, box[1] - 0.2, box[2] + 0.2, box[3] + 0.2] };
  };
  const solidInk = (c, h, join) => {
    const big = h ? growOf(c, h, join) : c;
    return inkOf([areaOf(big) > 0 ? flip(big) : big]);
  };
  const awayFrom = (x, y, box) => hyp(Math.max(box[0] - x, 0, x - box[2]), Math.max(box[1] - y, 0, y - box[3]));
  const depth = (x, y, blocks) => {
    let d = 1e9;
    let face = 0;
    let qx = 0;
    let qy = 0;
    let out = 1;
    let nook = false;
    blocks.forEach(({ segs, box }) => {
      if (awayFrom(x, y, box) > Math.abs(d)) return;
      let best = 1e9;
      let point = false;
      let bestFace = 0;
      let bx = 0;
      let by = 0;
      let side = 1;
      for (let i = 0; i < segs.length; i += 1) {
        const s = segs[i];
        let px;
        let py;
        let tx;
        let ty;
        let tip = false;
        if (s.t === 'L') {
          const dx = s.x1 - s.x0;
          const dy = s.y1 - s.y0;
          const l = dx * dx + dy * dy || 1;
          const t = Math.max(0, Math.min(1, ((x - s.x0) * dx + (y - s.y0) * dy) / l));
          px = s.x0 + dx * t;
          py = s.y0 + dy * t;
          tx = dx;
          ty = dy;
          tip = t <= 0 || t >= 1;
        } else {
          const g = Math.sign(s.da);
          const turn = Math.abs(s.da);
          let u = ((Math.atan2(y - s.cy, x - s.cx) - s.a0) * g) % TAU;
          if (u < 0) u += TAU;
          if (u > turn) u = u - turn < TAU - u ? turn : 0;
          const a = s.a0 + u * g;
          px = s.cx + s.rx * Math.cos(a);
          py = s.cy + s.rx * Math.sin(a);
          tx = -Math.sin(a) * g;
          ty = Math.cos(a) * g;
        }
        const v = hyp(px - x, py - y);
        if (v > best + 1e-6) continue;
        const cross = (tx * (y - py) - ty * (x - px)) / ((hyp(tx, ty) || 1) * (v || 1));
        if (v < best - 1e-6 || Math.abs(cross) > bestFace) {
          best = v;
          bestFace = Math.abs(cross);
          bx = px;
          by = py;
          side = cross < 0 ? -1 : 1;
          point = tip && Math.abs(cross) < 0.985;
        }
      }
      if (best * side < d) { d = best * side; face = best; qx = bx; qy = by; out = side; nook = point; }
    });
    return { d, nx: ((x - qx) / (face || 1)) * out, ny: ((y - qy) / (face || 1)) * out, nook };
  };

  const reaches = (c, w, gap) => {
    const long = total(c);
    const spots = [];
    let done = 0;
    c.segs.forEach((s, i) => {
      const l = lengthOf(s);
      const n = Math.max(2, Math.ceil(l / 0.9));
      for (let k = i ? 1 : 0; k <= n; k += 1) {
        const run = done + (l * k) / n;
        spots.push([...at(s, k / n), c.closed ? 99 : Math.min(run, long - run)]);
      }
      done += l;
    });
    return (b) => {
      let low = 1e9;
      let tip = 99;
      spots.forEach(([x, y, end]) => {
        const d = depth(x, y, [b]).d;
        if (d < low - 1e-6) { low = d; tip = end; }
      });
      return low - w / 2 < (tip < w * 0.75 ? gap - 0.05 : Math.min(0.6, gap * 0.25));
    };
  };
  const trim = (c, blocks, w, gap, round, least = w * (round ? 0.35 : 0.8), again = false) => {
    if (!blocks.length) return [c];
    const h = w / 2;
    const n = c.segs.length;
    const long = stretch(c, 12);
    const lead = c.closed ? 0 : 1;
    const m = long.segs.length;
    const spot = (u) => {
      const i = c.closed ? Math.floor(u + 1e-9) : Math.max(0, Math.min(m - 1, Math.floor(u + 1e-9)));
      const s = long.segs[((i % m) + m) % m];
      return [...at(s, u - i), ...tangent(s, u - i)];
    };
    const near = (x, y) => depth(x, y, blocks);
    const sides = round ? [0] : [0, h, -h];
    const need = gap + (round ? h : 0) - 0.01;
    const wide = round ? 0 : h;
    const roomAt = (u) => {
      const [x, y, tx, ty] = spot(u);
      const d = near(x, y).d - need;
      if (d < 0 || d >= wide) return d < 0 ? -1 : d - wide;
      return sides.every((v) => !v || near(x - ty * v, y + tx * v).d >= need) ? 0 : -1;
    };
    const free = (u) => roomAt(u) >= 0;
    const marks = [];
    const ok = [];
    let skip = 0;
    c.segs.forEach((s, i) => {
      const l = lengthOf(s);
      const k = Math.max(2, Math.ceil(l / 0.6));
      for (let j = 0; j < k; j += 1) {
        const u = lead + i + j / k;
        if (skip <= 0) skip = roomAt(u);
        marks.push(u);
        ok.push(skip >= 0);
        skip -= l / k;
      }
    });
    marks.push(lead + n - 1e-7);
    ok.push(free(lead + n - 1e-7));
    if (ok.every(Boolean)) return [c];
    const edge = (a, b, first) => {
      let lo = a;
      let hi = b;
      for (let i = 0; i < 12; i += 1) {
        const v = (lo + hi) / 2;
        if (free(v) === first) lo = v;
        else hi = v;
      }
      return first ? lo : hi;
    };
    const runs = [];
    let open = ok[0] ? lead : null;
    for (let i = 1; i < marks.length; i += 1) {
      if (ok[i] && !ok[i - 1]) open = edge(marks[i - 1], marks[i], false);
      if (!ok[i] && ok[i - 1]) { runs.push([open, edge(marks[i - 1], marks[i], true)]); open = null; }
    }
    if (open !== null) runs.push([open, lead + n]);
    if (c.closed && runs.length > 1 && runs[0][0] === 0 && runs[runs.length - 1][1] === n) {
      const last = runs.pop();
      runs[0] = [last[0] - n, runs[0][1]];
    }

    const face = (u, nx, ny) => {
      const [x, y, tx, ty] = spot(u);
      const k = -ny * -ty + nx * tx;
      const reachOut = h / (Math.abs(k) < 1e-6 ? 1e-6 : k);
      const seen5 = [-1, -0.5, 0, 0.5, 1].map((f) => near(x - ny * reachOut * f, y + nx * reachOut * f));
      const at5 = seen5.map((q) => q.d - gap);
      const low = Math.min(...at5);
      const hit = seen5[at5.indexOf(low)];
      return { least: low, lean: Math.abs(at5[0] - at5[4]), nook: hit.nook && Math.abs(hit.nx * nx + hit.ny * ny) < 0.985 };
    };
    const endOf = (u, way) => {
      const tip = way < 0 ? lead : lead + n;
      if (round || (!c.closed && Math.abs(u - tip) < 1e-6)) return { u };
      const [x0, y0, tx, ty] = spot(u);
      const plain = face(u, -tx * way, -ty * way);
      if (plain.lean < 0.3) return { u, lean: plain.lean, nook: plain.nook };
      let core = u;
      let gone = 0;
      for (let i = 0; i < 24; i += 1) {
        const [x, y] = spot(core);
        const more = near(x, y).d - gap;
        if (more < 0.01) break;
        gone += more;
        if (gone > w * 2) return { u, lean: plain.lean, nook: plain.nook };
        core = walk(long, core, way * more);
        if (!c.closed && (way < 0 ? core < lead : core > lead + n)) { core = tip; break; }
      }
      const [cx, cy] = spot(core);
      const seen = [[x0 - ty * h, y0 + tx * h], [x0 + ty * h, y0 - tx * h], [cx, cy]].map(([x, y]) => near(x, y)).filter((q) => q.nx !== undefined);
      const both = seen.length > 1 ? [{ nx: seen[0].nx + seen[1].nx, ny: seen[0].ny + seen[1].ny }] : [];
      let best = { u, lean: plain.lean, nook: plain.nook, cost: Math.abs(lengthBetween(long, u, core)) + plain.lean * 1.2 };
      const attempt = (gx, gy) => {
        const l = hyp(gx, gy);
        if (l < 0.2) return;
        const nx = gx / l;
        const ny = gy / l;
        const [, , ax, ay] = spot(core);
        const flatness = -(nx * ax + ny * ay) * way;
        if (flatness < 0.42) return;
        let v = walk(long, core, way * 2.6);
        let got = null;
        for (let i = 0; i < 30; i += 1) {
          const f = face(v, nx, ny);
          if (f.least >= -0.03) { got = f; break; }
          v = walk(long, v, way * Math.min(-0.03, f.least));
        }
        if (!got) return;
        const cost = Math.abs(lengthBetween(long, v, core)) + got.lean * 1.2 + Math.acos(Math.min(1, flatness)) * 0.5;
        if (cost < best.cost - 0.05) best = { u: v, lean: got.lean, nook: got.nook, cost, nx, ny, flatness };
      };
      [...seen, ...both].forEach((q) => attempt(q.nx, q.ny));
      if (best.lean > 0.4) {
        [-40, -32, -24, -16, -8, 8, 16, 24, 32, 40].forEach((deg) => {
          const co = Math.cos(deg * RAD);
          const si = Math.sin(deg * RAD);
          attempt(-(tx * co - ty * si) * way, -(tx * si + ty * co) * way);
        });
      }
      return best;
    };

    const unbend = (p, q) => {
      const loose = [c.closed || p.u > lead + 1e-6, c.closed || q.u < lead + n - 1e-6];
      const core = slice(long, p.u, q.u).segs;
      const stubOf = (list, v) => {
        const slant = v.flatness ? Math.sqrt(Math.max(0, 1 - v.flatness * v.flatness)) / v.flatness : 0;
        const most = w * 0.55 + h * slant;
        let drop = 0;
        let used = 0;
        for (let i = list.length - 1; i > 0; i -= 1) {
          used += lengthOf(list[i]);
          if (used > most) break;
          const [ax, ay] = tangent(list[i - 1], 1);
          const [bx, by] = tangent(list[i], 0);
          if (ax * bx + ay * by < 0.97) drop = list.length - i;
        }
        return drop;
      };
      const back = loose[0] ? stubOf(flip({ segs: core }).segs, p) : 0;
      const fore = loose[1] ? stubOf(core, q) : 0;
      if (!back && !fore) return null;
      if (back + fore >= core.length) return null;
      let kept = core.slice(back, core.length - fore);
      const lean = (list) => {
        const end = list[list.length - 1];
        const [x, y] = at(end, 1);
        const [tx, ty] = tangent(end, 1);
        return near(x + tx * 1.5, y + ty * 1.5).d < near(x, y).d - 0.35 ? [line([x, y], [x + tx * 8, y + ty * 8], 0)] : [];
      };
      const before = lengthBetween(long, p.u, q.u);
      const spare = c.closed ? Math.min(4, (total(c) - before) / 2 - 0.2) : 4;
      if (spare < 0.5) return null;
      const beyond = (u, way) => (way > 0 ? slice(long, u, walk(long, u, spare)) : slice(long, walk(long, u, -spare), u)).segs;
      const tail = fore ? lean(kept) : loose[1] ? beyond(q.u, 1) : [];
      const head = back ? flip({ segs: lean(flip({ segs: kept }).segs) }).segs : loose[0] ? beyond(p.u, -1) : [];
      kept = tidy({ closed: false, segs: [...head, ...kept, ...tail] });
      const got = trim(kept, blocks, w, gap, round, least, true).map((v) => ({ ...v, size: v.size || total(v) })).sort((u, v) => v.size - u.size)[0];
      return got && Math.abs(got.size - before) < w * 1.6 && (got.lean || 0) <= Math.max(0.5, p.lean || 0, q.lean || 0) ? got : null;
    };

    const settleEnd = (v, way) => {
      if (round || (v.nx !== undefined && v.flatness < 0.98)) return v;
      const i = way > 0 ? Math.floor(v.u - 1e-6) : Math.ceil(v.u + 1e-6);
      if (!c.closed && (i <= lead || i >= lead + n)) return v;
      const s = long.segs[((i - 1) % m + m) % m];
      const q = long.segs[(i % m + m) % m];
      if (s.t !== 'L' || q.t !== 'L') return v;
      const [ax, ay] = tangent(s, 1);
      const [bx, by] = tangent(q, 0);
      const turn = Math.abs(Math.atan2(ax * by - ay * bx, ax * bx + ay * by));
      if (turn < 0.6 || turn > 2.2) return v;
      const want = h * Math.tan(turn / 2);
      const far = Math.abs(lengthBetween(long, i, v.u));
      return Math.abs(far - want) < Math.min(0.9, gap * 0.4) ? { u: walk(long, i, way * want), lean: v.lean, nook: v.nook, flat: true } : v;
    };
    return runs.map(([a, b]) => {
      const p = settleEnd(endOf(a, -1), -1);
      const q = settleEnd(endOf(b, 1), 1);
      const size = lengthBetween(long, p.u, q.u);
      if (size < least) return null;
      const straight = round || again || p.flat || q.flat ? null : unbend(p, q);
      if (straight) return straight;
      const core = slice(long, p.u, q.u);
      if (!core.segs.length) return null;
      const tipOf = (v) => {
        if (v.nx === undefined) return null;
        const [x, y] = spot(v.u);
        return { x, y, nx: v.nx, ny: v.ny, far: h / v.flatness + 1.6 };
      };
      const tips = [tipOf(p), tipOf(q)];
      const nook = Boolean(p.nook || q.nook);
      if (!tips[0] && !tips[1]) return { ...core, size, nook, lean: Math.max(p.lean || 0, q.lean || 0) };
      const more = (v) => (h * Math.sqrt(Math.max(0, 1 - v.flatness * v.flatness))) / v.flatness + 1.4;
      const head = tips[0] ? ahead(long, p.u, -more(p)) : [];
      const tail = tips[1] ? ahead(long, q.u, more(q)) : [];
      return { closed: false, segs: [...head, ...core.segs, ...tail], tips, size, nook, lean: Math.max(p.lean || 0, q.lean || 0) };
    }).filter(Boolean);
  };
  const lengthBetween = (c, a, b) => {
    const [lo, hi] = a < b ? [a, b] : [b, a];
    const n = c.segs.length;
    let v = 0;
    for (let i = Math.floor(lo); i < hi - 1e-9; i += 1) v += lengthOf(c.segs[((i % n) + n) % n]) * (Math.min(1, hi - i) - Math.max(0, lo - i));
    return a < b ? v : -v;
  };
  const ahead = (c, u, dist) => {
    const n = c.segs.length;
    const g = Math.sign(dist);
    const out = [];
    let left = Math.abs(dist);
    let v = u;
    let spot = null;
    while (left > 1e-4) {
      const i = g > 0 ? Math.floor(v + 1e-9) : Math.ceil(v - 1e-9) - 1;
      if (!c.closed && (i < 0 || i >= n)) break;
      const s = c.segs[((i % n) + n) % n];
      const from = Math.max(0, Math.min(1, v - i));
      if (spot) {
        const [x, y] = tangent(s, from);
        if (x * spot[0] + y * spot[1] < 0.985) break;
      }
      const l = lengthOf(s) || 1;
      const go = Math.min(((g > 0 ? 1 - from : from) * l), left);
      const to = from + (g * go) / l;
      const [a, b] = g > 0 ? [from, to] : [to, from];
      const bit = s.t === 'L' ? line(at(s, a), at(s, b), 0) : { ...s, a0: s.a0 + s.da * a, da: s.da * (b - a), k: 0 };
      if (go > 1e-4) { if (g > 0) out.push(bit); else out.unshift(bit); }
      spot = tangent(s, to);
      left -= go;
      v = i + to;
      if (go < 1e-6) v += g * 1e-6;
    }
    if (left > 1e-3 && spot) {
      const e = out.length ? (g > 0 ? at(out[out.length - 1], 1) : at(out[0], 0)) : at(c.segs[((Math.floor(u) % n) + n) % n], u - Math.floor(u));
      const f = [e[0] + spot[0] * left * g, e[1] + spot[1] * left * g];
      if (g > 0) out.push(line(e, f, 0));
      else out.unshift(line(f, e, 0));
    }
    return out;
  };

  const clipBy = (c, tip) => {
    const side = ([x, y]) => (x - tip.x) * tip.nx + (y - tip.y) * tip.ny;
    const bits = [];
    c.segs.forEach((q) => {
      const stops = [0, ...crossAt(q, tip).filter((t) => t > 1e-4 && t < 1 - 1e-4), 1];
      stops.slice(1).forEach((t, i) => {
        const u = stops[i];
        if (side(at(q, (u + t) / 2)) < 0) return;
        bits.push(q.t === 'L' ? line(at(q, u), at(q, t), 0) : { ...q, a0: q.a0 + q.da * u, da: q.da * (t - u), k: 0 });
      });
    });
    if (!bits.length) return null;
    const segs = [];
    bits.forEach((q, i) => {
      segs.push(q);
      const next = bits[(i + 1) % bits.length];
      if (hyp(at(q, 1)[0] - at(next, 0)[0], at(q, 1)[1] - at(next, 0)[1]) > 0.01) segs.push(line(at(q, 1), at(next, 0), 0));
    });
    return { closed: true, segs: segs.filter((q) => lengthOf(q) > 0.01) };
  };
  const sizeOf = (c) => Math.abs(areaOf(c)) / 2;
  const nearSeg = (q, polys) => {
    const n = Math.max(4, Math.ceil(lengthOf(q)));
    for (let i = 0; i <= n; i += 1) {
      const [x, y] = at(q, i / n);
      if (inside(x, y, polys) || reach(x, y, polys) < 0.3) return true;
    }
    return false;
  };
  const fromLine = (q, e) => {
    const [tx, ty] = tangent(e, 0);
    const [mx, my] = at(e, 0.5);
    return q.first.some((c) => c.segs.some((b) => {
      if (b.t !== 'L') return false;
      const [bx, by] = tangent(b, 0);
      return Math.abs(tx * by - ty * bx) < 0.05 && reach(mx, my, [[[b.x0, b.y0], [b.x1, b.y1]]]) < 0.6;
    }));
  };
  const shaveDot = (s, shapes, strong, plain, bends = []) => s.contours.flatMap((c) => {
    let list = [c];
    const whole = sizeOf(c);
    const poly = [flat(c)];
    const mid = boxOf([c]);
    const cx = (mid[0] + mid[2]) / 2;
    const cy = (mid[1] + mid[3]) / 2;
    shapes.forEach((q) => {
      if (q.i >= s.i || q.type === 'D' || q.host >= 0) return;
      q.contours.forEach((v) => v.segs.forEach((e) => {
        if (e.t === 'A' && !q.strong && plain && nearSeg(e, poly)) { if (!bends.includes(q)) bends.push(q); return; }
        if (e.t !== 'L' || lengthOf(e) < 3 || !nearSeg(e, poly) || (!q.strong && !fromLine(q, e))) return;
        const [tx, ty] = tangent(e, 0);
        const g = (cx - e.x0) * -ty + (cy - e.y0) * tx;
        const cut = (way, off) => (v2) => clipBy(v2, { x: e.x0 - ty * way * off, y: e.y0 + tx * way * off, nx: -ty * way, ny: tx * way });
        if (q.strong) list = list.flatMap((v2) => [1, -1].map((way) => cut(way, strong)(v2)));
        else if (Math.abs(g) > 0.5) list = list.map(cut(Math.sign(g), plain));
        list = list.filter((v2) => v2 && sizeOf(v2) > Math.min(3.5, whole * 0.12));
      }));
    });
    return list;
  });

  const splitAt = (c, angles, w, gap, round) => {
    const b = boxOf([c]);
    const cx = (b[0] + b[2]) / 2;
    const cy = (b[1] + b[3]) / 2;
    const n = c.segs.length;
    if (total(c) < 48) return [c];
    const h = w / 2;
    const turns = c.segs.map((s, i) => {
      const [ax, ay] = tangent(s, 1);
      const [bx, by] = tangent(c.segs[(i + 1) % n], 0);
      return Math.abs(Math.atan2(ax * by - ay * bx, ax * bx + ay * by));
    });
    const keep = (turn) => (turn < 0.2 ? 0 : h * Math.tan(Math.min(turn, 2.6) / 2) + w * 0.7);
    const spots = [];
    let done = 0;
    c.segs.forEach((s, i) => {
      const l = lengthOf(s);
      const m = Math.max(6, Math.ceil(l / 0.2));
      for (let k = 0; k < m; k += 1) {
        const t = (k + 0.5) / m;
        const [x, y] = at(s, t);
        const before = keep(turns[(i - 1 + n) % n]) - (t * l - gap / 2);
        const after = keep(turns[i]) - ((1 - t) * l - gap / 2);
        const tight = Math.max(0, turns[(i - 1 + n) % n] < 0.2 ? 0 : before, turns[i] < 0.2 ? 0 : after);
        const along = s.t !== 'L' ? null : Math.abs(s.y1 - s.y0) < 0.01 ? x : Math.abs(s.x1 - s.x0) < 0.01 ? y : null;
        const loose = along === null ? 0 : Math.abs(along - Math.round(along / 2) * 2);
        spots.push({ u: i + t, a: Math.atan2(y - cy, x - cx) / RAD, tight, loose, far: done + t * l });
      }
      done += l;
    });
    const full = total(c);
    const picked = [];
    angles.forEach((deg) => {
      let best = spots[0];
      let low = 1e9;
      spots.forEach((s) => {
        const near = picked.reduce((v, q) => { const d = Math.abs(q.far - s.far); return Math.min(v, d, full - d); }, full);
        const cost = Math.abs(((s.a - deg + 540) % 360) - 180) / 12 + s.tight * 3 + s.loose * 0.8 + (picked.length ? Math.max(0, full * 0.28 - near) : 0);
        if (cost < low - 1e-6) { low = cost; best = s; }
      });
      picked.push(best);
    });
    const order = picked.sort((p, q) => p.u - q.u);
    const short = order.some((p, i) => { const q = order[(i + 1) % order.length]; return (((q.far - p.far) % full) + full) % full < gap + w * 1.2; });
    if (short) return [c];
    const cuts = order.map((q) => q.u);
    const slit = (u, way) => {
      const s = c.segs[Math.floor(u)];
      const v = walk(c, u, (way * gap) / 2);
      if (round || s.t === 'L' || s.rx > 12) return { u: v };
      const [x, y] = at(s, u - Math.floor(u));
      const [tx, ty] = tangent(s, u - Math.floor(u));
      return { u: v, tip: { x: x + (tx * way * gap) / 2, y: y + (ty * way * gap) / 2, nx: tx * way, ny: ty * way, far: h + 1.6 } };
    };
    return cuts.map((u, i) => {
      const to = i + 1 < cuts.length ? cuts[i + 1] : cuts[0] + n;
      const p = slit(u, 1);
      const q = slit(to >= n ? to - n : to, -1);
      const end = to >= n ? q.u + n : q.u;
      const core = slice(c, p.u, end);
      if (!p.tip && !q.tip) return core;
      return { closed: false, segs: [...(p.tip ? ahead(c, p.u, -1) : []), ...core.segs, ...(q.tip ? ahead(c, q.u, 1) : [])], tips: [p.tip || null, q.tip || null] };
    });
  };

  const pathOf = (contours, digits = 2) => contours.map((c) => {
    const f = 10 ** digits;
    const v = (q) => +(Math.round(q * f) / f).toFixed(digits);
    const [x, y] = at(c.segs[0], 0);
    let d = `M${v(x)} ${v(y)}`;
    c.segs.forEach((s, i) => {
      if (s.t === 'L') {
        if (c.closed && i === c.segs.length - 1) return;
        d += `L${v(s.x1)} ${v(s.y1)}`;
        return;
      }
      const parts = Math.abs(s.da) > (digits > 2 ? Math.PI * 1.2 : TAU - 0.01) ? 2 : 1;
      for (let k = 1; k <= parts; k += 1) {
        const [ex, ey] = at(s, k / parts);
        d += `A${v(s.rx)} ${v(s.ry)} 0 ${Math.abs(s.da / parts) > Math.PI + 1e-4 ? 1 : 0} ${s.da > 0 ? 1 : 0} ${v(ex)} ${v(ey)}`;
      }
    });
    return d + (c.closed ? 'Z' : '');
  }).join('');

  const shiftBy = (contours, x, y) => contours.map((c) => ({
    ...c,
    segs: c.segs.map((s) => (s.t === 'L' ? { ...s, x0: s.x0 + x, x1: s.x1 + x, y0: s.y0 + y, y1: s.y1 + y } : { ...s, cx: s.cx + x, cy: s.cy + y })),
  }));
  const shut = (contours) => contours.map((c) => {
    if (c.closed) return c;
    const a = at(c.segs[c.segs.length - 1], 1);
    const b = at(c.segs[0], 0);
    return { ...c, closed: true, segs: hyp(a[0] - b[0], a[1] - b[1]) > 0.01 ? [...c.segs, line(a, b, 0)] : c.segs };
  });

  const relate = (shapes) => {
    const strokes = [];
    shapes.forEach((s, i) => {
      s.i = i;
      s.rawArea = shut(s.contours).map((c) => flat(c));
      if (s.type === 'D') return;
      s.contours.forEach((c, k) => strokes.push({ i, k, c, poly: flat(c), tips: c.closed ? [] : [at(c.segs[0], 0), at(c.segs[c.segs.length - 1], 1)] }));
    });
    const deep = (pts, b) => pts.filter(([x, y]) => inside(x, y, b.rawArea) && reach(x, y, b.rawArea) > 1).length / pts.length;
    const samples = (cs) => cs.flatMap((c) => c.segs.flatMap((q) => [0.1, 0.3, 0.5, 0.7, 0.9].map((t) => at(q, t))));
    const yields = new Set();
    strokes.forEach((a) => {
      if (shapes[a.i].strong) return;
      strokes.forEach((b) => {
        if (a === b) return;
        const touch = a.tips.some(([x, y]) => reach(x, y, [b.poly]) < 1.1 && b.tips.every(([u, v]) => hyp(u - x, v - y) > 2.2));
        if (touch) yields.add(`${a.i}.${a.k}>${b.i}.${b.k}`);
      });
      shapes.forEach((b) => {
        if (b.type !== 'B' || b.i === a.i) return;
        const touch = a.tips.some(([x, y]) => reach(x, y, b.rawArea) < 1.1);
        if (touch && deep(samples([a.c]), b) < 0.05) yields.add(`${a.i}.${a.k}>${b.i}`);
      });
    });
    const under = new Set();
    yields.forEach((key) => {
      const [a, b] = key.split('>').map((v) => parseInt(v, 10));
      if (a !== b) under.add(`${a}>${b}`);
    });
    const shares = (a, b) => a.c.segs.some((q) => q.t === 'L' && lengthOf(q) > 5 && [0.1, 0.3, 0.5, 0.7, 0.9].every((t) => { const [x, y] = at(q, t); return reach(x, y, [b.poly]) < 0.3; }));
    strokes.forEach((a) => {
      if (!shapes[a.i].accent || shapes[a.i].strong) return;
      strokes.forEach((b) => {
        if (a.i !== b.i && !shapes[b.i].accent && shares(a, b)) under.add(`${a.i}>${b.i}`);
      });
    });
    const bodies = shapes.filter((s) => s.type === 'B');
    shapes.forEach((s) => {
      const pts = samples(s.contours);
      const tips = s.contours.flatMap((c) => (c.closed ? [] : [at(c.segs[0], 0), at(c.segs[c.segs.length - 1], 1)]));
      const sticks = (b) => [...pts, ...tips].some(([x, y]) => !inside(x, y, b.rawArea) && reach(x, y, b.rawArea) > 4.5);
      const home = bodies.find((b) => b !== s && deep(pts, b) > (s.type === 'B' ? 0.6 : 0.55) && !sticks(b));
      s.host = home && !s.over && !s.strong ? home.i : -1;
    });
    shapes.forEach((s) => { s.full = shapes.some((q) => q.host === s.i); });
    return { shapes, yields, rows: stack(shapes, under) };
  };
  const stack = (shapes, under) => {
    const rows = shapes.map((s) => s.i);
    const below = (a, b) => under.has(`${a}>${b}`) && !under.has(`${b}>${a}`);
    for (let n = 0; n < shapes.length * 3; n += 1) {
      const from = rows.findIndex((a, k) => rows.some((b, m) => m > k && below(a, b)));
      if (from < 0) break;
      const a = rows[from];
      const last = rows.reduce((v, b, m) => (below(a, b) ? m : v), from);
      rows.splice(from, 1);
      rows.splice(last, 0, a);
    }
    return rows;
  };

  const cache = new Map();
  const read = (icon, taste) => {
    const faces = icon.faces && (taste === 'solid' || taste === 'block');
    const key = faces ? `${icon.id}~f` : icon.id;
    if (!cache.has(key)) cache.set(key, relate(joinTips((faces ? icon.faces : icon.shapes).map(readShape))));
    return cache.get(key);
  };

  const nameOf = (type, accent) => ({ B: accent ? '部品' : '本体', R: '輪', L: '線', D: '点' }[type]);
  const idOf = { B: 'body', R: 'ring', L: 'line', D: 'dot' };

  const build = (icon, taste, set) => {
    const { w, r, g } = set;
    const bead = 0.72 + 0.07 * w;
    const angle = taste === 'angle';
    const round = set.cap === 'round';
    const cap = round ? 'round' : 'butt';
    const join = round || (r > 0 && !angle) ? 'round' : 'miter';
    const { shapes: base, yields, rows } = read(icon, taste);
    const shapes = base.map((s, i) => ({
      ...s,
      i,
      first: s.contours,
      contours: s.contours.map((c) => {
        let q = s.type === 'D' && c.rigid ? { ...c, segs: c.segs.map((v) => ({ ...v, rx: v.rx * bead, ry: v.ry * bead })) } : c;
        if (angle) q = octagon(q);
        return corners(tidy(q), s.type === 'D' ? (angle ? 0 : Math.min(r, 1.2)) : r, angle);
      }),
    }));
    const gives = (a, i, b, k) => yields.has(`${a.i}.${i}>${b.i}${k === undefined ? '' : `.${k}`}`);
    const tuck = (s, k) => {
      const c = s.contours[k];
      if (c.closed || s.strong) return c;
      const polys = [];
      shapes.forEach((q) => {
        if (q.type === 'D') return;
        q.contours.forEach((v, n) => { if ((q !== s || n !== k) && (gives(s, k, q, n) || (q !== s && gives(s, k, q)))) polys.push(flat(v)); });
      });
      if (!polys.length && taste !== 'angle') return c;
      const n = c.segs.length;
      const long = total(c);
      const stop = (u, way) => {
        const [x, y] = at(c.segs[way > 0 ? 0 : n - 1], way > 0 ? 0 : 1);
        const d = reach(x, y, polys);
        if (d < 0.35 || d > w) return u;
        for (let far = 0.2; far < Math.min(w * 1.6, long / 3); far += 0.2) {
          const v = walk(c, u, way * far);
          const m = Math.min(n - 1, Math.floor(v));
          const [px, py] = at(c.segs[m], v - m);
          if (reach(px, py, polys) < 0.2) return v;
        }
        return u;
      };
      const a = stop(0, 1);
      const b = stop(n, -1);
      const cutTo = a > 0 || b < n ? slice(c, a, b) : c;
      if (taste !== 'angle' || cap !== 'butt') return cutTo;
      const solids = shapes.filter((q) => q.type === 'D' && q !== s).flatMap((q) => q.contours.map((v) => flat(v)));
      const bite = (seg, t, way) => {
        const [x, y] = at(seg, t);
        if (reach(x, y, [...polys, ...solids]) > 0.35) return null;
        const [tx, ty] = tangent(seg, t);
        return [[x, y], [x + tx * way * w * 0.2, y + ty * way * w * 0.2]];
      };
      const { segs } = cutTo;
      const head = bite(segs[0], 0, -1);
      const tail = bite(segs[segs.length - 1], 1, 1);
      if (!head && !tail) return cutTo;
      return { ...cutTo, segs: [...(head ? [line(head[1], head[0], 0)] : []), ...segs, ...(tail ? [line(tail[0], tail[1], 0)] : [])] };
    };
    const parts = [];
    const flaws = [];
    const add = (s, more) => parts.push({ key: `${s.i}${more.tail || ''}`, type: s.type, accent: s.accent, cap, join, w, color: s.accent ? 1 : 0, ...more, ...(s.sober && taste === 'gap' ? { color: 0 } : {}) });
    const addLine = (s, pieces, more = {}) => {
      if (!pieces.length) return;
      const width = more.w || w;
      if (pieces.some((c) => c.tips)) add(s, { mode: 'fill', grow: 0, contours: pieces.flatMap((c) => outlineOf(c, width, cap, join)), ...more });
      else add(s, { mode: 'stroke', contours: pieces, ...more });
    };
    const inks = new Map();
    const inkFor = (key, make) => {
      if (!inks.has(key)) inks.set(key, make());
      return inks.get(key);
    };
    const wholeInk = (s, k, width) => inkFor(`${s.i}.${k}`, () => (s.type === 'D' ? solidInk(s.contours[k], 0) : inkOf(outlineOf(s.contours[k], width, cap, join))));
    const strongInks = (s, width) => shapes.filter((q) => q.strong && q.i < s.i).flatMap((q) => q.contours.map((c, k) => wholeInk(q, k, width)));
    const hasAccent = shapes.some((s) => s.accent);

    if (taste === 'round' || taste === 'angle' || taste === 'shift') {
      if (taste === 'shift') {
        const solid = shapes.filter((s) => s.type === 'B' || s.type === 'R');
        const back = solid.length
          ? solid.flatMap((s) => shiftBy(shut(s.contours), g, g))
          : shiftBy([circle(24, 24, 15)], g, g);
        parts.push({ key: 'back', type: 'back', accent: true, mode: 'fill', w: 0, grow: 0, contours: back, color: 1, cap, join });
      }
      shapes.forEach((s) => {
        const color = taste === 'shift' ? 0 : s.accent ? 1 : 0;
        const slot = Math.max(1.6, w * 0.75);
        if (s.type === 'D') {
          const dots = shaveDot(s, shapes, w / 2 + slot, 0);
          if (dots.length) add(s, { mode: 'fill', grow: 0, contours: dots, color });
          return;
        }
        const blocks = s.strong ? [] : strongInks(s, w);
        addLine(s, s.contours.flatMap((q, k) => {
          const c = tuck(s, k);
          return trim(c, blocks.length ? blocks.filter(reaches(c, w, slot)) : blocks, w, slot, round, 5);
        }), { color });
      });
      const level = (p) => (p.type === 'back' ? 1e3 : rows.indexOf(parseInt(p.key, 10)));
      return finish(parts.map((p, i) => [p, level(p), i]).sort((a, b) => b[1] - a[1] || b[2] - a[2]).map(([p]) => p), flaws);
    }

    const area = taste !== 'gap';
    const width = area ? w * 1.3 : w;
    const flush = taste === 'solid';
    const joined = new Set();
    const joins = (a, b) => { if (flush) joined.add(`${a.i}>${b.i}`); return true; };
    const merges = (s, k, q) => gives(s, k, q) && (flush || s.accent === q.accent);
    const along = (c, q) => flush && c.segs.some((v) => v.t === 'L' && lengthOf(v) > 5 && [0.1, 0.3, 0.5, 0.7, 0.9].some((t) => { const [x, y] = at(v, t); const [u, z] = at(v, Math.min(1, t + 0.15)); return reach(x, y, q.rawArea) < 0.3 && reach(u, z, q.rawArea) < 0.3; }));
    const pinned = (c, q) => flush && !c.closed && [at(c.segs[0], 0), at(c.segs[c.segs.length - 1], 1)].some(([x, y]) => q.contours.some((v) => inside(x, y, [flat(v)]) || reach(x, y, [flat(v)]) < 1.1));
    const carve = (s, k, all, own) => {
      const c = s.contours[k];
      const mine = boxOf([c]);
      const far = g + width / 2;
      const close = ({ box }) => mine[0] - far < box[2] && mine[2] + far > box[0] && mine[1] - far < box[3] && mine[3] + far > box[1];
      const reach5 = reaches(c, width, g);
      const near = all.filter(close).filter(reach5);
      const kin = own.filter(close).filter(reach5);
      if (kin.length) {
        const got = trim(c, [...near, ...kin], width, g, round);
        if (got.length > 1 && got.every((q) => (q.size || total(q)) >= width * (round ? 0.8 : 1.3))) return got;
      }
      if (!near.length) return [c];
      const full = total(c);
      const tries = [1, 0.75, 0.5].map((f) => () => trim(c, near, width, g * f, round));
      const crossed = shapes.some((q) => q.strong && q.i < s.i);
      const good = (got) => got.length && got.reduce((v, q) => v + (q.size || total(q)) + (round ? width : 0), 0) > full * (crossed ? 0.24 : 0.3);
      for (let i = 0; i < tries.length; i += 1) {
        const got = tries[i]();
        if (good(got)) {
          if (i) flaws.push(`${s.i}.${k} すき間を${i === 1 ? '3/4' : '半分'}に狭めた`);
          got.forEach((q) => {
            if (q.lean > 0.5) flaws.push(`${s.i}.${k} 切り口が平行でない(差${q.lean.toFixed(1)})`);
            if (q.nook) flaws.push(`${s.i}.${k} 線の先の角に当たって切れている`);
          });
          return got;
        }
      }
      flaws.push(`${s.i}.${k} 短すぎて切れなかった`);
      return [c];
    };
    const settled = new Map();
    const settle = (s, k) => {
      const key = `${s.i}.${k}`;
      if (settled.has(key)) return settled.get(key);
      settled.set(key, null);
      const fronts = [];
      const own = [];
      shapes.forEach((q) => {
        if (q.type === 'D') {
          if (q.weld || pinned(s.contours[k], q)) { joins(s, q); return; }
          if (q.i < s.i) q.contours.forEach((c, n) => fronts.push(wholeInk(q, n, width)));
          return;
        }
        if (area && q.type === 'B') {
          if (q === s || q.host >= 0) return;
          if ((merges(s, k, q) || along(s.contours[k], q)) && joins(s, q)) return;
          if (q.i < s.i || gives(s, k, q)) q.contours.forEach((c, n) => fronts.push(inkFor(`body${q.i}.${n}`, () => solidInk(shut([c])[0], w / 2, join))));
          return;
        }
        if (area && q.host >= 0) return;
        q.contours.forEach((c, n) => {
          if (q.i === s.i && (n === k || s.weld)) return;
          const before = q.i < s.i || (q.i === s.i && n < k);
          if (flush && gives(s, k, q, n) && joins(s, q)) return;
          if (!gives(s, k, q, n) && !(before && !gives(q, n, s, k))) return;
          const done = settle(q, n);
          (q === s ? own : fronts).push(done && done.length ? inkFor(`cut${q.i}.${n}`, () => inkOf(done.flatMap((v) => outlineOf(v, width, cap, join)))) : wholeInk(q, n, width));
        });
      });
      if (flush) s.contours[k] = tuck(s, k);
      const got = carve(s, k, fronts, own);
      settled.set(key, got);
      return got;
    };

    const wrap = (s, bends) => bends.map((q) => {
      const outside = s.contours.some((c) => flat(c).some(([x, y]) => !inside(x, y, q.rawArea) && reach(x, y, q.rawArea) > w));
      return q.type === 'B' && outside
        ? { contours: shut(q.contours), fill: true, w: w + g * 2, cap, join }
        : { contours: q.contours, fill: false, w: w + g * 2, cap, join };
    });
    if (!area) {
      shapes.forEach((s) => {
        if (s.type === 'D') {
          const bends = [];
          const dots = shaveDot(s, shapes, w / 2 + g, w / 2 + g, bends);
          if (dots.length) add(s, { mode: 'fill', grow: 0, contours: dots, ...(bends.length ? { cuts: wrap(s, bends) } : {}) });
          return;
        }
        const pieces = s.contours.flatMap((c, k) => settle(s, k));
        const whole = pieces.length === 1 && pieces[0].closed && s.contours.length === 1;
        const box = whole ? boxOf(pieces) : null;
        if (whole && Math.min(box[2] - box[0], box[3] - box[1]) > 19.5) {
          const cuts = splitAt(pieces[0], icon.cut || [-52, 128], w, g + (round ? w : 0), round);
          if (cuts.length > 1 && !hasAccent && !icon.mono) {
            addLine(s, [cuts[1]]);
            addLine(s, [cuts[0]], { tail: 'b', accent: true, color: 1 });
            return;
          }
          addLine(s, cuts);
          return;
        }
        addLine(s, pieces);
      });
      return finish(parts.reverse(), flaws);
    }

    const block = taste === 'block';
    const plain = shapes.filter((s) => s.type === 'B' && !s.accent);
    const late = [];
    const edges = new Map();
    const toneOf = (s) => (s.accent ? 1 : block && plain.indexOf(s) % 2 ? 2 : 0);
    const pattern = (q, contours, fill, size) => ({ contours, fill, w: size, cap, join: q.type === 'D' ? 'round' : join });
    const through = (q, home) => (q.type !== 'L' ? q.contours : q.contours.map((c) => {
      if (c.closed) return c;
      const past = (seg, t, g) => {
        const [x, y] = at(seg, t);
        const [tx, ty] = tangent(seg, t);
        const side = (d) => inside(x + tx * g * 2.4 - ty * d, y + ty * g * 2.4 + tx * d, home.rawArea);
        const out = reach(x, y, home.rawArea) < 1.3 && !side(0) && !side(w / 2) && !side(-w / 2);
        return out ? [[x, y], [x + tx * g * w * 1.6, y + ty * g * w * 1.6]] : null;
      };
      const head = past(c.segs[0], 0, -1);
      const tail = past(c.segs[c.segs.length - 1], 1, 1);
      if (!head && !tail) return c;
      return { ...c, segs: [...(head ? [line(head[1], head[0], 0)] : []), ...c.segs, ...(tail ? [line(tail[0], tail[1], 0)] : [])] };
    }));
    const touches = (cut, more) => {
      const a = boxOf(cut.contours);
      const b = boxOf(more.contours);
      const m = (cut.w || 0) / 2 + (more.w || 0) / 2 + 0.5;
      return a[0] - m < b[2] && b[0] < a[2] + m && a[1] - m < b[3] && b[1] < a[3] + m;
    };
    const zone = (q, pieces) => {
      const ring = pieces.filter((c) => c.closed);
      const open = pieces.filter((c) => !c.closed).map((c, k, all) => {
        const rest = [...ring, ...all.filter((v, n) => n !== k)].map((v) => flat(v));
        if (!rest.length || round) return c;
        const n = c.segs.length;
        const dip = (seg, t) => { const [x, y] = at(seg, t); return reach(x, y, rest) < 0.4 && lengthOf(seg) > w * 1.5; };
        const head = dip(c.segs[0], 0) ? w * 0.25 / lengthOf(c.segs[0]) : 0;
        const tail = dip(c.segs[n - 1], 1) ? 1 - w * 0.25 / lengthOf(c.segs[n - 1]) : 1;
        return head || tail < 1 ? { ...c, segs: c.segs.map((v, i) => (v.t === 'L' && ((!i && head) || (i === n - 1 && tail < 1)) ? { ...line(at(v, i ? 0 : head), at(v, i === n - 1 ? tail : 1), v.k) } : v)) } : c;
      });
      return [
        ...(ring.length ? [pattern(q, ring, false, width + g * 2)] : []),
        ...(open.length ? [pattern(q, open.flatMap((c) => outlineOf(c, width, cap, join)), true, g * 2)] : []),
      ];
    };
    shapes.forEach((s) => {
      const home = s.host >= 0 ? shapes[s.host] : null;
      if (s.type === 'B') {
        const cuts = [];
        const outer = [];
        shapes.forEach((q) => {
          if (q === s) return;
          if (q.host === s.i) {
            if (q.type === 'B') cuts.push(pattern(q, shut(q.contours), true, w + g * 2));
            else if (block && q.accent && !s.accent) return;
            else cuts.push(q.type === 'D' ? pattern(q, q.contours, true, 0) : pattern(q, through(q, s), false, w * 0.95));
            return;
          }
          if (q.i > s.i || s.host === q.i || q.host >= 0) return;
          if (q.type === 'B') outer.push(pattern(q, shut(q.contours), true, w + g * 2));
          else if (q.type === 'D') outer.push(pattern(q, q.contours, true, g * 2));
          else outer.push(...zone(q, q.contours.flatMap((c, k) => (gives(q, k, s) || along(c, s) ? [] : settle(q, k)))));
        });
        edges.set(s.i, outer);
        cuts.push(...outer);
        const body = { mode: 'fill', grow: w, contours: shut(s.contours), cuts };
        if (!block) { add(s, body); return; }
        if (s.accent) { add(s, { ...body, color: 1 }); return; }
        const box = boxOf(s.contours);
        const mx = (box[0] + box[2]) / 2;
        const my = (box[1] + box[3]) / 2;
        const lean = s.full ? 'n' : icon.split || 'n';
        if (lean === 'n' || box[2] - box[0] < 14) { add(s, { ...body, color: toneOf(s) }); return; }
        const dir = { v: [1, 0], h: [0, 1], d: [Math.SQRT1_2, Math.SQRT1_2], u: [Math.SQRT1_2, -Math.SQRT1_2] }[lean];
        add(s, { ...body, half: { x: mx, y: my, nx: -dir[0], ny: -dir[1], off: g / 2 }, color: 0 });
        add(s, { ...body, half: { x: mx, y: my, nx: dir[0], ny: dir[1], off: g / 2 }, color: 2, tail: 'b' });
        return;
      }
      if (home) {
        if (!block || !s.accent || home.accent) return;
        const color = toneOf(home) === 2 ? 1 : 2;
        const cuts = shapes.filter((q) => q.strong && q.i < s.i).flatMap((q) => zone(q, q.contours));
        if (s.type === 'D') { late.push([s, { mode: 'fill', grow: 0, contours: s.contours, color, cuts }, home]); return; }
        const long = through(s, home);
        const clip = long.some((c, k) => c !== s.contours[k]) ? { contours: shut(home.contours), w, join } : null;
        late.push([s, { mode: 'stroke', contours: long, w, color, cuts, clip }, home]);
        return;
      }
      if (s.type === 'D') {
        const bends = [];
        const dots = shaveDot(s, shapes, width / 2 + g, flush ? 0 : w / 2 + g, bends);
        shapes.forEach((q) => { if (q.i < s.i && !q.strong) joins(s, q); });
        if (dots.length) add(s, { mode: 'fill', grow: 0, contours: dots, color: s.accent ? 1 : block ? 2 : 0, ...(bends.length ? { cuts: wrap(s, bends) } : {}) });
        return;
      }
      const pieces = s.contours.flatMap((c, k) => settle(s, k));
      const free = shapes.filter((q) => q.type === 'L' && !q.accent && q.host < 0);
      const body = plain.find((q) => s.contours.some((c, k) => merges(s, k, q)));
      const alt = block && !s.accent && !body && free.indexOf(s) % 2 === 1;
      addLine(s, pieces, { w: width, color: s.accent ? 1 : alt ? 2 : body ? toneOf(body) : 0 });
    });
    const behind = (p) => {
      const i = parseInt(p.key, 10);
      return p.type === 'D' && shapes[i].host < 0 && shapes.some((q) => q.type === 'B' && q.i < i);
    };
    const rank = (p) => (p.type === 'B' ? 1 : p.type === 'D' && !behind(p) ? 2 : 0);
    const spotOf = (q, i) => (rank(q) ? i : behind(q) ? -999 + parseInt(q.key, 10) * -1 : -rows.indexOf(parseInt(q.key, 10)));
    const order = parts.map((q, i) => [q, rank(q), spotOf(q, i)]).sort((a, b) => a[1] - b[1] || a[2] - b[2]).map(([q]) => q);
    parts.length = 0;
    parts.push(...order);
    const known = (list) => new Set(list.map((c) => c.contours));
    late.forEach(([s, more, home]) => {
      const seen = known(more.cuts);
      const rim = (edges.get(home.i) || []).filter((c) => !seen.has(c.contours) && touches(c, more));
      add(s, { ...more, cuts: [...more.cuts, ...rim], late: true });
    });
    parts.joined = joined;
    return finish(parts, flaws);
  };

  const finish = (parts, flaws) => {
    const count = {};
    parts.forEach((p) => { const k = p.type === 'back' ? 'back' : nameOf(p.type, p.accent); count[k] = (count[k] || 0) + 1; });
    const seen = {};
    const ids = {};
    const spot = (p) => {
      const b = boxOf(p.contours);
      const area = Math.max(1, (b[2] - b[0]) * (b[3] - b[1]));
      return [p.type === 'back' ? -99 : -Math.round(Math.log2(area) / 1.5), b[1] * 2 + b[0]];
    };
    parts.map((p) => [p, ...spot(p)]).sort((a, b) => a[1] - b[1] || a[2] - b[2]).forEach(([p], i) => {
      p.order = i;
      const label = p.type === 'back' ? '面' : nameOf(p.type, p.accent);
      const k = p.type === 'back' ? 'back' : label;
      seen[k] = (seen[k] || 0) + 1;
      p.name = count[k] > 1 ? `${label}${seen[k]}` : label;
      const base = p.type === 'back' ? 'back' : idOf[p.type];
      ids[base] = (ids[base] || 0) + 1;
      p.id = ids[base] > 1 ? `${base}-${ids[base]}` : base;
      p.d = pathOf(p.contours);
      [...(p.cuts || []), ...(p.clip ? [p.clip] : [])].forEach((c) => { c.d = pathOf(c.contours); });
    });
    parts.flaws = flaws;
    return parts;
  };

  root.ICOMO_ENGINE = { build, read, finish, pathOf, outlineOf, growOf, at, flat, boxOf, num, lengthOf, corners, tidy, reach };
})(typeof window === 'undefined' ? globalThis : window);
