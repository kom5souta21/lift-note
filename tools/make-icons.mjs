// アイコン（正面から見たプレート）をPNGで書き出す
import { deflateSync, crc32 } from 'node:zlib';
import { writeFileSync } from 'node:fs';
const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
// 半径（画像の幅に対する割合）と色。外側から塗り重ねる
const rings = [[.40, '#f6c624'], [.335, '#c79a0c'], [.315, '#f6c624'], [.185, '#111214'], [.165, '#c9ccd0'], [.075, '#111214']];
const chunk = (t, d) => {
  const b = Buffer.concat([Buffer.from(t), d]), l = Buffer.alloc(4), c = Buffer.alloc(4);
  l.writeUInt32BE(d.length); c.writeUInt32BE(crc32(b)); return Buffer.concat([l, b, c]);
};
for (const n of [180, 192, 512]) {
  const raw = Buffer.alloc((n * 3 + 1) * n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    let c = hex('#111214');
    const d = Math.hypot(x + .5 - n / 2, y + .5 - n / 2);
    for (const [r, h] of rings) {
      const a = Math.max(0, Math.min(1, r * n - d + .5)), k = hex(h);
      c = c.map((v, i) => v + (k[i] - v) * a);
    }
    c.forEach((v, i) => { raw[y * (n * 3 + 1) + 1 + x * 3 + i] = Math.round(v); });
  }
  const h = Buffer.alloc(13); h.writeUInt32BE(n, 0); h.writeUInt32BE(n, 4); h[8] = 8; h[9] = 2;
  writeFileSync(new URL(`../icons/icon-${n}.png`, import.meta.url), Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', h), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]));
}
