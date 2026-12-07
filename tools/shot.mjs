/* Скриншоты музея: node tools/shot.mjs enter "?still=1" */
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import fs from 'node:fs';

const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const PORT = 9481;
const BASE = process.env.MH_BASE || 'http://127.0.0.1:8791/index.html';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const name = process.argv[2] || 'shot';
const query = process.argv[3] || '?still=1';

const proc = spawn(CHROME, ['--headless=new', '--disable-gpu', '--enable-unsafe-swiftshader',
  '--hide-scrollbars', '--window-size=1084,813', '--remote-debugging-port=' + PORT,
  '--no-first-run', '--no-default-browser-check',
  '--user-data-dir=/tmp/mh-shot-' + process.pid, 'about:blank'], { stdio: 'ignore' });

let ws = null, id = 0; const pending = new Map();
const send = (m, p) => { const i = ++id; ws.send(JSON.stringify({ id: i, method: m, params: p || {} })); return new Promise((res, rej) => pending.set(i, { res, rej })); };
for (let i = 0; i < 80; i++) {
  try {
    const l = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
    const p = l.find((t) => t.type === 'page' && t.webSocketDebuggerUrl);
    if (p) { ws = new WebSocket(p.webSocketDebuggerUrl); await once(ws, 'open'); break; }
  } catch (e) { /* wait */ }
  await sleep(250);
}
ws.addEventListener('message', (ev) => {
  const m = JSON.parse(ev.data);
  if (m.id && pending.has(m.id)) {
    const p = pending.get(m.id); pending.delete(m.id);
    if (m.error) p.rej(new Error(JSON.stringify(m.error))); else p.res(m.result);
  }
});
await send('Runtime.enable');
await send('Page.enable');
await send('Page.navigate', { url: BASE + query });
for (let i = 0; i < 80; i++) {
  const r = await send('Runtime.evaluate', { expression: '!!window.__ready', returnByValue: true });
  if (r.result && r.result.value) break;
  await sleep(150);
}
await sleep(1600);
const shot = await send('Page.captureScreenshot', { format: 'png' });
fs.writeFileSync('shots/' + name + '.png', Buffer.from(shot.data, 'base64'));
console.log('shots/' + name + '.png');
ws.close(); proc.kill(); process.exit(0);
