((root) => {
  const table = Uint32Array.from({ length: 256 }, (_, n) => {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
  });
  const sumOf = (data) => {
    let c = 0xffffffff;
    for (let i = 0; i < data.length; i += 1) c = table[(c ^ data[i]) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  const bytes = (list) => {
    const view = new DataView(new ArrayBuffer(list.reduce((n, [size]) => n + size, 0)));
    let at = 0;
    list.forEach(([size, value]) => {
      if (size === 2) view.setUint16(at, value, true); else view.setUint32(at, value, true);
      at += size;
    });
    return new Uint8Array(view.buffer);
  };

  root.ICOMO_ZIP = (files, now = new Date()) => {
    const time = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1);
    const day = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
    const body = [];
    const list = [];
    let at = 0;
    files.forEach(({ name, data }) => {
      const label = new TextEncoder().encode(name);
      const same = [[2, 20], [2, 0x0800], [2, 0], [2, time], [2, day], [4, sumOf(data)], [4, data.length], [4, data.length], [2, label.length], [2, 0]];
      const head = bytes([[4, 0x04034b50], ...same]);
      body.push(head, label, data);
      list.push(bytes([[4, 0x02014b50], [2, 20], ...same, [2, 0], [2, 0], [2, 0], [4, 0], [4, at]]), label);
      at += head.length + label.length + data.length;
    });
    const size = list.reduce((n, v) => n + v.length, 0);
    const end = bytes([[4, 0x06054b50], [2, 0], [2, 0], [2, files.length], [2, files.length], [4, size], [4, at], [2, 0]]);
    return new Blob([...body, ...list, end], { type: 'application/zip' });
  };
})(window);
