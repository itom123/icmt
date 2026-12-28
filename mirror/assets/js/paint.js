((root) => {
  const pad = document.createElement('canvas');
  const pen = pad.getContext('2d', { willReadFrequently: false });

  const trace = (ctx, p, d, mode, w) => {
    const path = new Path2D(d);
    ctx.lineCap = p.cap;
    ctx.lineJoin = p.join;
    ctx.miterLimit = 4;
    if (mode === 'fill') ctx.fill(path);
    if (w > 0) {
      ctx.lineWidth = w;
      ctx.stroke(path);
    }
  };

  const one = (ctx, p, color) => {
    ctx.fillStyle = color;
    ctx.strokeStyle = color;
    trace(ctx, p, p.d, p.mode, p.mode === 'stroke' ? p.w : p.grow);
  };

  const draw = (ctx, parts, size, colorOf, scale = 1) => {
    const px = Math.round(size * scale);
    parts.forEach((p) => {
      const color = colorOf(p);
      ctx.save();
      if (!(p.cuts && p.cuts.length) && !p.half) {
        ctx.scale(size / 48, size / 48);
        one(ctx, p, color);
        ctx.restore();
        return;
      }
      if (pad.width !== px) { pad.width = px; pad.height = px; }
      pen.setTransform(1, 0, 0, 1, 0, 0);
      pen.clearRect(0, 0, px, px);
      pen.save();
      pen.scale(px / 48, px / 48);
      if (p.half) {
        const { x, y, nx, ny, off } = p.half;
        const ox = x + nx * off;
        const oy = y + ny * off;
        const far = 90;
        pen.beginPath();
        pen.moveTo(ox - ny * far, oy + nx * far);
        pen.lineTo(ox + ny * far, oy - nx * far);
        pen.lineTo(ox + ny * far + nx * far, oy - nx * far + ny * far);
        pen.lineTo(ox - ny * far + nx * far, oy + nx * far + ny * far);
        pen.closePath();
        pen.clip();
      }
      one(pen, p, color);
      pen.globalCompositeOperation = 'destination-out';
      (p.cuts || []).forEach((c) => {
        pen.fillStyle = '#000000';
        pen.strokeStyle = '#000000';
        trace(pen, c, c.d, c.fill ? 'fill' : 'stroke', c.w);
      });
      pen.restore();
      ctx.drawImage(pad, 0, 0, px, px, 0, 0, size, size);
      ctx.restore();
    });
  };

  const shapes = (ctx, list, size) => {
    ctx.save();
    ctx.scale(size / 48, size / 48);
    list.forEach((s) => {
      ctx.fillStyle = s.color;
      ctx.fill(new Path2D(s.d), 'nonzero');
    });
    ctx.restore();
  };

  root.ICOMO_PAINT = { draw, shapes };
})(window);
