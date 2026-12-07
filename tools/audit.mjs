/* Проверка уровня: холсты видны из зала, зал замкнут, проход свободен.
   node tools/audit.mjs
*/
import { spawn } from 'node:child_process';
import { once } from 'node:events';

const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const PORT = 9465;
const BASE = process.env.MH_BASE || 'http://127.0.0.1:8791/index.html';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const proc = spawn(CHROME, ['--headless=new', '--disable-gpu', '--enable-unsafe-swiftshader',
  '--hide-scrollbars', '--window-size=900,700', '--remote-debugging-port=' + PORT,
  '--no-first-run', '--no-default-browser-check',
  '--user-data-dir=/tmp/mh-audit-' + process.pid, 'about:blank'], { stdio: 'ignore' });

let ws = null, id = 0; const pending = new Map();
const send = (m, p) => { const i = ++id; ws.send(JSON.stringify({ id: i, method: m, params: p || {} })); return new Promise((res, rej) => pending.set(i, { res, rej })); };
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
await send('Page.navigate', { url: BASE + '?still=1' });
for (let i = 0; i < 80; i++) {
  const r = await send('Runtime.evaluate', { expression: '!!window.__ready', returnByValue: true });
  if (r.result && r.result.value) break;
  await sleep(150);
}
await sleep(1200);

