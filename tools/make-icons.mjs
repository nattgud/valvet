// Ritar PNG-ikonerna (samma motiv som icon.svg) utan externa beroenden.
import fs from 'fs';
import zlib from 'zlib';

const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
function crc32(buf) {
  let c, crc = 0xffffffff;
  for (let n = 0; n < buf.length; n++) {
    c = (crc ^ buf[n]) & 0xff;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    crc = (crc >>> 8) ^ c;
  }
  return (crc ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function png(size) {
  const s = size / 512;
  const px = new Float32Array(size * size * 4);
  // Varje form är en avståndsfunktion (negativ = innanför) med färg och täckning
  const shapes = [
    { d: (x, y) => { const r = 112, qx = Math.abs(x - 256) - (256 - r), qy = Math.abs(y - 256) - (256 - r); return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r; }, c: hex('#0a0c18'), a: 1 },
    { d: (x, y) => Math.hypot(x - 256, y - 256) - 192, c: hex('#ffb547'), a: 1 },
    { d: (x, y) => Math.hypot(x - 256, y - 256) - 164, c: hex('#151a36'), a: 1 },
    { d: (x, y) => Math.abs(Math.hypot(x - 256, y - 256) - 118) - 5, c: hex('#ffb547'), a: 0.35 },
    { d: (x, y) => Math.hypot(x - 204, y - 262) - 46, c: hex('#ffb547'), a: 1 },
    { d: (x, y) => Math.hypot(x - 308, y - 262) - 46, c: hex('#3fd6c6'), a: 1 },
    { d: (x, y) => { const qx = Math.abs(x - 256) - 20, qy = Math.abs(y - 92) - 22; return Math.max(qx, qy); }, c: hex('#ffd36b'), a: 1 },
  ];
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    const x = (i + 0.5) / s, y = (j + 0.5) / s, o = (j * size + i) * 4;
    for (const sh of shapes) {
      const cov = Math.max(0, Math.min(1, 0.5 - sh.d(x, y) * s)) * sh.a;
      if (!cov) continue;
      for (let k = 0; k < 3; k++) px[o + k] = px[o + k] * (1 - cov) + sh.c[k] * cov;
      px[o + 3] = px[o + 3] + (1 - px[o + 3]) * cov;
    }
  }
  const raw = Buffer.alloc(size * (size * 4 + 1));
  for (let j = 0; j < size; j++) {
    raw[j * (size * 4 + 1)] = 0;
    for (let i = 0; i < size * 4; i++) {
      const v = px[j * size * 4 + i];
      raw[j * (size * 4 + 1) + 1 + i] = i % 4 === 3 ? Math.round(v * 255) : Math.round(v);
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}
for (const n of [192, 512]) {
  fs.writeFileSync(new URL(`../public/icons/icon-${n}.png`, import.meta.url), png(n));
  console.log(`icon-${n}.png klar`);
}
