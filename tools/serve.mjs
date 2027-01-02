// 動作確認用の簡単なサーバー（node tools/serve.mjs）
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
http.createServer(async (q, s) => {
  if (q.url === '/index.html') { s.writeHead(308, { location: '/' }).end(); return; } // 公開先（Cloudflare Pages）と同じ転送
  const p = path.join(root, decodeURIComponent(new URL(q.url, 'http://x').pathname).replace(/\/$/, '/index.html'));
  if (!p.startsWith(root + path.sep)) { s.writeHead(403).end(); return; }
  try {
    const b = await readFile(p);
    s.writeHead(200, { 'content-type': (types[path.extname(p)] || 'application/octet-stream') + '; charset=utf-8', 'cache-control': 'no-store' }).end(b);
  } catch { s.writeHead(404).end('not found'); }
}).listen(4178, '127.0.0.1', () => console.log('http://localhost:4178'));