const expr = `(() => {
  const out = { paintings: [], closed: [], walk: [], props: [] };
  const V = THREE.Vector3;
  const ray = new THREE.Raycaster();
  const scene = window.__scene;
  const lvl = window.__level || null;

  // 1. каждый холст: луч из зала (3 м перед ним) в его центр
  const cand = [];
  scene.traverse((o) => { if (o.isMesh) cand.push(o); });
  const hs = [];
  scene.traverse((o) => { if (o.isMesh && o.userData && o.userData.title) hs.push(o); });
  hs.forEach((m) => {
    const g = m.geometry;
    g.computeBoundingBox();
    const c = g.boundingBox.getCenter(new V());
    const n = new V(0, 0, 1);
    // нормаль берём у первой грани
    const nor = g.attributes.normal;
    n.set(nor.getX(0), nor.getY(0), nor.getZ(0)).normalize();
    const from = c.clone().addScaledVector(n, 3.2);
    const dir = c.clone().sub(from).normalize();
    ray.set(from, dir);
    ray.far = 8;
    const hits = ray.intersectObjects(cand, false);
    const first = hits[0];
    out.paintings.push({
      t: m.userData.title.slice(0, 18),
      first: first ? (first.object === m ? 'SELF' : ((first.object.userData.title || (first.object.material && first.object.material.name) || first.object.type) + '@' + first.object.position.toArray().map(function(v){return v.toFixed(1);}).join(','))) : 'NONE',
      d: first ? +first.distance.toFixed(2) : null
    });
  });

  // 1b. таблички: луч в центр таблички снизу от холста
  out.plaques = [];
  hs.forEach((m) => {
    const g = m.geometry; g.computeBoundingBox();
    const bb = g.boundingBox;
    const c = bb.getCenter(new V());
    const nor = g.attributes.normal;
    const n = new V(nor.getX(0), nor.getY(0), nor.getZ(0)).normalize();
    const hgt = bb.max.y - bb.min.y;
    const py = c.y - hgt / 2 - 0.392 - 0.145;   // табличка под рамой
    const target = new V(c.x + n.x * 0.02, py, c.z + n.z * 0.02);
    const from = target.clone().addScaledVector(n, 1.6);
    ray.set(from, target.clone().sub(from).normalize());
    ray.far = 4;
    const h = ray.intersectObjects(cand, false)[0];
    out.plaques.push({ t: m.userData.title.slice(0, 14),
      hit: h ? ((h.object.material && h.object.material.name) || h.object.type) : 'NONE' });
  });

  // 2. зал замкнут: горизонтальные лучи из контрольных точек по всей длине
  const SEC = [[0, -2], [0, -12], [0, -22], [0, -32], [0, -42],
    [0, -52], [0, -62], [0, -72],
    [4.0, -20], [-4.0, -20], [4.0, -50], [-4.0, -50],
    [4.0, -70], [-4.0, -70],
    /* правое крыло */
    [8.0, -81.4], [16.0, -81.4], [24.0, -81.4], [32.0, -81.4], [40.0, -81.4]];
  SEC.forEach(([px, pz]) => {
    let miss = 0;
    for (let i = 0; i < 72; i++) {
      const a = i / 72 * Math.PI * 2;
      ray.set(new V(px, 1.6, pz), new V(Math.cos(a), 0, Math.sin(a)));
      ray.far = 80;
      const h = ray.intersectObjects(cand, false);
      if (!h.length) miss++;
    }
    out.closed.push({ x: px, z: pz, miss: miss });
  });

  // 3. проход свободен: зал по центру и крыло вдоль оси
  const props = (window.__levelProps || []);
  for (let z = 1.2; z > -75; z -= 0.25) {
    for (const x of [-1.1, -0.55, 0, 0.55, 1.1]) {
      if (window.__walkable && !window.__walkable(x, z)) out.walk.push([+x.toFixed(2), +z.toFixed(1)]);
    }
  }
  for (let x = 4.4; x < 44.5; x += 0.25) {
    for (const z of [-82.9, -82.3, -81.4, -80.2, -79.8]) {
      if (window.__walkable && !window.__walkable(x, z)) out.walk.push([+x.toFixed(2), +z.toFixed(1)]);
    }
  }
  // и сам проём между залом и крылом
  for (let x = 3.0; x < 5.1; x += 0.2) {
    for (let z = -75.2; z > -76.7; z -= 0.2) {
      if (window.__walkable && !window.__walkable(x, z)) out.walk.push([+x.toFixed(2), +z.toFixed(1)]);
    }
  }
  out.props = props.length;

  // 4. связность: BFS по сетке 0.25 м от входа
  const ST = 0.25, X0 = -5.4, X1 = 45.0, Z0 = -86.8, Z1 = 2;
  const NX = Math.round((X1 - X0) / ST), NZ = Math.round((Z1 - Z0) / ST);
  const seen = new Uint8Array(NX * NZ);
  const idx = (ix, iz) => iz * NX + ix;
  function ok(ix, iz) {
    if (ix < 0 || iz < 0 || ix >= NX || iz >= NZ) return false;
    return window.__walkable(X0 + ix * ST, Z0 + iz * ST);
  }
  const sx = Math.round((0 - X0) / ST), sz = Math.round((-1.2 - Z0) / ST);
  const q = [[sx, sz]]; seen[idx(sx, sz)] = 1;
  let reach = 0;
  while (q.length) {
    const [ix, iz] = q.pop(); reach++;
    for (const [dx, dz] of [[1,0],[-1,0],[0,1],[0,-1]]) {
      const nx = ix + dx, nz = iz + dz;
      if (nx < 0 || nz < 0 || nx >= NX || nz >= NZ) continue;
      if (seen[idx(nx, nz)]) continue;
      seen[idx(nx, nz)] = 1;
      if (ok(nx, nz)) q.push([nx, nz]);
    }
  }
  const reachable = (x, z) => {
    const ix = Math.round((x - X0) / ST), iz = Math.round((z - Z0) / ST);
    if (ix < 0 || iz < 0 || ix >= NX || iz >= NZ) return false;
    return !!seen[idx(ix, iz)] && ok(ix, iz);
  };
  out.reach = {
    cells: reach,
    altar: reachable(0, -74.5),
    deepHall: reachable(0, -70),
    rightWall: reachable(4.2, -17.5),
    leftWall: reachable(-4.2, -31.5),
    nearRightPaint: reachable(2.6, -24.5),
    nearLeftPaint: reachable(-2.6, -38.5),
    farRightPaint: reachable(2.6, -66.5),
    farLeftPaint: reachable(-2.6, -72.8),
    door: reachable(4.0, -76.0),
    wingNear: reachable(6.0, -81.4),
    wingMid: reachable(24.0, -81.4),
    wingFar: reachable(42.0, -81.4),
    wingNearPaint: reachable(10.1, -79.0),
    wingFarPaint: reachable(38.1, -83.6)
  };
  return out;
})()`;
const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true });
const v = r.result.value;
if (r.exceptionDetails) console.log('EVAL EXC', JSON.stringify(r.exceptionDetails).slice(0, 500));
console.log(JSON.stringify(v, null, 1));
ws.close(); proc.kill(); process.exit(0);
