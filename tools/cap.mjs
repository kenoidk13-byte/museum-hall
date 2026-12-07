/* Скриншот + отладочные числа кадра.
   node tools/cap.mjs enter "?still=1" 1920 1200
   FPS=1 NOIMG=1 node tools/cap.mjs fps "?still=1"        — только замер fps
*/
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import fs from 'node:fs';

const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const PORT = 9483 + (process.pid % 200);
const BASE = process.env.MH_BASE || 'http://127.0.0.1:8791/index.html';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const name = process.argv[2] || 'shot';
const query = process.argv[3] || '?still=1';
const W = +(process.argv[4] || 1920);
const H = +(process.argv[5] || 1200);
const NOIMG = !!process.env.NOIMG;
const FPS = !!process.env.FPS;

const proc = spawn(CHROME, ['--headless=new', '--disable-gpu', '--enable-unsafe-swiftshader',
  '--hide-scrollbars', '--window-size=' + W + ',' + H, '--remote-debugging-port=' + PORT,
  '--no-first-run', '--no-default-browser-check',
  '--user-data-dir=/tmp/mh-cap-' + process.pid, 'about:blank'], { stdio: 'ignore' });

let ws = null, id = 0;
const pending = new Map();
const send = (m, p) => { const i = ++id; ws.send(JSON.stringify({ id: i, method: m, params: p || {} })); return new Promise((res, rej) => pending.set(i, { res, rej })); };

for (let i = 0; i < 100; i++) {
  try {
    const l = await (await fetch('http://127.0.0.1:' + PORT + '/json/list')).json();
    const p = l.find((t) => t.type === 'page' && t.webSocketDebuggerUrl);
    if (p) { ws = new WebSocket(p.webSocketDebuggerUrl); await once(ws, 'open'); break; }
  } catch (e) { /* ждём */ }
  await sleep(200);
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
await send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: false });
await send('Page.navigate', { url: BASE + query });

let ok = false;
for (let i = 0; i < 400; i++) {
  const r = await send('Runtime.evaluate', { expression: '!!window.__ready', returnByValue: true });
  if (r.result && r.result.value) { ok = true; break; }
  await sleep(150);
}
if (!ok) { console.log('not ready'); proc.kill(); process.exit(1); }
await sleep(NOIMG ? 400 : 1600);

if (FPS) {
  const r = await send('Runtime.evaluate', {
    awaitPromise: true, returnByValue: true,
    expression: 'new Promise(function(res){var n=0,t0=performance.now();' +
      'function f(){n++;if(performance.now()-t0<2000)requestAnimationFrame(f);else res(+(n/((performance.now()-t0)/1000)).toFixed(1));}' +
      'requestAnimationFrame(f);})'
  });
  console.log('fps:', r.result.value);
}

const d = await send('Runtime.evaluate', {
  expression: 'JSON.stringify({dbg: window.__dbg ? window.__dbg() : null, errs: window.__errs || []})',
  returnByValue: true
});
const v = JSON.parse(d.result.value);
if (v.dbg) console.log('res:', v.dbg.res, 'calls=' + v.dbg.calls, 'tris=' + v.dbg.tris, 'errs=' + JSON.stringify(v.errs));

if (!NOIMG) {
  const shot = await send('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync('shots/' + name + '.png', Buffer.from(shot.data, 'base64'));
  console.log('shots/' + name + '.png');
}
ws.close(); proc.kill(); process.exit(0);
