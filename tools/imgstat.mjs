/* Цветовая карта кадра: средний цвет по сетке + профили яркости.
   node tools/imgstat.mjs "?still=1&d=4" [cols] [rows]
*/
import { spawn } from 'node:child_process';
import { once } from 'node:events';

const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const PORT = 9463;
const BASE = process.env.MH_BASE || 'http://127.0.0.1:8791/index.html';
const q = process.argv[2] || '?still=1';
const COLS = parseInt(process.argv[3] || '16', 10);
const ROWS = parseInt(process.argv[4] || '12', 10);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const proc = spawn(CHROME, ['--headless=new', '--disable-gpu', '--enable-unsafe-swiftshader',
  '--hide-scrollbars', '--window-size=1200,900', '--remote-debugging-port=' + PORT,
  '--no-first-run', '--no-default-browser-check',
  '--user-data-dir=/tmp/mh-stat-' + process.pid, 'about:blank'], { stdio: 'ignore' });

let ws = null, id = 0; const pending = new Map();
function send(method, params) {
  const mid = ++id;
  ws.send(JSON.stringify({ id: mid, method, params: params || {} }));
  return new Promise((res, rej) => pending.set(mid, { res, rej }));
}
for (let i = 0; i < 60; i++) {
  try {
    const l = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
    const p = l.find((t) => t.type === 'page' && t.webSocketDebuggerUrl);
    if (p) { ws = new WebSocket(p.webSocketDebuggerUrl); await once(ws, 'open'); break; }
  } catch (e) { /* wait */ }
  await sleep(250);
}
ws.addEventListener('message', (ev) => {
  const m = JSON.parse(ev.data);
  if (m.method === 'Runtime.exceptionThrown') {
    const d = m.params.exceptionDetails;
    console.log('EXC', d.text, d.exception && d.exception.description);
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
await sleep(2400);

const expr = `(() => {
  const COLS = ${COLS}, ROWS = ${ROWS};
  const c = document.getElementById('gl');
  if (!c) return { fatal: 'no canvas', title: document.title, errs: window.__errs || [] };
  const g = document.createElement('canvas');
  const W = c.width, H = c.height;
  g.width = W; g.height = H;
  const x = g.getContext('2d');
  x.drawImage(c, 0, 0);
  const d = x.getImageData(0, 0, W, H).data;
  function cell(cx, cy, cw, ch) {
    let r = 0, gg = 0, bb = 0, n = 0, mn = 999, mx = -1;
    for (let yy = cy; yy < cy + ch; yy++) for (let xx = cx; xx < cx + cw; xx++) {
      const i = (yy * W + xx) * 4;
      r += d[i]; gg += d[i + 1]; bb += d[i + 2]; n++;
      const l = (d[i] + d[i + 1] + d[i + 2]) / 3;
      if (l < mn) mn = l; if (l > mx) mx = l;
    }
    return [Math.round(r / n), Math.round(gg / n), Math.round(bb / n), mx - mn];
  }
  const hex = (v) => v.toString(16).padStart(2, '0');
  const rows = [];
  const grid = [];
  for (let ry = 0; ry < ROWS; ry++) {
    const line = [];
    const cells = [];
    for (let rx = 0; rx < COLS; rx++) {
      const x0 = Math.floor(rx * W / COLS), x1 = Math.floor((rx + 1) * W / COLS);
      const y0 = Math.floor(ry * H / ROWS), y1 = Math.floor((ry + 1) * H / ROWS);
      const v = cell(x0, y0, x1 - x0, y1 - y0);
      cells.push(v);
      line.push(hex(v[0]) + hex(v[1]) + hex(v[2]));
    }
    rows.push(line.join(' '));
    grid.push(cells);
  }
  // профили
  const rowL = grid.map((r) => +(r.reduce((s, v) => s + (v[0] * .3 + v[1] * .59 + v[2] * .11), 0) / COLS).toFixed(0));
  const colL = [];
  for (let rx = 0; rx < COLS; rx++) {
    let s = 0; for (let ry = 0; ry < ROWS; ry++) { const v = grid[ry][rx]; s += v[0] * .3 + v[1] * .59 + v[2] * .11; }
    colL.push(+(s / ROWS).toFixed(0));
  }
  // гистограмма
  const hist = new Array(10).fill(0);
  for (let p = 0; p < W * H; p++) {
    const i = p * 4;
    const l = (d[i] * .3 + d[i + 1] * .59 + d[i + 2] * .11);
    hist[Math.min(9, Math.floor(l / 25.6))]++;
  }
  return { rows: rows, rowL: rowL, colL: colL, hist: hist.map((h) => +(h / (W * H) * 100).toFixed(1)),
    size: [W, H], dbg: window.__dbg ? window.__dbg() : null, errs: window.__errs || [] };
})()`;
const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true });
const v = r.result.value;
if (r.exceptionDetails) console.log('EVAL EXC', JSON.stringify(r.exceptionDetails).slice(0, 400));
if (!v || v.fatal) { console.log('FATAL', JSON.stringify(v)); ws.close(); proc.kill(); process.exit(1); }
console.log('ROWS', v.rows.length, 'COLS', v.rows[0].split(' ').length, 'SIZE', v.size);
console.log('DBG', JSON.stringify(v.dbg));
console.log('ERRS', JSON.stringify(v.errs).slice(0, 400));
console.log('--- цвета (сверху вниз) ---');
v.rows.forEach((l, i) => console.log(String(i).padStart(2, ' ') + ' | ' + l));
console.log('--- яркость по строкам ---', JSON.stringify(v.rowL));
console.log('--- яркость по столбцам ---', JSON.stringify(v.colL));
console.log('--- гистограмма, % ---', JSON.stringify(v.hist));
ws.close();
proc.kill();
process.exit(0);
