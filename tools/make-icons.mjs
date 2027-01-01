// icons/icon.svg をPNGに書き出す（ChromeかEdgeが必要）
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
const exe = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find(f => existsSync(f));
const chrome = spawn(exe, ['--headless=new', '--remote-debugging-port=9378', `--user-data-dir=${mkdtempSync(path.join(tmpdir(), 'icon-'))}`, '--no-first-run', 'about:blank'], { stdio: 'ignore' });
setTimeout(() => { console.error('時間切れ'); chrome.kill(); process.exit(1); }, 30000).unref();
let tab;
while (!tab) {
  await new Promise(r => setTimeout(r, 200));
  tab = await fetch('http://127.0.0.1:9378/json').then(r => r.json()).then(l => l.find(t => t.type === 'page')).catch(() => {});
}
const ws = new WebSocket(tab.webSocketDebuggerUrl), wait = {}; let n = 0;
await new Promise(r => { ws.onopen = r; });
ws.onmessage = e => { const m = JSON.parse(e.data); wait[m.id]?.(m.result); };
const send = (method, params = {}) => new Promise(r => { wait[++n] = r; ws.send(JSON.stringify({ id: n, method, params })); });
const svg = readFileSync(new URL('../icons/icon.svg', import.meta.url), 'utf8');
const { frameTree } = await send('Page.getFrameTree');
await send('Page.setDocumentContent', { frameId: frameTree.frame.id, html: `<style>body{margin:0}svg{display:block;width:100vw;height:100vh}</style>${svg}` });
for (const size of [180, 192, 512]) {
  await send('Emulation.setDeviceMetricsOverride', { width: size, height: size, deviceScaleFactor: 1, mobile: false });
  const { data } = await send('Page.captureScreenshot', { format: 'png' });
  writeFileSync(new URL(`../icons/icon-${size}.png`, import.meta.url), Buffer.from(data, 'base64'));
}
await send('Browser.close');
process.exit();
