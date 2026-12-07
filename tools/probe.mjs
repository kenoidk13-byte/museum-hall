/* Проба кадра: ошибки, статистика, ASCII-картинка и __dbg.
   node tools/probe.mjs "query" [asciiW] */
import { spawn } from 'node:child_process';
import { once } from 'node:events';

const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const PORT = 9461;
const BASE = process.env.MH_BASE || 'http://127.0.0.1:8765/index.html';
const q = process.argv[2] || '?still=1';
const AW = parseInt(process.argv[3] || '90', 10);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const proc = spawn(CHROME, ['--headless=new', '--disable-gpu', '--enable-unsafe-swiftshader',
  '--hide-scrollbars', '--window-size=1200,900', '--remote-debugging-port=' + PORT,
  '--no-first-run', '--no-default-browser-check',
  '--user-data-dir=/tmp/mh-probe-' + process.pid, 'about:blank'], { stdio: 'ignore' });

let ws; let id = 0; const pending = new Map();
function send(method, params) {
  const mid = ++id;
  ws.send(JSON.stringify({ id: mid, method, params: params || {} }));
  return new Promise((res, rej) => pending.set(mid, { res, rej }));
}
async function connect() {
  for (let i = 0; i < 60; i++) {
    try {
      const l = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
      const p = l.find((t) => t.type === 'page' && t.webSocketDebuggerUrl);
      if (p) { ws = new WebSocket(p.webSocketDebuggerUrl); await once(ws, 'open'); return; }
    } catch (e) { /* ещё не поднялся */ }
    await sleep(250);
  }
  throw new Error('no chrome');
}
ws = null;
await connect();
ws.addEventListener('message', (ev) => {
  const m = JSON.parse(ev.data);
  if (m.method === 'Runtime.exceptionThrown') {
    const d = m.params.exceptionDetails;
    console.log('EXC', d.text, d.exception && d.exception.description);
  }
  if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') {
    console.log('CONSOLE.ERROR', m.params.args.map((a) => a.description || a.value).join(' '));
  }
  if (m.id && pending.has(m.id)) {
    const p = pending.get(m.id); pending.delete(m.id);
    if (m.error) p.rej(new Error(JSON.stringify(m.error))); else p.res(m.result);
  }
});
await send('Runtime.enable');
await send('Page.enable');
await send('Page.navigate', { url: BASE + q });
for (let i = 0; i < 80; i++) {
  const r = await send('Runtime.evaluate', { expression: '!!window.__ready', returnByValue: true });
  if (r.result && r.result.value) break;
  await sleep(150);
}
await sleep(2200);

const expr = `(() => {
  const AW = ${AW}, AH = Math.round(AW * 0.75);
  const c = document.getElementById('gl');
  if (!c) return { fatal: 'no canvas', href: location.href, title: document.title, errs: window.__errs || [] };
  const t = document.createElement('canvas'); t.width = AW; t.height = AH;
  const g = t.getContext('2d');
  g.drawImage(c, 0, 0, AW, AH);
  const d = g.getImageData(0, 0, AW, AH).data;
  const chars = ' .:-=+*#%@';
  const lum = new Float32Array(AW * AH);
  let lr = 0, lg = 0, lb = 0, sat = 0, lmin = 3, lmax = 0;
  for (let p = 0; p < AW * AH; p++) {
    const i = p * 4;
    const r = d[i], gg = d[i + 1], b = d[i + 2];
    lr += r; lg += gg; lb += b;
    const mx = Math.max(r, gg, b), mn = Math.min(r, gg, b);
    sat += mx > 0 ? (mx - mn) / mx : 0;
    const l = (r * 0.3 + gg * 0.59 + b * 0.11) / 255;
    lum[p] = l;
    if (l < lmin) lmin = l;
    if (l > lmax) lmax = l;
  }
  const n = AW * AH;
  // локальный контраст: средняя разница соседей
  let lc = 0;
  for (let y = 0; y < AH; y++) for (let x = 0; x < AW - 1; x++) {
    lc += Math.abs(lum[y * AW + x] - lum[y * AW + x + 1]);
  }
  lc /= (AH * (AW - 1));
  // растянутая по контрасту ASCII-карта
  let out = '';
  const span = Math.max(0.06, lmax - lmin);
  for (let y = 0; y < AH; y++) {
    let line = '';
    for (let x = 0; x < AW; x++) {
      const l = (lum[y * AW + x] - lmin) / span;
      line += chars[Math.min(9, Math.max(0, Math.round(l * 9)))];
    }
    out += line + '\\n';
  }
  // статистика геометрии
  let meshes = 0, tris = 0, texCount = 0;
  if (window.__scene) window.__scene.traverse((o) => {
    if (o.isMesh || o.isPoints) { meshes++; const gg = o.geometry; if (gg) tris += (gg.index ? gg.index.count : gg.attributes.position.count) / 3; }
  });
  Object.keys(window.TEX || {}).forEach((k) => { if (TEX[k] && TEX[k].isTexture) texCount++; });
  return { ascii: out, avg: [Math.round(lr / n), Math.round(lg / n), Math.round(lb / n)],
    sat: +(sat / n).toFixed(3), lmin: +lmin.toFixed(3), lmax: +lmax.toFixed(3),
    localContrast: +lc.toFixed(4), meshes: meshes, tris: Math.round(tris), texCount: texCount,
    errs: window.__errs || [], dbg: window.__dbg ? window.__dbg() : null };
})()`;
const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
const v = r.result.value;
if (r.exceptionDetails) console.log('EVAL EXC', JSON.stringify(r.exceptionDetails).slice(0, 600));
if (v && v.fatal) console.log('FATAL', JSON.stringify(v));
if (!v || !v.avg) { console.log('NO RESULT'); ws.close(); proc.kill(); process.exit(1); }
console.log('AVG RGB', v.avg, 'SAT', v.sat, 'L', v.lmin, '-', v.lmax, 'LC', v.localContrast);
console.log('GEO', 'meshes', v.meshes, 'tris', v.tris, 'tex', v.texCount);
console.log('DBG', JSON.stringify(v.dbg));
console.log('ERRS', JSON.stringify(v.errs).slice(0, 1200));
console.log(v.ascii);
ws.close();
proc.kill();
process.exit(0);
