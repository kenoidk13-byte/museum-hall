/* ------------------------------------------------------------------
   level.js — музей: один длинный зал, живопись, скульптура.
   Единица = 1 метр. Свет запекается в вершины, как в оригинале.
   ------------------------------------------------------------------ */
(function () {
  'use strict';
  const V = THREE.Vector3;

  /* главный зал: 78 м от входа до алтарной стены */
  const HALL = { x0: -5.4, x1: 5.4, z0: -76.0, z1: 2.0, h: 7.2 };

  /* правое крыло: второй такой же коридор, поворот направо в конце зала.
     Ширина и высота те же, что у главного зала; вход — проём в торцевой
     стене справа от «Рождения Венеры». */
  const WING = { x0: 2.6, x1: 45.0, z0: -86.8, z1: -76.0, h: 7.2 };
  const DOOR_X0 = 2.6, DOOR_H = 5.25;          // проём в торцевой стене главного зала

  /* оси пилястр: между ними — прясла с картинами */
  const PZ = [0, -7, -14, -21, -28, -35, -42, -49, -56, -63, -70, -75.6];
  /* оси пилястр крыла вдоль его длины */
  const WX = [6.6, 13.6, 20.6, 27.6, 34.6, 41.6];
  const WBAY = [10.1, 17.1, 24.1, 31.1, 38.1];   // центры прясл крыла

  const AMB = [0.300, 0.270, 0.229];          // спокойная тёплая полутьма: зал читается, акцент — на картинах

  const LIGHTS = [];
  function addLight(x, y, z, r, g, b, i, rad, pool, poolR) {
    LIGHTS.push({ p: new V(x, y, z), c: [r, g, b], i: i, r: rad, pool: pool || 0, poolR: poolR || 3.0 });
  }

  /* мягкий нижний свет по центру зала: пол под ногами не проваливается */
  for (let z = 1.0; z > -76.0; z -= 2.6) {
    addLight(0, 2.30, z, 1.0, 0.90, 0.74, 0.12, 10.0, 0, 0);
    addLight(0, 2.30, z, 1.0, 0.92, 0.80, 0, 9.4, 0.03, 9.4);
  }

  /* мягкая общая подсветка: зал читается, но заметно тише картинных ламп */
  const WASH_Z = [1.0, -5.0, -11.0, -17.0, -23.0, -29.0, -35.0, -41.0, -47.0,
    -53.0, -59.0, -65.0, -71.0, -75.0];
  for (let i = 0; i < WASH_Z.length; i++) {
    const z = WASH_Z[i];
    addLight(-4.30, 4.95, z, 1.0, 0.89, 0.70, 0.30, 8.8, 0, 0);
    addLight(4.30, 4.95, z, 1.0, 0.89, 0.70, 0.30, 8.8, 0, 0);
    addLight(-4.90, 1.05, z, 1.0, 0.90, 0.72, 0.10, 6.0, 0, 0);
    addLight(4.90, 1.05, z, 1.0, 0.90, 0.72, 0.10, 6.0, 0, 0);
  }

  /* правое крыло: тот же свет, только повёрнутый на 90° вдоль оси X */
  const WASH_X = [4.2, 10.4, 17.4, 24.4, 31.4, 38.4, 43.8];
  for (let i = 0; i < WASH_X.length; i++) {
    const x = WASH_X[i];
    addLight(x, 4.95, WING.z1 - 1.10, 1.0, 0.89, 0.70, 0.30, 8.8, 0, 0);
    addLight(x, 4.95, WING.z0 + 1.10, 1.0, 0.89, 0.70, 0.30, 8.8, 0, 0);
    addLight(x, 1.05, WING.z1 - 0.50, 1.0, 0.90, 0.72, 0.10, 6.0, 0, 0);
    addLight(x, 1.05, WING.z0 + 0.50, 1.0, 0.90, 0.72, 0.10, 6.0, 0, 0);
  }
  for (let x = 5.0; x < WING.x1; x += 2.6) {
    addLight(x, 2.30, -81.4, 1.0, 0.90, 0.74, 0.12, 10.0, 0, 0);
    addLight(x, 2.30, -81.4, 1.0, 0.92, 0.80, 0, 9.4, 0.03, 9.4);
  }
  for (let i = 0; i < WBAY.length; i++) {
    addLight(WBAY[i], WING.h - 0.55, -81.4, 0.98, 0.93, 0.86, 0.25, 9.5, 0.32, 4.0);
  }
  addLight(43.9, 4.8, -81.4, 1.0, 0.84, 0.60, 0.52, 8.0, 0.20, 2.4);   // торец крыла
  addLight(3.9, 4.4, -75.0, 1.0, 0.90, 0.74, 0.34, 7.0, 0.16, 2.4);    // проём из главного зала
  addLight(4.4, 4.3, -77.6, 1.0, 0.90, 0.74, 0.30, 7.0, 0.16, 2.4);    // вход в крыло

  let group = null;
  let M = null;
  const PROPS = [];                            // [x, z, w, d] — препятствия
  const paintings = [];                        // холсты для подсказки-этикетки
  const sconceGlows = [];
  const _dummy = new THREE.Vector3();

  /* ---------------- материалы ---------------- */
  function mat(tex, extra) {
    return new THREE.MeshBasicMaterial(Object.assign({ map: tex, vertexColors: true, fog: true }, extra || {}));
  }
  function matLit(tex, extra) {
    return new THREE.MeshBasicMaterial(Object.assign({ map: tex, fog: true }, extra || {}));
  }
  function makeMaterials() {
    M = {
      floor: mat(TEX.floor),
      wall: mat(TEX.wall),
      dado: mat(TEX.dado),
      ceil: mat(TEX.ceil),
      gold: mat(TEX.gold),
      frieze: mat(TEX.frieze),
      column: mat(TEX.column),
      stone: mat(TEX.stone),
      statue: mat(TEX.statue),
      bronze: mat(TEX.bronze),
      // багет чуть поднят тёплым, как и холст: золото читается на стене
      frame: mat(TEX.frame, { color: new THREE.Color(1.16, 1.09, 0.94) }),
      frameTrim: mat(TEX.frame, { color: new THREE.Color(1.46, 1.36, 1.12) }),
      wood: mat(TEX.wood),
      carpet: mat(TEX.carpet),
      skylight: new THREE.MeshBasicMaterial({ color: 0x1a1713, fog: true }),
      lamp: matLit(TEX.lamp),
      mosaic: mat(TEX.mosaic),
      paint: function (t) { return matLit(t); }
    };
    Object.keys(M).forEach(function (k) { if (M[k] && M[k].isMaterial) M[k].name = k; });
  }

  /* ---------------- запечённый свет ---------------- */
  function shadeAt(px, py, pz, nx, ny, nz, out) {
    let r = AMB[0], g = AMB[1], b = AMB[2];
    for (let k = 0; k < LIGHTS.length; k++) {
      const L = LIGHTS[k];
      const dx = L.p.x - px, dy = L.p.y - py, dz = L.p.z - pz;
      const d2 = dx * dx + dy * dy + dz * dz;
      if (d2 > L.r * L.r) continue;
      const d = Math.sqrt(d2) || 1e-4;
      let t = 1 - d / L.r; t = t * t;
      const nd = (dx * nx + dy * ny + dz * nz) / d;
      const wrap = 0.18 + 0.82 * Math.max(0, nd);
      const f = t * wrap * L.i;
      r += L.c[0] * f; g += L.c[1] * f; b += L.c[2] * f;
      /* мягкий подсвет нижнего пояса стен: цоколь не проваливается в чёрное */
      if (ny > -0.7 && ny < 0.7 && Math.abs(nx) > 0.6 && py < DADO + 0.15) {
        const k3 = 0.10 * (1 - Math.max(0, py) / (DADO + 0.15));
        r += k3; g += k3 * 0.9; b += k3 * 0.68;
      }
      if (L.pool > 0 && ny > 0) {
        const hd = Math.sqrt(dx * dx + dz * dz);
        if (hd < L.poolR) {
          const k2 = 1 - hd / L.poolR;
          const f2 = L.pool * k2 * k2 * ny;
          r += L.c[0] * f2; g += L.c[1] * f2; b += L.c[2] * f2;
        }
      }
    }
    out[0] = r > 1 ? 1 : r;
    out[1] = g > 1 ? 1 : g;
    out[2] = b > 1 ? 1 : b;
  }

  const _c = [0, 0, 0];
  function bakeGeometry(geo, matrix) {
    const pos = geo.attributes.position, nor = geo.attributes.normal;
    const col = new Float32Array(pos.count * 3);
    const v = new V(), n = new V();
    const nm = new THREE.Matrix3().getNormalMatrix(matrix);
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(matrix);
      n.fromBufferAttribute(nor, i).applyMatrix3(nm).normalize();
      shadeAt(v.x, v.y, v.z, n.x, n.y, n.z, _c);
      col[i * 3] = _c[0]; col[i * 3 + 1] = _c[1]; col[i * 3 + 2] = _c[2];
    }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  }

  /* ---------------- поверхности ---------------- */
  function quad(p0, p1, p2, p3, material, opts) {
    opts = opts || {};
    const u = new V().subVectors(p1, p0);
    const w = new V().subVectors(p3, p0);
    const n = new V().crossVectors(u, w).normalize();
    const lu = u.length(), lv = w.length();
    const tileU = opts.tileU || opts.tile || 2;
    const tileV = opts.tileV || opts.tile || tileU;
    const su = opts.su || Math.max(1, Math.min(28, Math.round(lu / 1.0)));
    const sv = opts.sv || Math.max(1, Math.min(28, Math.round(lv / 1.0)));
    const pos = [], nor = [], uv = [], col = [], idx = [];
    const c = [0, 0, 0];
    for (let j = 0; j <= sv; j++) {
      for (let i = 0; i <= su; i++) {
        const fu = i / su, fv = j / sv;
        const x = p0.x + u.x * fu + w.x * fv;
        const y = p0.y + u.y * fu + w.y * fv;
        const z = p0.z + u.z * fu + w.z * fv;
        pos.push(x, y, z);
        nor.push(n.x, n.y, n.z);
        uv.push(fu * lu / tileU + (opts.uo || 0), fv * lv / tileV + (opts.vo || 0));
        shadeAt(x, y, z, n.x, n.y, n.z, c);
        col.push(c[0], c[1], c[2]);
      }
    }
    for (let j = 0; j < sv; j++) {
      for (let i = 0; i < su; i++) {
        const a = j * (su + 1) + i, b = a + 1, cc = a + su + 1, d = cc + 1;
        idx.push(a, b, d, a, d, cc);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    geo.setIndex(idx);
    const m = new THREE.Mesh(geo, material);
    m.matrixAutoUpdate = false;
    group.add(m);
    return m;
  }
  function floorQ(x0, x1, z0, z1, y, material, opts) {
    return quad(new V(x0, y, z1), new V(x1, y, z1), new V(x1, y, z0), new V(x0, y, z0), material, opts);
  }
  /* то же для коридора, повёрнутого на 90°: U идёт поперёк (ось Z), V — вдоль
     (ось X), поэтому узор пола, ковра и мозаики читается так же, как в зале */
  function floorAcross(x0, x1, z0, z1, y, material, opts) {
    return quad(new V(x0, y, z0), new V(x0, y, z1), new V(x1, y, z1), new V(x1, y, z0), material, opts);
  }
  function ceilAcross(x0, x1, z0, z1, y, material, opts) {
    return quad(new V(x0, y, z1), new V(x0, y, z0), new V(x1, y, z0), new V(x1, y, z1), material, opts);
  }
  function ceilQ(x0, x1, z0, z1, y, material, opts) {
    return quad(new V(x0, y, z0), new V(x1, y, z0), new V(x1, y, z1), new V(x0, y, z1), material, opts);
  }
  /* мировые UV: узор кладки продолжается с простенка на простенок без сдвига */
  function worldUV(opts, facing, a, b, y0) {
    if (!opts || !opts.worldUV) return opts;
    const o = Object.assign({}, opts);
    const T = opts.tileU || 2.4, TV = opts.tileV || T;
    o.uo = (facing > 0 ? -b : a) / T;
    // фриз рассчитан ровно на высоту ленты — по вертикали фазу не сдвигаем
    o.vo = opts.noV ? 0 : y0 / TV;
    return o;
  }
  function wallZ(z, x0, x1, y0, y1, facing, material, opts) {
    opts = worldUV(opts, facing, x0, x1, y0);
    if (facing > 0) return quad(new V(x0, y0, z), new V(x1, y0, z), new V(x1, y1, z), new V(x0, y1, z), material, opts);
    return quad(new V(x1, y0, z), new V(x0, y0, z), new V(x0, y1, z), new V(x1, y1, z), material, opts);
  }
  function wallX(x, z0, z1, y0, y1, facing, material, opts) {
    opts = worldUV(opts, facing, z0, z1, y0);
    if (facing > 0) return quad(new V(x, y0, z1), new V(x, y0, z0), new V(x, y1, z0), new V(x, y1, z1), material, opts);
    return quad(new V(x, y0, z0), new V(x, y0, z1), new V(x, y1, z1), new V(x, y1, z0), material, opts);
  }

  /* ---------------- объёмы ---------------- */
  function addMesh(geo, material, x, y, z, rot) {
    const m = new THREE.Mesh(geo, material);
    m.position.set(x, y, z);
    if (rot) m.rotation.set(rot[0] || 0, rot[1] || 0, rot[2] || 0);
    m.updateMatrix();
    bakeGeometry(geo, m.matrix);
    m.matrixAutoUpdate = false;
    group.add(m);
    return m;
  }
  function addBox(w, h, d, x, y, z, material, ry) {
    return addMesh(new THREE.BoxGeometry(w, h, d), material, x, y, z, [0, ry || 0, 0]);
  }
  function addCyl(rt, rb, h, seg, x, y, z, material, axis) {
    const rot = axis === 'z' ? [Math.PI / 2, 0, 0] : axis === 'x' ? [0, 0, Math.PI / 2] : null;
    return addMesh(new THREE.CylinderGeometry(rt, rb, h, seg, 1, false), material, x, y, z, rot);
  }
  function addSphere(r, x, y, z, material, sx, sy, sz) {
    const geo = new THREE.SphereGeometry(r, 12, 8);
    const m = new THREE.Mesh(geo, material);
    m.position.set(x, y, z);
    m.scale.set(sx || 1, sy || 1, sz || 1);
    m.updateMatrix();
    bakeGeometry(geo, m.matrix);
    m.matrixAutoUpdate = false;
    group.add(m);
    return m;
  }
  function addTorus(r, tube, x, y, z, material, rot) {
    return addMesh(new THREE.TorusGeometry(r, tube, 6, 12), material, x, y, z, rot || [0, 0, 0]);
  }
  function prop(x, z, w, d) { PROPS.push([x, z, w, d]); }

  /* мягкое аддитивное свечение */
  function addGlow(x, y, z, w, h, ry, color, opacity) {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({
        map: TEX.glow, color: color || 0xffdca6, transparent: true,
        opacity: opacity === undefined ? 0.5 : opacity,
        blending: THREE.AdditiveBlending, depthWrite: false, fog: true
      })
    );
    m.position.set(x, y, z);
    m.rotation.y = ry || 0;
    group.add(m);
    return m;
  }

  /* ---------------- стены с цоколем, карнизом и фризом ---------------- */
  const DADO = 1.80, CORN = 6.06, FRIEZE = 6.44;

  function wallRunX(x, facing, za, zb) {
    const z0 = Math.min(za, zb), z1 = Math.max(za, zb);
    const len = z1 - z0;
    const suW = Math.max(1, Math.round(len / 1.15));
    wallX(x, z0, z1, 0, DADO, facing, M.dado, { tileU: 2.0, tileV: 1.85, su: suW, sv: 1, worldUV: true });
    wallX(x, z0, z1, DADO, CORN, facing, M.wall, { tileU: 2.4, tileV: 2.4, su: suW, sv: 6, worldUV: true });
    wallX(x, z0, z1, CORN, FRIEZE, facing, M.frieze, { tileU: 0.9, tileV: 0.38, su: Math.max(2, Math.round(len / 0.9)), sv: 1, worldUV: true, noV: true });
    wallX(x, z0, z1, FRIEZE, HALL.h, facing, M.wall, { tileU: 2.4, tileV: 2.4, su: suW, sv: 2, worldUV: true });
    // карниз — над фризом, как положено; под ним узкий облом
    addBox(0.22, 0.20, len, x + facing * 0.11, FRIEZE + 0.10, (z0 + z1) / 2, M.gold);
    addBox(0.13, 0.08, len, x + facing * 0.065, CORN - 0.02, (z0 + z1) / 2, M.gold);
    // плинтус по низу стены
    addBox(0.10, 0.30, len, x + facing * 0.05, 0.15, (z0 + z1) / 2, M.stone);
    addBox(0.13, 0.05, len, x + facing * 0.065, 0.32, (z0 + z1) / 2, M.gold);
  }
  function wallFaceX(side, za, zb) {
    wallRunX(side > 0 ? HALL.x1 : HALL.x0, side > 0 ? -1 : 1, za, zb);
  }
  function wallRunZ(z, facing, xa, xb) {
    const x0 = Math.min(xa, xb), x1 = Math.max(xa, xb);
    const len = x1 - x0;
    const suW = Math.max(1, Math.round(len / 1.15));
    wallZ(z, x0, x1, 0, DADO, facing, M.dado, { tileU: 2.0, tileV: 1.85, su: suW, sv: 1, worldUV: true });
    wallZ(z, x0, x1, DADO, CORN, facing, M.wall, { tileU: 2.4, tileV: 2.4, su: suW, sv: 6, worldUV: true });
    wallZ(z, x0, x1, CORN, FRIEZE, facing, M.frieze, { tileU: 0.9, tileV: 0.38, su: Math.max(2, Math.round(len / 0.9)), sv: 1, worldUV: true, noV: true });
    wallZ(z, x0, x1, FRIEZE, HALL.h, facing, M.wall, { tileU: 2.4, tileV: 2.4, su: suW, sv: 2, worldUV: true });
    addBox(len, 0.20, 0.22, (x0 + x1) / 2, FRIEZE + 0.10, z + facing * 0.11, M.gold);
    addBox(len, 0.08, 0.13, (x0 + x1) / 2, CORN - 0.02, z + facing * 0.065, M.gold);
    addBox(len, 0.30, 0.10, (x0 + x1) / 2, 0.15, z + facing * 0.05, M.stone);
    addBox(len, 0.05, 0.13, (x0 + x1) / 2, 0.32, z + facing * 0.065, M.gold);
  }
  function wallFaceZ(z, xa, xb, facing) { wallRunZ(z, facing, xa, xb); }

  /* полоса стены над проёмом: та же кладка, фриз и карниз, что и у стены */
  function lintelZ(z, xa, xb, y0, facing) {
    const len = xb - xa;
    const suW = Math.max(1, Math.round(len / 1.15));
    wallZ(z, xa, xb, y0, CORN, facing, M.wall, { tileU: 2.4, tileV: 2.4, su: suW, sv: 2, worldUV: true });
    wallZ(z, xa, xb, CORN, FRIEZE, facing, M.frieze, { tileU: 0.9, tileV: 0.38, su: Math.max(2, Math.round(len / 0.9)), sv: 1, worldUV: true, noV: true });
    wallZ(z, xa, xb, FRIEZE, HALL.h, facing, M.wall, { tileU: 2.4, tileV: 2.4, su: suW, sv: 2, worldUV: true });
    addBox(len, 0.20, 0.22, (xa + xb) / 2, FRIEZE + 0.10, z + facing * 0.11, M.gold);
    addBox(len, 0.08, 0.13, (xa + xb) / 2, CORN - 0.02, z + facing * 0.065, M.gold);
  }

  /* ---------------- бра на пилястре ---------------- */
  function sconce(x, side, z, y) {
    const f = side > 0 ? -1 : 1;               // в сторону зала
    const bx = x + f * 0.30;
    addBox(0.09, 0.44, 0.16, x + f * 0.05, y, z, M.gold);     // накладка
    addBox(0.22, 0.06, 0.06, x + f * 0.14, y + 0.14, z, M.gold);
    addBox(0.16, 0.05, 0.30, bx, y + 0.10, z, M.gold);        // полочка
    for (let i = -1; i <= 1; i += 2) {
      addCyl(0.035, 0.045, 0.24, 8, bx, y + 0.24, z + i * 0.10, M.statue);
      const fg = addGlow(bx + f * 0.02, y + 0.40, z + i * 0.10, 0.28, 0.34,
        side > 0 ? -Math.PI / 2 : Math.PI / 2, 0xffe0a4, 0.28);
      sconceGlows.push(fg);
    }
    addSphere(0.05, bx, y - 0.04, z, M.gold);
    addGlow(bx + f * 0.06, y + 0.28, z, 0.75, 0.95, side > 0 ? -Math.PI / 2 : Math.PI / 2, 0xffd79a, 0.22);
    addLight(x + f * 0.55, y + 0.30, z, 1.0, 0.84, 0.58, 0.32, 3.6, 0, 0);
  }

  /* бра на пилястре поперечной стены крыла: та же форма, повёрнутая на 90° */
  function sconceZ(z, x, y, facing) {
    const f = facing;                          // +1 — в сторону +Z, -1 — в сторону -Z
    const bz = z + f * 0.30;
    addBox(0.16, 0.44, 0.09, x, y, z + f * 0.05, M.gold);
    addBox(0.06, 0.06, 0.22, x, y + 0.14, z + f * 0.14, M.gold);
    addBox(0.30, 0.05, 0.16, x, y + 0.10, bz, M.gold);
    for (let i = -1; i <= 1; i += 2) {
      addCyl(0.035, 0.045, 0.24, 8, x + i * 0.10, y + 0.24, bz, M.statue);
      const fg = addGlow(x + i * 0.10, y + 0.40, bz + f * 0.02, 0.28, 0.34,
        f > 0 ? 0 : Math.PI, 0xffe0a4, 0.28);
      sconceGlows.push(fg);
    }
    addSphere(0.05, x, y - 0.04, bz, M.gold);
    addGlow(x, y + 0.28, bz + f * 0.06, 0.75, 0.95, f > 0 ? 0 : Math.PI, 0xffd79a, 0.22);
    addLight(x, y + 0.30, z + f * 0.55, 1.0, 0.84, 0.58, 0.32, 3.6, 0, 0);
  }

  /* ---------------- пилястры ---------------- */
  function pilaster(side, z) {
    const x = side > 0 ? HALL.x1 : HALL.x0;
    const f = side > 0 ? -1 : 1;
    // всё стоит заподлицо со стеной — наружу ничего не выходит
    addBox(0.40, CORN, 0.62, x + f * 0.20, CORN / 2, z, M.column);
    addBox(0.46, 0.30, 0.74, x + f * 0.23, 0.15, z, M.stone);
    addBox(0.50, 0.16, 0.78, x + f * 0.25, 0.34, z, M.gold);
    addBox(0.52, 0.24, 0.80, x + f * 0.26, CORN - 0.12, z, M.gold);
    addBox(0.44, 0.12, 0.70, x + f * 0.22, CORN + 0.06, z, M.stone);
    addBox(0.14, CORN - 0.5, 0.10, x + f * 0.36, CORN / 2, z, M.gold);
    // каннелюры: четыре невысоких канта на лицевой стороне
    for (let i = 0; i < 4; i++) {
      const dz = (i - 1.5) * 0.14;
      addBox(0.035, 5.30, 0.055, x + f * 0.398, 3.12, z + dz, M.stone);
    }
    // розетка на капители
    addSphere(0.06, x + f * 0.44, CORN - 0.12, z, M.gold, 0.55, 1, 1);
  }

  /* пилястра на поперечной стене крыла (ось Z): повёрнута на 90° */
  function pilasterZ(z, x, facing) {
    const f = facing;
    addBox(0.62, CORN, 0.40, x, CORN / 2, z + f * 0.20, M.column);
    addBox(0.74, 0.30, 0.46, x, 0.15, z + f * 0.23, M.stone);
    addBox(0.78, 0.16, 0.50, x, 0.34, z + f * 0.25, M.gold);
    addBox(0.80, 0.24, 0.52, x, CORN - 0.12, z + f * 0.26, M.gold);
    addBox(0.70, 0.12, 0.44, x, CORN + 0.06, z + f * 0.22, M.stone);
    addBox(0.10, CORN - 0.5, 0.14, x, CORN / 2, z + f * 0.36, M.gold);
    for (let i = 0; i < 4; i++) {
      const dx = (i - 1.5) * 0.14;
      addBox(0.055, 5.30, 0.035, x + dx, 3.12, z + f * 0.398, M.stone);
    }
    addSphere(0.06, x, CORN - 0.12, z + f * 0.44, M.gold, 1, 1, 0.55);
  }

  /* ---------------- стенная панель между пилястрами ---------------- */
  /* ---------------- колонна ---------------- */
  function column(x, z, h) {
    addBox(1.24, 0.26, 1.24, x, 0.13, z, M.stone);
    addBox(1.06, 0.14, 1.06, x, 0.33, z, M.gold);
    addCyl(0.50, 0.56, 0.24, 16, x, 0.52, z, M.column);
    const shaftH = h - 1.55;
    addCyl(0.42, 0.48, shaftH, 18, x, 0.64 + shaftH / 2, z, M.column);
    addCyl(0.50, 0.44, 0.22, 16, x, 0.64 + shaftH + 0.11, z, M.gold);
    addBox(1.02, 0.16, 1.02, x, h - 0.50, z, M.gold);
    addBox(0.86, 0.34, 0.86, x, h - 0.25, z, M.stone);
    prop(x, z, 1.20, 1.20);
  }

  /* ---------------- живопись ---------------- */
  /* Рама-багет: профиль из шести полос, а не один «топорный» брус.
     От холста наружу: тёмный линер, узкий золочёный гребень, глубокая
     тёмная выкружка, широкий золочёный плинт с двумя полированными
     жилками, ступень и внешний тёмный ободок. Углы плинта подчёркнуты
     золочёными капителями. Горизонтальные бруски вынесены на 4 мм
     вперёд, поэтому в углах нет совпадающих плоскостей. */
  const FRAME = [
    // o — отступ от кромки холста, bw — ширина, p — вынос, t — толщина
    { o: 0.000, bw: 0.030, p: 0.072, t: 0.030, m: 'bronze' },   // линер у холста
    { o: 0.030, bw: 0.040, p: 0.058, t: 0.040, m: 'frame' },    // золочёный гребень
    { o: 0.070, bw: 0.070, p: 0.032, t: 0.032, m: 'bronze' },   // глубокая выкружка
    { o: 0.140, bw: 0.150, p: 0.142, t: 0.142, m: 'frame' },    // широкий плинт
    { o: 0.290, bw: 0.070, p: 0.086, t: 0.086, m: 'frame' },    // ступень
    { o: 0.360, bw: 0.032, p: 0.048, t: 0.048, m: 'bronze' }    // внешний ободок
  ];
  const FRAME_W = 0.392;                 // полная ширина рамы от кромки холста

  function frameAxis(axis, at, c, y, w, h, facing) {
    // axis 'x': стена перпендикулярна X; ось 'z': перпендикулярна Z
    const f = facing;

    // полоса профиля; proud — насколько горизонтальные бруски выступают вперёд
    function bar(o, bw, p, t, material, proud) {
      const d = t + (proud ? 0.004 : 0);
      const pp = p + (proud ? 0.004 : 0);
      const half = o + bw / 2;
      const along = h + 2 * (o + bw);
      if (axis === 'x') {
        const x = at + f * (pp - d / 2);
        addBox(d, along, bw, x, y, c - w / 2 - half, material);
        addBox(d, along, bw, x, y, c + w / 2 + half, material);
        addBox(d, bw, w + 2 * (o + bw), x, y - h / 2 - half, c, material);
        addBox(d, bw, w + 2 * (o + bw), x, y + h / 2 + half, c, material);
      } else {
        const z = at + f * (pp - d / 2);
        addBox(bw, along, d, c - w / 2 - half, y, z, material);
        addBox(bw, along, d, c + w / 2 + half, y, z, material);
        addBox(w + 2 * (o + bw), bw, d, c, y - h / 2 - half, z, material);
        addBox(w + 2 * (o + bw), bw, d, c, y + h / 2 + half, z, material);
      }
    }

    for (let i = 0; i < FRAME.length; i++) {
      const L = FRAME[i];
      bar(L.o, L.bw, L.p, L.t, M[L.m], true);
    }
    // две полированные жилки по краям плинта
    bar(0.150, 0.013, 0.152, 0.020, M.frameTrim, true);
    bar(0.268, 0.013, 0.152, 0.020, M.frameTrim, true);

    // золочёные капители в углах плинта
    const boss = 0.104, bo = 0.140 + 0.075;      // центр плинта по ширине
    const bp = 0.154;
    for (let s = -1; s <= 1; s += 2) {
      for (let q = -1; q <= 1; q += 2) {
        if (axis === 'x') {
          addBox(0.030, boss, boss, at + f * (bp - 0.015), y + s * (h / 2 + bo), c + q * (w / 2 + bo), M.frameTrim);
        } else {
          addBox(boss, boss, 0.030, c + s * (w / 2 + bo), y + q * (h / 2 + bo), at + f * (bp - 0.015), M.frameTrim);
        }
      }
    }
  }

  function painting(o) {
    // o: axis, at, c, y, w, h, facing, tex, title, sub, light
    const inset = 0.035;
    const pos = o.at + o.facing * inset;
    let mesh;
    // холст светится тёплым светом лампы: множитель >1 поднимает живопись
    // над приглушённой стеной, и картина читается как главный акцент
    const paintMat = matLit(o.tex, { color: new THREE.Color(1.52, 1.42, 1.22) });
    paintMat.name = 'canvas';
    if (o.axis === 'x') {
      mesh = wallX(pos, o.c - o.w / 2, o.c + o.w / 2, o.y - o.h / 2, o.y + o.h / 2,
        o.facing, paintMat, { tileU: o.w, tileV: o.h, su: 2, sv: 2 });
    } else {
      mesh = wallZ(pos, o.c - o.w / 2, o.c + o.w / 2, o.y - o.h / 2, o.y + o.h / 2,
        o.facing, paintMat, { tileU: o.w, tileV: o.h, su: 2, sv: 2 });
    }
    mesh.userData.title = o.title;
    mesh.userData.sub = o.sub || '';
    paintings.push(mesh);
    frameAxis(o.axis, o.at, o.c, o.y, o.w, o.h, o.facing);

    // этикетка под рамой
    const pl = TEX.plaqueTex(o.title, o.sub || '');
    const ph = 0.19, pw = 0.76;
    const py = o.y - o.h / 2 - FRAME_W - 0.145;   // сразу под внешним краем рамы
    const pbox = o.at + o.facing * 0.030;      // золотая табличка
    const ptex = o.at + o.facing * 0.062;      // текст чуть ближе к залу
    const plMat = matLit(pl); plMat.name = 'plaque';
    if (o.axis === 'x') {
      addBox(0.04, ph + 0.05, pw + 0.05, pbox, py, o.c, M.gold);
      wallX(ptex, o.c - pw / 2, o.c + pw / 2, py - ph / 2, py + ph / 2,
        o.facing, plMat, { tileU: pw, tileV: ph, su: 1, sv: 1 });
    } else {
      addBox(pw + 0.05, ph + 0.05, 0.04, o.c, py, pbox, M.gold);
      wallZ(ptex, o.c - pw / 2, o.c + pw / 2, py - ph / 2, py + ph / 2,
        o.facing, plMat, { tileU: pw, tileV: ph, su: 1, sv: 1 });
    }

    // картинный светильник — главный источник света
    const ly = o.y + o.h / 2 + FRAME_W + 0.20;
    if (o.axis === 'x') {
      const lx = o.at + o.facing * 0.42;
      addBox(0.30, 0.05, 0.05, o.at + o.facing * 0.20, ly, o.c, M.gold);
      addCyl(0.045, 0.045, o.w * 0.62, 8, lx, ly, o.c, M.gold, 'z');
      const g = addGlow(lx + o.facing * 0.02, ly - 0.10, o.c, o.w * 0.92, 0.95,
        o.facing > 0 ? Math.PI / 2 : -Math.PI / 2, 0xffd79a, 0.78);
      sconceGlows.push(g);
      addLight(o.at + o.facing * 1.00, ly - 0.10, o.c, 1.0, 0.86, 0.58, 3.10, 7.0, 1.15, 3.0);
      addLight(o.at + o.facing * 0.55, ly - 0.40, o.c, 1.0, 0.82, 0.54, 0.95, 4.4, 0.35, 2.0);
    } else {
      const lz = o.at + o.facing * 0.42;
      addCyl(0.045, 0.045, o.w * 0.62, 8, o.c, ly, lz, M.gold, 'x');
      const g = addGlow(o.c, ly - 0.10, lz + o.facing * 0.02, o.w * 0.92, 0.95,
        o.facing > 0 ? 0 : Math.PI, 0xffd79a, 0.78);
      sconceGlows.push(g);
      addLight(o.c, ly - 0.10, o.at + o.facing * 1.00, 1.0, 0.86, 0.58, 3.10, 7.0, 1.15, 3.0);
      addLight(o.c, ly - 0.40, o.at + o.facing * 0.55, 1.0, 0.82, 0.54, 0.95, 4.4, 0.35, 2.0);
    }
  }

  /* ---------------- упаковка статики ---------------- */
  /* Склеиваем непрозрачные меши по материалам: сотни вызовов отрисовки
     превращаются в полтора десятка, и кадр 1920×1200 идёт ровно. */
  function mergeStatic(target) {
    const buckets = new Map();
    target.children.forEach(function (m) {
      if (!m.isMesh || !m.visible) return;
      const mat = m.material;
      if (!mat || mat.transparent) return;
      if (m.userData && m.userData.title) return;
      if (mat.name === 'plaque' || mat.name === 'canvas') return;
      const g = m.geometry;
      if (!g || !g.index || !g.attributes.position || !g.attributes.normal ||
          !g.attributes.uv || !g.attributes.color) return;
      let b = buckets.get(mat.uuid);
      if (!b) { b = { mat: mat, list: [] }; buckets.set(mat.uuid, b); }
      b.list.push(m);
    });
    buckets.forEach(function (b) {
      if (b.list.length < 2) return;
      let vCount = 0, iCount = 0;
      b.list.forEach(function (m) {
        vCount += m.geometry.attributes.position.count;
        iCount += m.geometry.index.count;
      });
      const pos = new Float32Array(vCount * 3);
      const nor = new Float32Array(vCount * 3);
      const uv = new Float32Array(vCount * 2);
      const col = new Float32Array(vCount * 3);
      const idx = vCount > 65535 ? new Uint32Array(iCount) : new Uint16Array(iCount);
      let vo = 0, io = 0;
      const v = new V(), n = new V(), nm = new THREE.Matrix3();
      b.list.forEach(function (m) {
        const g = m.geometry, p = g.attributes.position, nn = g.attributes.normal;
        const u = g.attributes.uv, c = g.attributes.color, ix = g.index;
        m.updateMatrix();
        nm.getNormalMatrix(m.matrix);
        for (let i = 0; i < p.count; i++) {
          v.fromBufferAttribute(p, i).applyMatrix4(m.matrix);
          n.fromBufferAttribute(nn, i).applyMatrix3(nm).normalize();
          pos[(vo + i) * 3] = v.x; pos[(vo + i) * 3 + 1] = v.y; pos[(vo + i) * 3 + 2] = v.z;
          nor[(vo + i) * 3] = n.x; nor[(vo + i) * 3 + 1] = n.y; nor[(vo + i) * 3 + 2] = n.z;
          uv[(vo + i) * 2] = u.getX(i); uv[(vo + i) * 2 + 1] = u.getY(i);
          col[(vo + i) * 3] = c.getX(i); col[(vo + i) * 3 + 1] = c.getY(i); col[(vo + i) * 3 + 2] = c.getZ(i);
        }
        for (let i = 0; i < ix.count; i++) idx[io + i] = ix.getX(i) + vo;
        vo += p.count; io += ix.count;
        g.dispose();
      });
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
      geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
      geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
      geo.setIndex(new THREE.BufferAttribute(idx, 1));
      const merged = new THREE.Mesh(geo, b.mat);
      merged.matrixAutoUpdate = false;
      merged.name = 'static:' + (b.mat.name || 'surface');
      target.add(merged);
      b.list.forEach(function (m) { target.remove(m); });
    });
  }

  /* ---------------- сборка ---------------- */
  function build(scene, opts) {
    group = new THREE.Group();
    scene.add(group);
    makeMaterials();

    /* верхний общий свет выключен: свет дают картинные светильники. */
    const SKY_Z = [-3.5, -10.5, -17.5, -24.5, -31.5, -38.5, -45.5, -52.5,
      -59.5, -66.5, -73.0];
    for (let i = 0; i < SKY_Z.length; i++) {
      addLight(0, HALL.h - 0.55, SKY_Z[i], 0.98, 0.93, 0.86, 0.25, 9.5, 0.32, 4.0);
    }
    addLight(0, 4.8, -74.8, 1.0, 0.84, 0.60, 0.52, 8.0, 0.20, 2.4);   // алтарь
    addLight(0, 4.2, 0.8, 1.0, 0.90, 0.74, 0.34, 7.0, 0.18, 2.4);     // вход

    /* пол */
    floorQ(HALL.x0, HALL.x1, HALL.z0, HALL.z1, 0, M.floor, { tileU: 4, tileV: 4, su: 12, sv: 78 });

    /* мозаичный бордюр вдоль стен: тёмный мрамор с золотом */
    floorQ(HALL.x0 + 0.22, HALL.x0 + 1.22, HALL.z0 + 0.35, HALL.z1 - 0.25, 0.006, M.mosaic,
      { tileU: 1.0, tileV: 1.0, su: 1, sv: 130 });
    floorQ(HALL.x1 - 1.22, HALL.x1 - 0.22, HALL.z0 + 0.35, HALL.z1 - 0.25, 0.006, M.mosaic,
      { tileU: 1.0, tileV: 1.0, su: 1, sv: 130 });

    /* ковровая дорожка */
    floorQ(-1.25, 1.25, HALL.z0 + 0.3, HALL.z1 - 0.2, 0.014, M.carpet,
      { tileU: 2.5, tileV: 3.0, su: 4, sv: 64 });

    /* потолок */
    ceilQ(HALL.x0, HALL.x1, HALL.z0, HALL.z1, HALL.h, M.ceil,
      { tileU: 6.0, tileV: 6.0, su: 14, sv: 56 });

    /* стены зала: сплошные, без ниш и провалов */
    wallFaceX(1, HALL.z1, HALL.z0);
    wallFaceX(-1, HALL.z1, HALL.z0);
    wallFaceZ(HALL.z1, HALL.x0, HALL.x1, -1);         // входная стена
    wallFaceZ(HALL.z0, HALL.x0, DOOR_X0, 1);          // торцевая стена слева от проёма
    /* проём в правом крыле торцевой стены: полоса над ним с фризом и карнизом */
    lintelZ(HALL.z0, DOOR_X0, HALL.x1, DOOR_H, 1);
    lintelZ(HALL.z0, DOOR_X0, HALL.x1, DOOR_H, -1);
    /* золочёный портал проёма */
    addBox(0.24, DOOR_H + 0.10, 0.36, DOOR_X0, DOOR_H / 2, HALL.z0, M.gold);
    addBox(0.24, DOOR_H + 0.10, 0.36, HALL.x1, DOOR_H / 2, HALL.z0, M.gold);
    addBox(HALL.x1 - DOOR_X0 + 0.48, 0.26, 0.36, (DOOR_X0 + HALL.x1) / 2, DOOR_H + 0.13, HALL.z0, M.gold);
    addBox(HALL.x1 - DOOR_X0 + 0.32, 0.10, 0.42, (DOOR_X0 + HALL.x1) / 2, DOOR_H + 0.32, HALL.z0, M.stone);

    /* пилястры */
    for (let i = 0; i < PZ.length; i++) {
      pilaster(1, PZ[i]);
      pilaster(-1, PZ[i]);
      if (PZ[i] > HALL.z0 + 1 && PZ[i] < HALL.z1 - 1) {
        sconce(HALL.x1, 1, PZ[i], 2.18);
        sconce(HALL.x0, -1, PZ[i], 2.18);
      }
    }

    /* световые панели в потолке */
    for (let i = 0; i < SKY_Z.length; i++) {
      const z = SKY_Z[i];
      // рама длинного светового проёма вдоль зала
      addBox(2.34, 0.10, 0.14, 0, HALL.h - 0.05, z - 2.24, M.gold);
      addBox(2.34, 0.10, 0.14, 0, HALL.h - 0.05, z + 2.24, M.gold);
      addBox(0.14, 0.10, 4.62, -1.10, HALL.h - 0.05, z, M.gold);
      addBox(0.14, 0.10, 4.62, 1.10, HALL.h - 0.05, z, M.gold);
      quad(new V(-1.03, HALL.h - 0.02, z + 2.17), new V(1.03, HALL.h - 0.02, z + 2.17),
        new V(1.03, HALL.h - 0.02, z - 2.17), new V(-1.03, HALL.h - 0.02, z - 2.17),
        M.skylight, { tileU: 2.06, tileV: 4.34, su: 2, sv: 4 });
    }

    /* живопись: по холсту в каждом прясле обеих стен + алтарная картина */
    /* правая стена — от входа в глубину зала */
    painting({ axis: 'x', at: HALL.x1, c: -3.5, y: 3.60, w: 1.38, h: 2.05, facing: -1,
      tex: TEX.famous.mona, title: 'МОНА ЛИЗА', sub: 'Леонардо да Винчи · 1503' });
    painting({ axis: 'x', at: HALL.x1, c: -10.5, y: 3.50, w: 2.32, h: 1.85, facing: -1,
      tex: TEX.famous.starry, title: 'ЗВЁЗДНАЯ НОЧЬ', sub: 'Винсент Ван Гог · 1889' });
    painting({ axis: 'x', at: HALL.x1, c: -17.5, y: 3.50, w: 2.02, h: 1.94, facing: -1,
      tex: TEX.famous.lilies, title: 'ВОДЯНЫЕ ЛИЛИИ', sub: 'Клод Моне · 1906' });
    painting({ axis: 'x', at: HALL.x1, c: -24.5, y: 3.55, w: 1.63, h: 2.02, facing: -1,
      tex: TEX.famous.scream, title: 'КРИК', sub: 'Эдвард Мунк · 1893' });
    painting({ axis: 'x', at: HALL.x1, c: -31.5, y: 3.55, w: 2.16, h: 1.46, facing: -1,
      tex: TEX.famous.morning, title: 'УТРО В СОСНОВОМ ЛЕСУ', sub: 'Иван Шишкин · 1889' });
    painting({ axis: 'x', at: HALL.x1, c: -38.5, y: 3.50, w: 1.67, h: 2.10, facing: -1,
      tex: TEX.famous.sunflowers, title: 'ПОДСОЛНУХИ', sub: 'Винсент Ван Гог · 1888' });
    painting({ axis: 'x', at: HALL.x1, c: -45.5, y: 3.50, w: 2.60, h: 1.75, facing: -1,
      tex: TEX.famous.wave, title: 'БОЛЬШАЯ ВОЛНА В КАНАГАВЕ', sub: 'Кацусика Хокусай · 1831' });
    painting({ axis: 'x', at: HALL.x1, c: -52.5, y: 3.45, w: 3.50, h: 1.75, facing: -1,
      tex: TEX.famous.supper, title: 'ТАЙНАЯ ВЕЧЕРЯ', sub: 'Леонардо да Винчи · 1498' });
    painting({ axis: 'x', at: HALL.x1, c: -59.5, y: 3.45, w: 2.30, h: 1.66, facing: -1,
      tex: TEX.famous.memory, title: 'ПОСТОЯНСТВО ПАМЯТИ', sub: 'Сальвадор Дали · 1931' });
    painting({ axis: 'x', at: HALL.x1, c: -66.5, y: 3.55, w: 2.45, h: 1.34, facing: -1,
      tex: TEX.famous.nighthawks, title: 'ПОЛУНОЧНИКИ', sub: 'Эдвард Хоппер · 1942' });
    painting({ axis: 'x', at: HALL.x1, c: -72.8, y: 3.55, w: 3.30, h: 1.88, facing: -1,
      tex: TEX.famous.garden, title: 'САД ЗЕМНЫХ НАСЛАЖДЕНИЙ', sub: 'Иероним Босх · 1500' });

    /* левая стена — от входа в глубину зала */
    painting({ axis: 'x', at: HALL.x0, c: -3.5, y: 3.60, w: 1.65, h: 1.95, facing: 1,
      tex: TEX.famous.pearl, title: 'ДЕВУШКА С ЖЕМЧУЖНОЙ СЕРЬГОЙ', sub: 'Ян Вермеер · 1665' });
    painting({ axis: 'x', at: HALL.x0, c: -10.5, y: 3.55, w: 2.25, h: 1.49, facing: 1,
      tex: TEX.famous.ninth, title: 'ДЕВЯТЫЙ ВАЛ', sub: 'Иван Айвазовский · 1850' });
    painting({ axis: 'x', at: HALL.x0, c: -17.5, y: 3.55, w: 1.70, h: 2.12, facing: 1,
      tex: TEX.famous.cafe, title: 'ТЕРРАСА КАФЕ ВЕЧЕРОМ', sub: 'Винсент Ван Гог · 1888' });
    painting({ axis: 'x', at: HALL.x0, c: -24.5, y: 3.50, w: 2.30, h: 1.87, facing: 1,
      tex: TEX.famous.nightwatch, title: 'НОЧНОЙ ДОЗОР', sub: 'Рембрандт · 1642' });
    painting({ axis: 'x', at: HALL.x0, c: -31.5, y: 3.55, w: 1.78, h: 2.15, facing: 1,
      tex: TEX.famous.gothic, title: 'АМЕРИКАНСКАЯ ГОТИКА', sub: 'Грант Вуд · 1930' });
    painting({ axis: 'x', at: HALL.x0, c: -38.5, y: 3.55, w: 2.00, h: 2.00, facing: 1,
      tex: TEX.famous.kiss, title: 'ПОЦЕЛУЙ', sub: 'Густав Климт · 1908' });
    painting({ axis: 'x', at: HALL.x0, c: -45.5, y: 3.62, w: 1.68, h: 2.15, facing: 1,
      tex: TEX.famous.wanderer, title: 'СТРАННИК НАД МОРЕМ ТУМАНА', sub: 'Каспар Давид Фридрих · 1818' });
    painting({ axis: 'x', at: HALL.x0, c: -52.5, y: 3.55, w: 1.80, h: 1.80, facing: 1,
      tex: TEX.famous.mondrian, title: 'КОМПОЗИЦИЯ В КРАСНОМ, СИНЕМ И ЖЁЛТОМ', sub: 'Пит Мондриан · 1930' });
    painting({ axis: 'x', at: HALL.x0, c: -59.5, y: 3.50, w: 2.40, h: 1.92, facing: 1,
      tex: TEX.famous.liberty, title: 'СВОБОДА НА БАРРИКАДАХ', sub: 'Эжен Делакруа · 1830' });
    painting({ axis: 'x', at: HALL.x0, c: -66.5, y: 3.60, w: 1.42, h: 1.93, facing: 1,
      tex: TEX.famous.madonna, title: 'СИКСТИНСКАЯ МАДОННА', sub: 'Рафаэль · 1513' });
    painting({ axis: 'x', at: HALL.x0, c: -72.8, y: 3.55, w: 2.30, h: 1.84, facing: 1,
      tex: TEX.famous.babel, title: 'ВАВИЛОНСКАЯ БАШНЯ', sub: 'Питер Брейгель Старший · 1563' });

    /* алтарная картина на торце — сдвинута влево: справа проём в крыло */
    painting({ axis: 'z', at: HALL.z0, c: -1.55, y: 3.90, w: 4.10, h: 2.72, facing: 1,
      tex: TEX.famous.venus, title: 'РОЖДЕНИЕ ВЕНЕРЫ', sub: 'Сандро Боттичелли · 1486' });

    /* входные колонны */
    column(-3.7, 0.5, 6.0);
    column(3.7, 0.5, 6.0);

    /* входные двери: дерево с золотом, створки сходятся встык без щелей */
    for (let i = -1; i <= 1; i += 2) {
      const dx = i * 1.0;
      addBox(2.0, 4.46, 0.14, dx, 2.23, HALL.z1 - 0.10, M.wood);
      addBox(0.10, 4.2, 0.18, dx - 0.9, 2.20, HALL.z1 - 0.12, M.gold);
      addBox(0.10, 4.2, 0.18, dx + 0.9, 2.20, HALL.z1 - 0.12, M.gold);
      addBox(1.86, 0.10, 0.18, dx, 4.28, HALL.z1 - 0.12, M.gold);
      addBox(1.86, 0.10, 0.18, dx, 0.14, HALL.z1 - 0.12, M.gold);
      addSphere(0.055, dx - i * 0.72, 2.1, HALL.z1 - 0.22, M.gold);
      addBox(0.62, 1.35, 0.05, dx, 1.55, HALL.z1 - 0.19, M.wood);
      addBox(0.56, 1.28, 0.03, dx, 1.55, HALL.z1 - 0.21, M.gold);
      addBox(0.46, 1.18, 0.02, dx, 1.55, HALL.z1 - 0.22, M.wood);
    }
    // нащельник на стыке створок и золотые наличники портала — закрывают просветы
    addBox(0.11, 4.40, 0.06, 0, 2.20, HALL.z1 - 0.19, M.gold);
    addBox(0.05, 4.40, 0.09, 0, 2.20, HALL.z1 - 0.175, M.wood);
    for (let i = -1; i <= 1; i += 2) {
      addBox(0.18, 4.56, 0.22, i * 2.02, 2.28, HALL.z1 - 0.12, M.gold);
    }
    addBox(4.30, 0.24, 0.34, 0, 4.48, HALL.z1 - 0.14, M.gold);
    /* золотой медальон над входом — без надписи */
    addTorus(0.40, 0.050, 0, 5.24, HALL.z1 - 0.055, M.gold);
    addTorus(0.285, 0.024, 0, 5.24, HALL.z1 - 0.075, M.gold);
    for (let k = 0; k < 8; k++) {
      const a = k * Math.PI / 4;
      addSphere(0.062, Math.cos(a) * 0.285, 5.24 + Math.sin(a) * 0.285,
        HALL.z1 - 0.085, M.gold, 1.5, 0.85, 0.5);
    }
    addSphere(0.105, 0, 5.24, HALL.z1 - 0.095, M.gold, 1, 1, 0.55);
    addSphere(0.045, 0, 5.24, HALL.z1 - 0.135, M.stone, 1, 1, 0.6);

    /* ================= правое крыло: второй коридор ================= */
    /* пол, мозаичный бордюр у стен, ковровая дорожка, потолок — те же
       материалы, тот же масштаб и та же ориентация узора, что в зале:
       мраморные плиты 2 м, бордюр 1 м с золотом вдоль стен, дорожка 2.5 м
       с золотой каймой по краям, штукатурка свода волокнами поперёк */
    floorAcross(WING.x0, WING.x1, WING.z0, WING.z1, 0, M.floor,
      { tileU: 4, tileV: 4, su: 14, sv: 42 });
    floorAcross(WING.x0 + 0.35, WING.x1 - 0.35, WING.z0 + 0.22, WING.z0 + 1.22, 0.006, M.mosaic,
      { tileU: 1, tileV: 1, su: 1, sv: 71 });
    floorAcross(WING.x0 + 0.35, WING.x1 - 0.35, WING.z1 - 1.22, WING.z1 - 0.22, 0.006, M.mosaic,
      { tileU: 1, tileV: 1, su: 1, sv: 71 });
    floorAcross(WING.x0 + 0.30, WING.x1 - 0.30, -82.65, -80.15, 0.014, M.carpet,
      { tileU: 2.5, tileV: 3.0, su: 4, sv: 35 });
    ceilAcross(WING.x0, WING.x1, WING.z0, WING.z1, WING.h, M.ceil,
      { tileU: 6.0, tileV: 6.0, su: 14, sv: 30 });

    /* стены крыла: западная у входа, торцевая, две продольные */
    wallRunX(WING.x0, 1, WING.z0, WING.z1);
    wallRunX(WING.x1, -1, WING.z0, WING.z1);
    wallRunZ(WING.z0, 1, WING.x0, WING.x1);
    wallRunZ(WING.z1, -1, HALL.x1, WING.x1);

    /* пилястры и бра по обеим продольным стенам */
    for (let i = 0; i < WX.length; i++) {
      pilasterZ(WING.z0, WX[i], 1);
      pilasterZ(WING.z1, WX[i], -1);
      sconceZ(WING.z0, WX[i], 2.18, 1);
      sconceZ(WING.z1, WX[i], 2.18, -1);
    }

    /* световые проёмы в потолке крыла — вдоль его оси */
    for (let i = 0; i < WBAY.length; i++) {
      const x = WBAY[i];
      addBox(0.14, 0.10, 2.34, x - 2.24, WING.h - 0.05, -81.4, M.gold);
      addBox(0.14, 0.10, 2.34, x + 2.24, WING.h - 0.05, -81.4, M.gold);
      addBox(4.62, 0.10, 0.14, x, WING.h - 0.05, -82.50, M.gold);
      addBox(4.62, 0.10, 0.14, x, WING.h - 0.05, -80.30, M.gold);
      quad(new V(x - 2.17, WING.h - 0.02, -80.37), new V(x - 2.17, WING.h - 0.02, -82.43),
        new V(x + 2.17, WING.h - 0.02, -82.43), new V(x + 2.17, WING.h - 0.02, -80.37),
        M.skylight, { tileU: 2.06, tileV: 4.34, su: 2, sv: 4 });
    }

    /* живопись крыла: по холсту в каждом прясле обеих стен */
    /* ближняя к входу стена (z = -76) */
    painting({ axis: 'z', at: WING.z1, c: WBAY[0], y: 3.55, w: 1.83, h: 2.05, facing: -1,
      tex: TEX.famous.milkmaid, title: 'МОЛОЧНИЦА', sub: 'Ян Вермеер · 1658' });
    painting({ axis: 'z', at: WING.z1, c: WBAY[1], y: 3.55, w: 2.02, h: 1.55, facing: -1,
      tex: TEX.famous.sunrise, title: 'ВПЕЧАТЛЕНИЕ. ВОСХОДЯЩЕЕ СОЛНЦЕ', sub: 'Клод Моне · 1872' });
    painting({ axis: 'z', at: WING.z1, c: WBAY[2], y: 3.55, w: 2.10, h: 1.62, facing: -1,
      tex: TEX.famous.irises, title: 'ИРИСЫ', sub: 'Винсент Ван Гог · 1889' });
    painting({ axis: 'z', at: WING.z1, c: WBAY[3], y: 3.55, w: 2.15, h: 1.60, facing: -1,
      tex: TEX.famous.moulin, title: 'БАЛ В МУЛЕН ДЕ ЛА ГАЛЕТТ', sub: 'Пьер Огюст Ренуар · 1876' });
    painting({ axis: 'z', at: WING.z1, c: WBAY[4], y: 3.55, w: 1.83, h: 2.10, facing: -1,
      tex: TEX.famous.meninas, title: 'МЕНИНЫ', sub: 'Диего Веласкес · 1656' });
    /* дальняя стена (z = -86.8) */
    painting({ axis: 'z', at: WING.z0, c: WBAY[0], y: 3.55, w: 2.80, h: 1.86, facing: 1,
      tex: TEX.famous.primavera, title: 'ВЕСНА', sub: 'Сандро Боттичелли · 1482' });
    painting({ axis: 'z', at: WING.z0, c: WBAY[1], y: 3.55, w: 2.30, h: 1.64, facing: 1,
      tex: TEX.famous.hunters, title: 'ОХОТНИКИ НА СНЕГУ', sub: 'Питер Брейгель Старший · 1565' });
    painting({ axis: 'z', at: WING.z0, c: WBAY[2], y: 3.55, w: 2.96, h: 1.97, facing: 1,
      tex: TEX.famous.grande, title: 'ВОСКРЕСНЫЙ ДЕНЬ НА ГРАНД-ЖАТТ', sub: 'Жорж Сёра · 1886' });
    painting({ axis: 'z', at: WING.z0, c: WBAY[3], y: 3.55, w: 2.24, h: 1.66, facing: 1,
      tex: TEX.famous.temeraire, title: 'ПОСЛЕДНИЙ РЕЙС «ТЕМЕРЕРА»', sub: 'Уильям Тёрнер · 1839' });
    painting({ axis: 'z', at: WING.z0, c: WBAY[4], y: 3.55, w: 2.58, h: 1.70, facing: 1,
      tex: TEX.famous.dance, title: 'ТАНЕЦ', sub: 'Анри Матисс · 1910' });

    /* торцевая картина крыла */
    painting({ axis: 'x', at: WING.x1, c: -81.4, y: 3.95, w: 4.30, h: 2.81, facing: -1,
      tex: TEX.famous.athens, title: 'АФИНСКАЯ ШКОЛА', sub: 'Рафаэль · 1511' });

    if (!opts || opts.merge !== false) mergeStatic(group);

    return {
      group: group,
      PROPS: PROPS,
      paintings: paintings,
      update: update,
      START_Z: 0.4,
      START_X: 0,
      HALL: HALL,
      WALK: [
        [-5.05, 5.05, HALL.z0 + 0.55, HALL.z1 - 0.55],      // главный зал
        [2.95, HALL.x1 - 0.35, -76.80, -75.30],             // проём в крыло
        [WING.x0 + 0.55, WING.x1 - 0.55, WING.z0 + 0.55, WING.z1 - 0.50]  // крыло
      ]
    };
  }

  let t0 = 0;

  function update(dt, elapsed) {
    // пламя светильников чуть дышит
    if (!window.__freezeLight) {
      for (let i = 0; i < sconceGlows.length; i++) {
        const g = sconceGlows[i];
        const n = Math.sin(elapsed * 3.1 + i * 1.7) * 0.06 + Math.sin(elapsed * 7.7 + i * 0.9) * 0.03;
        g.material.opacity = 0.48 + n;
      }
    }
    t0 += dt;
  }

  window.LEVEL = { build: build, HALL: HALL, PZ: PZ };
})();
