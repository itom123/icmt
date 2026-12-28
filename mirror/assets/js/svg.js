((root) => {
  const { num, pathOf, outlineOf, growOf } = root.ICOMO_ENGINE;
  let waiting = null;

  const load = () => {
    if (root.paper) return Promise.resolve();
    if (!waiting) {
      waiting = new Promise((ok, no) => {
        const tag = document.createElement('script');
        tag.src = 'assets/js/vendor/paper-core.min.js';
        tag.onload = () => { ready(); ok(); };
        tag.onerror = () => { waiting = null; no(new Error('paper')); };
        document.head.append(tag);
      });
    }
    return waiting;
  };
  const ready = () => {
    root.paper.setup(new root.paper.Size(48, 48));
    root.paper.settings.insertItems = false;
  };

  const merge = (list) => {
    const { CompoundPath } = root.paper;
    return list.filter(Boolean).reduce((sum, d) => {
      const item = new CompoundPath({ pathData: d, fillRule: 'nonzero' });
      const clean = item.unite();
      return sum ? sum.unite(clean) : clean;
    }, null);
  };
  const stroked = (contours, w, cap, join) => merge(contours.map((c) => pathOf(outlineOf(c, w, cap, join), 4)));
  const filled = (contours, w, join) => merge(contours.map((c) => pathOf([w > 0 ? growOf(c, w / 2, join) : c], 4)));

  const tracedOf = (d) => {
    const item = new root.paper.CompoundPath(d);
    return (item.children.length ? item.children : [item]).map((q) => {
      q.flatten(0.04);
      const pts = q.segments.map((v) => v.point);
      return { closed: q.closed, segs: pts.slice(1).map((v, i) => ({ t: 'L', x0: pts[i].x, y0: pts[i].y, x1: v.x, y1: v.y, k: 0 })) };
    });
  };
  const solidOf = (p) => {
    const { Path } = root.paper;
    let item = p.mode === 'stroke' ? stroked(p.drawn ? tracedOf(p.d) : p.contours, p.w, p.cap, p.join) : filled(p.contours, p.grow, p.join);
    (p.cuts || []).forEach((c) => {
      const hole = c.fill ? filled(c.contours, c.w, c.join) : stroked(c.contours, c.w, c.cap, c.join);
      if (hole) item = item.subtract(hole);
    });
    if (p.half) {
      const { x, y, nx, ny, off } = p.half;
      const ox = x + nx * off;
      const oy = y + ny * off;
      const far = 90;
      const plane = new Path({
        segments: [[ox - ny * far, oy + nx * far], [ox + ny * far, oy - nx * far], [ox + ny * far + nx * far, oy - nx * far + ny * far], [ox - ny * far + nx * far, oy + nx * far + ny * far]],
        closed: true,
      });
      item = item.intersect(plane);
    }
    if (p.clip) item = item.intersect(filled(p.clip.contours, p.clip.w, p.clip.join));
    const bits = item.children || [item];
    const big = Math.max(0, ...bits.map((q) => Math.abs(q.area)));
    const least = Math.min(big * 0.15, 0.38 * p.w * p.w);
    return bits.filter((q) => Math.abs(q.area) > Math.max(0.02, least)).map((q) => q.getPathData(null, 2)).join('');
  };

  const cutting = (p) => Boolean(p.grow || (p.cuts && p.cuts.length) || p.half || p.clip);
  const needs = (parts, outline) => outline || parts.some((p) => p.deep || cutting(p));

  const plainOf = (parts, colorOf, outline) => parts.map((p) => {
    const line = p.mode === 'stroke' && !outline && !cutting(p);
    const base = { id: p.id, order: p.order, key: p.key, name: p.name, kind: p.type === 'back' ? 'back' : line ? 'line' : 'fill', color: colorOf(p) };
    if (line) return { ...base, d: p.d, w: p.w, cap: p.cap, join: p.join };
    return { ...base, d: p.mode === 'fill' && !cutting(p) ? p.d : solidOf(p) };
  }).filter((s) => s.d);
  const shapesOf = (parts, colorOf, outline) => {
    const deep = parts.length && parts[0].deep;
    return deep ? root.ICOMO_CRAFT.deepen(plainOf(parts, colorOf, true), deep) : plainOf(parts, colorOf, outline);
  };

  const markup = (shapes, { size = 48, title = '', motion = null } = {}) => {
    const rows = shapes.map((s, i) => {
      const cls = motion ? ` class="icomo__${s.kind}" pathLength="1" style="${motion.vars(s, i, shapes)}"` : '';
      if (s.kind === 'line') return `    <path id="${s.id}"${cls} d="${s.d}" fill="none" stroke="${s.color}" stroke-width="${num(s.w)}" stroke-linecap="${s.cap}" stroke-linejoin="${s.join}"/>`;
      return `    <path id="${s.id}"${cls} d="${s.d}" fill="${s.color}"${motion ? ` stroke="${s.color}" stroke-width="0"` : ''}/>`;
    }).join('\n');
    const css = motion ? `  <style>${motion.css}</style>\n` : '';
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 48 48" fill="none"${motion ? ` class="${motion.name}"` : ''}>\n${title ? `  <title>${title}</title>\n` : ''}${css}  <g${motion ? ' class="icomo__all"' : ''}>\n${rows}\n  </g>\n</svg>`;
  };

  const live = (shapes, vars, size = 48) => `<svg class="icomo" viewBox="0 0 48 48" width="${size}" height="${size}" fill="none" aria-hidden="true"><g class="icomo__all">${shapes.map((s) => {
    const base = `data-key="${s.key}" class="icomo__${s.kind}" pathLength="1" style="${vars(s)}" d="${s.d}"`;
    return s.kind === 'line'
      ? `<path ${base} stroke="${s.color}" stroke-width="${num(s.w)}" stroke-linecap="${s.cap}" stroke-linejoin="${s.join}"/>`
      : `<path ${base} fill="${s.color}" stroke="${s.color}" stroke-width="0"/>`;
  }).join('')}</g></svg>`;

  const react = (shapes, { id, title = '', motion = null }) => {
    const name = `${id.split('-').map((w) => w[0].toUpperCase() + w.slice(1)).join('')}Icon`;
    const rows = shapes.map((s) => {
      const cls = motion ? ` className="icomo__${s.kind}" pathLength="1"` : '';
      if (s.kind === 'line') return `        <path${cls} d="${s.d}" stroke="${s.color}" strokeWidth="${num(s.w)}" strokeLinecap="${s.cap}" strokeLinejoin="${s.join}" />`;
      return `        <path${cls} d="${s.d}" fill="${s.color}"${motion ? ` stroke="${s.color}" strokeWidth="0"` : ''} />`;
    }).join('\n');
    const scope = motion && motion.name.split(' ')[1];
    const own = motion && `${scope}-${motion.key}`;
    const css = motion ? `${motion.css.split(scope).join(own)}${shapes.map((s, i) => `.${own} path:nth-child(${i + 1}){${motion.vars(s, i, shapes)}}`).join('')}` : '';
    return [
      `export default function ${name}({ size = 48, className = '' }) {`,
      '  return (',
      `    <svg xmlns="http://www.w3.org/2000/svg" width={size} height={size} viewBox="0 0 48 48" fill="none" className={${motion ? `\`${own} \${className}\`` : 'className'}}>`,
      `      <title>${title}</title>`,
      ...(motion ? [`      <style>{\`${css}\`}</style>`] : []),
      `      <g${motion ? ' className="icomo__all"' : ''}>`,
      rows,
      '      </g>',
      '    </svg>',
      '  );',
      '}',
      '',
    ].join('\n');
  };

  root.ICOMO_SVG = { load, needs, shapesOf, solidOf, markup, react, live };
})(window);
