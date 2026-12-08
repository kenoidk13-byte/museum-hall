/* ------------------------------------------------------------------
   textures.js — всё рисуется кодом, ни одного внешнего файла.
   Стиль тот же (1998, крупное зерно, постер-бандинг), но палитра
   насыщенная: тёплый камень, зелёный мрамор, позолота, бархат, холсты.
   ------------------------------------------------------------------ */
(function () {
  'use strict';
  const _tStart = (window.__tTex0 = performance.now());
  const TEX = (window.TEX = {});

  let _s = 246813579 >>> 0;
  function rnd() { _s ^= _s << 13; _s >>>= 0; _s ^= _s >> 17; _s ^= _s << 5; _s >>>= 0; return _s / 4294967296; }
  function rr(a, b) { return a + rnd() * (b - a); }

  function hexRgb(h) {
    const n = parseInt(h.slice(1), 16);
    return ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255);
  }
  function blob(g, x, y, r, rgb, a) {
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, 'rgba(' + rgb + ',' + a + ')');
    gr.addColorStop(1, 'rgba(' + rgb + ',0)');
    g.fillStyle = gr;
    g.beginPath(); g.arc(x, y, r, 0, 6.2832); g.fill();
  }
  function ell(g, x, y, rx, ry) { g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, 6.2832); }
  function specks(g, w, h, n, rgb, a, maxs) {
    maxs = maxs || 1;
    for (let i = 0; i < n; i++) {
      g.fillStyle = 'rgba(' + rgb + ',' + (rnd() * a).toFixed(3) + ')';
      const sz = 1 + Math.floor(rnd() * maxs);
      g.fillRect(Math.floor(rnd() * w), Math.floor(rnd() * h), sz, sz);
    }
  }
  function scuffs(g, w, h, n, rgb, a) {
    for (let i = 0; i < n; i++) {
      g.strokeStyle = 'rgba(' + rgb + ',' + (rnd() * a).toFixed(3) + ')';
      g.lineWidth = rnd() < 0.8 ? 1 : 2;
      const x = rnd() * w, y = rnd() * h, l = rr(3, 24), an = rr(0, 6.28);
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(an) * l, y + Math.sin(an) * l); g.stroke();
    }
  }
  /* Один проход по пикселям: цветокоррекция, насыщенность, зерно и постеризация.
     Раньше это были 3–4 отдельных getImageData/putImageData — на больших
     текстурах именно они съедали основное время загрузки. */
  function finish(g, w, h, o) {
    const img = g.getImageData(0, 0, w, h), d = img.data;
    const gr = o.grade, st = o.sat;
    const ct = gr && (gr.contrast === undefined ? 1.2 : gr.contrast);
    const gs = gr && (gr.sat === undefined ? 1.15 : gr.sat);
    const lift = (gr && gr.lift) || 0;
    const gam = (gr && gr.gamma !== undefined) ? gr.gamma : 1;
    const post = o.post !== false;
    const amt = o.grain === undefined ? 0.055 : o.grain;
    const A = amt * 255;
    const lv = Math.max(12, o.levels || 12), q = 255 / (lv - 1);

    /* постеризация — это округление к lv уровням: считаем таблицу один раз */
    const POST = new Uint8Array(256);
    for (let i = 0; i < 256; i++) POST[i] = Math.round(Math.round(i / q) * q);

    /* зерно: крупная составляющая — медленный шум по сетке 8×8 (его
       интерполируем построчно, а не на каждый пиксель), мелкая — тайл */
    const TS = 128, TM = TS - 1;
    let bw = 0, bw1 = 0, blot = null, tile = null, h0 = null, h1 = null, big = null;
    if (post && A > 0) {
      bw = Math.ceil(w / 8) + 1; bw1 = bw + 1;
      const bh = Math.ceil(h / 8) + 2;
      blot = new Float32Array(bw1 * bh);
      for (let i = 0; i < blot.length; i++) blot[i] = rnd() - 0.5;
      tile = new Float32Array(TS * TS);
      for (let i = 0; i < tile.length; i++) tile[i] = rnd() - 0.5;
      h0 = new Float32Array(w); h1 = new Float32Array(w); big = new Float32Array(w);
    }

    for (let y0 = 0; y0 < h; y0 += 8) {
      const yEnd = y0 + 8 < h ? y0 + 8 : h;
      if (post && A > 0) {
        const r0 = (y0 >> 3) * bw1, r1 = r0 + bw1;
        for (let x = 0; x < w; x++) {
          const bx = x >> 3, fx = (x & 7) * 0.125;
          const a0 = blot[r0 + bx], a1 = blot[r1 + bx];
          h0[x] = a0 + (blot[r0 + bx + 1] - a0) * fx;
          h1[x] = a1 + (blot[r1 + bx + 1] - a1) * fx;
        }
      }
      for (let y = y0; y < yEnd; y++) {
        const fy = (y - y0) * 0.125, iy = 1 - fy, ty = (y & TM) * TS;
        if (post && A > 0) for (let x = 0; x < w; x++) big[x] = h0[x] * iy + h1[x] * fy;
        let i = y * w * 4;
        for (let x = 0; x < w; x++, i += 4) {
          let r = d[i] / 255, gg = d[i + 1] / 255, b = d[i + 2] / 255;
          let lum = 0.299 * r + 0.587 * gg + 0.114 * b;
          if (gr) {
            let l2 = (lum - 0.5) * ct + 0.5 + lift;
            if (gam !== 1 && l2 > 0) l2 = Math.pow(l2, gam);
            l2 = l2 < 0 ? 0 : l2 > 1 ? 1 : l2;
            if (lum > 0.004) { const k = l2 / lum; r *= k; gg *= k; b *= k; }
            else { r = gg = b = l2; }
            if (gs !== 1) { r = l2 + (r - l2) * gs; gg = l2 + (gg - l2) * gs; b = l2 + (b - l2) * gs; }
            lum = l2;
          }
          if (st !== undefined && st !== 1) {
            r = lum + (r - lum) * st; gg = lum + (gg - lum) * st; b = lum + (b - lum) * st;
          }
          r *= 255; gg *= 255; b *= 255;
          if (post) {
            if (A > 0) {
              const n = big[x] * A * 1.5 + tile[ty + (x & TM)] * A * 0.75;
              r += n; gg += n; b += n;
            }
            let v = r + 0.5; d[i] = POST[v <= 0 ? 0 : v >= 255 ? 255 : v | 0];
            v = gg + 0.5; d[i + 1] = POST[v <= 0 ? 0 : v >= 255 ? 255 : v | 0];
            v = b + 0.5; d[i + 2] = POST[v <= 0 ? 0 : v >= 255 ? 255 : v | 0];
          } else {
            d[i] = r < 0 ? 0 : r > 255 ? 255 : r;
            d[i + 1] = gg < 0 ? 0 : gg > 255 ? 255 : gg;
            d[i + 2] = b < 0 ? 0 : b > 255 ? 255 : b;
          }
        }
      }
    }
    g.putImageData(img, 0, 0);
  }

  /* WebGL1 (Safari на iPhone до iOS 15) требует, чтобы у текстуры с
     мипмапами или повторением обе стороны были степенью двойки. Иначе
     текстура остаётся «незавершённой» и читается как чёрный квадрат —
     ровно то, что видно на телефоне вместо картин. */
  const GL2 = (function () {
    try { return !!document.createElement('canvas').getContext('webgl2'); }
    catch (e) { return false; }
  })();
  /* ?pot=1 — принудительно самый совместимый режим текстур: CLAMP_TO_EDGE
     без мипмапов. Если на телефоне картины всё ещё чёрные, этот параметр
     покажет, что дело именно в мипмапах/видеопамяти. */
  const FORCE_SAFE = (typeof location !== 'undefined' && /[?&]pot=1/.test(location.search));
  function isPOT(v) { return v > 0 && (v & (v - 1)) === 0; }
  function tuneTex(t, w, h) {
    const pot = isPOT(w) && isPOT(h);
    t.magFilter = THREE.LinearFilter;
    if (!FORCE_SAFE && (GL2 || pot)) {
      t.minFilter = THREE.LinearMipmapLinearFilter;   // без мерцания вдали
      t.generateMipmaps = true;
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.anisotropy = 8;
    } else {
      // NPOT на WebGL1: только CLAMP_TO_EDGE и линейный фильтр, без мипмапов
      t.minFilter = THREE.LinearFilter;
      t.generateMipmaps = false;
      t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
      t.anisotropy = 1;
    }
    t.needsUpdate = true;
    return t;
  }

  function mk(w, h, draw, opts) {
    opts = opts || {};
    // выше 1024 px по длинной стороне детали уже не видны, а пиксельные
    // проходы и видеопамять дорожают квадратично — потолок жёсткий
    let k = opts.scale || 1;
    const lim = 1024 / Math.max(w, h);
    if (k > lim) k = lim;
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w * k));
    c.height = Math.max(1, Math.round(h * k));
    const g = c.getContext('2d');
    if (k !== 1) g.scale(k, k);
    draw(g, w, h);
    const cw = c.width, ch = c.height;
    finish(g, cw, ch, opts);
    const t = new THREE.CanvasTexture(c);
    tuneTex(t, cw, ch);   // POT → мипмапы, NPOT на WebGL1 → CLAMP без мипмапов
    return t;
  }
  function drawText(g, txt, cx, y, size, color, spacing) {
    g.font = 'bold ' + size + 'px "Georgia", "Times New Roman", serif';
    g.textBaseline = 'middle';
    let total = 0;
    for (const ch of txt) total += g.measureText(ch).width + spacing;
    total -= spacing;
    let x = cx - total / 2;
    g.fillStyle = color;
    for (const ch of txt) { g.fillText(ch, x, y); x += g.measureText(ch).width + spacing; }
  }
  function fitText(g, txt, maxW, start, spacing) {
    let fs = start;
    for (;;) {
      g.font = 'bold ' + fs + 'px "Georgia", "Times New Roman", serif';
      let total = 0;
      for (const ch of txt) total += g.measureText(ch).width + spacing;
      total -= spacing;
      if (total <= maxW || fs <= 7) return fs;
      fs--;
    }
  }
  function veins(g, x0, y0, s, rgb, n, a, len) {
    g.lineWidth = 1;
    for (let i = 0; i < n; i++) {
      let x = x0 + rr(0, s), y = y0 + rr(0, s);
      g.strokeStyle = 'rgba(' + rgb + ',' + rr(a * 0.35, a).toFixed(2) + ')';
      g.beginPath(); g.moveTo(x, y);
      for (let k = 0; k < (len || 6); k++) {
        x += rr(-s * 0.14, s * 0.14); y += rr(s * 0.03, s * 0.16);
        g.lineTo(x, y);
      }
      g.stroke();
    }
  }


  /* Ветвящаяся прожилка: неровный живой ход + тонкие ответвления. */
  function veinTree(g, x, y, rgb, alpha, width, steps, spread, branch) {
    const pts = [[x, y]];
    let a = rr(0, 6.2832);
    for (let k = 0; k < steps; k++) {
      a += rr(-0.7, 0.7);
      x += Math.cos(a) * spread; y += Math.sin(a) * spread;
      pts.push([x, y]);
    }
    g.beginPath(); g.moveTo(pts[0][0], pts[0][1]);
    for (let k = 1; k < pts.length; k++) g.lineTo(pts[k][0], pts[k][1]);
    g.lineWidth = width;
    g.strokeStyle = 'rgba(' + rgb + ',' + alpha.toFixed(3) + ')';
    g.stroke();
    if (branch && rnd() < branch) {
      const i = 1 + Math.floor(rnd() * (pts.length - 2));
      const q = pts[i];
      veinTree(g, q[0], q[1], rgb, alpha * 0.72, Math.max(1, width * 0.6),
        Math.max(2, steps >> 1), spread * 0.92, 0);
    }
  }
  /* Мраморная масса: облака и прожилки в два масштаба. */
  function marbleField(g, w, h, o) {
    for (let i = 0; i < o.clouds; i++)
      blob(g, rr(0, w), rr(0, h), rr(o.cloudR[0], o.cloudR[1]),
        i % 2 ? o.hi : o.lo, rr(o.cloudA[0], o.cloudA[1]));
    const vs = o.veins || [];
    for (let j = 0; j < vs.length; j++) {
      const v = vs[j];
      for (let i = 0; i < v.n; i++)
        veinTree(g, rr(0, w), rr(0, h), v.rgb, rr(v.a * 0.35, v.a),
          v.w * rr(0.7, 1.3), v.steps, v.spread, v.branch || 0);
    }
  }
  /* Пористость камня: мелкие углубления, кучками и вразброс. */
  function pores(g, ox, oy, ww, hh, n, rgb, a) {
    for (let i = 0; i < n; i++) {
      const x = ox + rr(0, ww), y = oy + rr(0, hh);
      const sz = rnd() < 0.85 ? 1 : 2;
      g.fillStyle = 'rgba(' + rgb + ',' + rr(0.1, a).toFixed(2) + ')';
      g.fillRect(x | 0, y | 0, sz, sz);
      if (rnd() < 0.28) g.fillRect((x + 1) | 0, (y + 1) | 0, 1, 1);
    }
  }

  /* ================== ПОЛ: мрамор в шахматку ================== */
  TEX.floor = mk(1024, 1024, function (g, w, h) {
    g.fillStyle = '#bda27d'; g.fillRect(0, 0, w, h);
    const T = 512;
    for (let ty = 0; ty < 2; ty++) {
      for (let tx = 0; tx < 2; tx++) {
        const x0 = tx * T, y0 = ty * T;
        const light = (tx + ty) % 2 === 0;
        g.save();
        g.beginPath(); g.rect(x0, y0, T, T); g.clip();
        g.translate(x0, y0);

        g.fillStyle = light ? '#ecd8b0' : '#91714c';
        g.fillRect(0, 0, T, T);

        marbleField(g, T, T, {
          clouds: 30, cloudR: [36, 200], cloudA: [0.06, 0.22],
          hi: light ? '255,247,222' : '196,168,130',
          lo: light ? '170,138,100' : '76,54,34'
        });
        marbleField(g, T, T, {
          clouds: 0,
          veins: [
            { rgb: '108,84,58', n: 16, a: 0.34, w: 1.6, steps: 24, spread: 10, branch: 0.55 },
            { rgb: '255,250,232', n: 11, a: 0.30, w: 2.2, steps: 14, spread: 13, branch: 0.35 },
            { rgb: '198,148,74', n: 5, a: 0.24, w: 1.5, steps: 18, spread: 12, branch: 0.2 }
          ]
        });

        // полировка: мягкий блик по диагонали
        const gl = g.createLinearGradient(0, 0, T, T);
        gl.addColorStop(0, 'rgba(255,250,234,0.16)');
        gl.addColorStop(0.45, 'rgba(255,250,234,0.03)');
        gl.addColorStop(1, 'rgba(40,26,12,0.10)');
        g.fillStyle = gl; g.fillRect(0, 0, T, T);

        // фаска плиты
        g.fillStyle = 'rgba(255,246,220,0.35)'; g.fillRect(0, 0, T, 3);
        g.fillStyle = 'rgba(255,246,220,0.18)'; g.fillRect(0, 0, 3, T);
        g.fillStyle = 'rgba(52,36,20,0.4)'; g.fillRect(0, T - 4, T, 4);
        g.fillStyle = 'rgba(52,36,20,0.25)'; g.fillRect(T - 4, 0, 4, T);

        // латунная инкрустация по краю плиты
        g.strokeStyle = 'rgba(186,138,58,0.5)'; g.lineWidth = 3;
        g.strokeRect(12, 12, T - 24, T - 24);
        g.strokeStyle = 'rgba(255,220,150,0.28)'; g.lineWidth = 1;
        g.strokeRect(15, 15, T - 30, T - 30);

        // редкие тонкие трещины
        g.strokeStyle = 'rgba(58,40,22,0.35)'; g.lineWidth = 1;
        for (let i = 0; i < 4; i++) {
          let x = rr(0, T), y = rr(0, T);
          g.beginPath(); g.moveTo(x, y);
          for (let k = 0; k < 7; k++) { x += rr(-12, 12); y += rr(-6, 18); g.lineTo(x, y); }
          g.stroke();
        }
        pores(g, 0, 0, T, T, 2200, '74,54,34', 0.16);
        specks(g, T, T, 900, '255,248,228', 0.12, 1);
        g.restore();
      }
    }
    // швы между плитами
    g.strokeStyle = 'rgba(42,30,18,0.85)'; g.lineWidth = 7;
    g.beginPath();
    g.moveTo(0, 3); g.lineTo(w, 3); g.moveTo(0, 515); g.lineTo(w, 515);
    g.moveTo(3, 0); g.lineTo(3, h); g.moveTo(515, 0); g.lineTo(515, h);
    g.stroke();
    g.strokeStyle = 'rgba(255,240,208,0.12)'; g.lineWidth = 2;
    g.beginPath(); g.moveTo(0, 9); g.lineTo(w, 9); g.moveTo(9, 0); g.lineTo(9, h); g.stroke();
  }, { levels: 30, sat: 1.16, grade: { contrast: 1.12, sat: 1.08 }, grain: 0.028, scale: 3 });

  /* ================== СТЕНА: тёплый известняк ================== */
  /* ровная регулярная кладка: одинаковые блоки, тонкие швы, без случайных
     пятен — узор стыкуется сам с собой при повторе и не «плывёт» на стыках */
  TEX.wall = mk(512, 512, function (g, w, h) {
    const BW = 128, BH = 64, J = 2;
    g.fillStyle = '#a98c62'; g.fillRect(0, 0, w, h);       // неглубокий шов
    const tones = ['#f0ddb4', '#e6d0a2', '#f4e6c6', '#ddc796', '#ecd6ac',
      '#e2ca9a', '#f1e0ba', '#e8d2a6'];
    for (let row = 0; row < h / BH; row++) {
      for (let col = 0; col < w / BW; col++) {
        const x = col * BW, y = row * BH;
        const tone = tones[(row * 3 + col * 5) % tones.length];
        g.fillStyle = tone; g.fillRect(x, y, BW - J, BH - J);
        g.save();
        g.beginPath(); g.rect(x, y, BW - J, BH - J); g.clip();

        // мягкая волна тона внутри блока
        for (let i = 0; i < 3; i++) {
          blob(g, x + rr(12, BW - 12), y + rr(8, BH - 8), rr(22, 64),
            i % 2 ? '255,246,222' : '172,142,100', rr(0.05, 0.12));
        }
        // тонкие прожилки известняка
        for (let i = 0; i < 2; i++) {
          let vx = x + rr(0, BW), vy = y + rr(0, BH);
          g.strokeStyle = 'rgba(150,120,82,' + rr(0.10, 0.22).toFixed(2) + ')';
          g.lineWidth = 1;
          g.beginPath(); g.moveTo(vx, vy);
          for (let k = 0; k < 4; k++) {
            vx += rr(-10, 10); vy += rr(4, 9); g.lineTo(vx, vy);
          }
          g.stroke();
        }
        // пористость
        pores(g, x, y, BW - J, BH - J, 150, '132,104,68', 0.20);
        pores(g, x, y, BW - J, BH - J, 60, '255,248,226', 0.16);

        // фаска блока: свет сверху-слева, тень снизу-справа
        g.fillStyle = 'rgba(255,250,230,0.34)';
        g.fillRect(x, y, BW - J, 2); g.fillRect(x, y, 2, BH - J);
        g.fillStyle = 'rgba(108,82,52,0.22)';
        g.fillRect(x, y + BH - J - 2, BW - J, 2);
        g.fillRect(x + BW - J - 2, y, 2, BH - J);
        g.restore();
      }
    }
  }, { levels: 36, sat: 1.08, grade: { contrast: 1.08, sat: 1.06 }, grain: 0.018, scale: 4 });

  /* ================== ФРИЗ: золотая лента с розетками ================== */
  /* один мотив на 0.45 м: медальон с лепестками между двумя триглифами */
  TEX.frieze = mk(256, 128, function (g, w, h) {
    const gr = g.createLinearGradient(0, 0, 0, h);
    gr.addColorStop(0, '#8a6316');
    gr.addColorStop(0.14, '#d3a034');
    gr.addColorStop(0.34, '#f6d992');
    gr.addColorStop(0.5, '#e0ad44');
    gr.addColorStop(0.68, '#f8e0a0');
    gr.addColorStop(0.86, '#b5842a');
    gr.addColorStop(1, '#6b4a11');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);

    // верхняя и нижняя полки
    g.fillStyle = 'rgba(94,66,16,0.55)';
    g.fillRect(0, 5, w, 4); g.fillRect(0, h - 9, w, 4);
    g.fillStyle = 'rgba(255,244,198,0.45)';
    g.fillRect(0, 9, w, 2); g.fillRect(0, h - 11, w, 2);

    // повтор: триглиф по краю клетки, розетка в центре
    for (let cx = 0; cx <= w; cx += 128) {
      // триглиф
      g.fillStyle = 'rgba(88,60,12,0.50)'; g.fillRect(cx - 5, 12, 10, h - 24);
      g.fillStyle = 'rgba(255,240,190,0.35)'; g.fillRect(cx - 3, 12, 3, h - 24);
      g.fillStyle = 'rgba(255,236,176,0.55)';
      for (let y = 18; y < h - 12; y += 9) g.fillRect(cx - 2, y, 4, 3);
    }
    for (let cx = 64; cx < w; cx += 128) {
      // тёмное поле медальона
      g.fillStyle = 'rgba(84,56,10,0.22)';
      g.beginPath(); g.arc(cx, h / 2, 24, 0, 6.2832); g.fill();
      // 8 лепестков
      for (let k = 0; k < 8; k++) {
        const a = k * Math.PI / 4;
        g.fillStyle = 'rgba(255,238,180,0.85)';
        g.beginPath();
        g.ellipse(cx + Math.cos(a) * 15, h / 2 + Math.sin(a) * 15, 9, 4.6, a, 0, 6.2832);
        g.fill();
        g.strokeStyle = 'rgba(96,66,16,0.35)'; g.lineWidth = 1; g.stroke();
      }
      // сердцевина
      g.fillStyle = '#f8e3a6';
      g.beginPath(); g.arc(cx, h / 2, 7, 0, 6.2832); g.fill();
      g.fillStyle = 'rgba(104,72,18,0.55)';
      g.beginPath(); g.arc(cx, h / 2, 3.2, 0, 6.2832); g.fill();
    }
    // жемчужные точки по верху и низу — ровный шаг
    for (let x = 8; x < w; x += 16) {
      g.fillStyle = 'rgba(255,246,208,0.55)';
      g.beginPath(); g.arc(x, 3, 2.0, 0, 6.2832); g.fill();
      g.beginPath(); g.arc(x, h - 3, 2.0, 0, 6.2832); g.fill();
    }
    scuffs(g, w, h, 14, '88,60,12', 0.20);
  }, { levels: 32, sat: 1.14, grade: { contrast: 1.10, sat: 1.08 }, grain: 0.02, scale: 3 });

  /* ================== ЦОКОЛЬ: зелёный мрамор ================== */
  TEX.dado = mk(512, 512, function (g, w, h) {
    g.fillStyle = '#62996f'; g.fillRect(0, 0, w, h);
    marbleField(g, w, h, {
      clouds: 34, cloudR: [30, 170], cloudA: [0.07, 0.24],
      hi: '150,200,152', lo: '26,56,38'
    });
    // белые прожилки verde antico
    for (let i = 0; i < 26; i++)
      veinTree(g, rr(0, w), rr(0, h), '214,238,210', rr(0.2, 0.5), rr(1, 2.4), 18, 8, 0.5);
    for (let i = 0; i < 14; i++)
      veinTree(g, rr(0, w), rr(0, h), '10,24,16', rr(0.2, 0.42), rr(1, 2), 14, 9, 0.25);
    for (let i = 0; i < 6; i++)
      veinTree(g, rr(0, w), rr(0, h), '214,186,110', rr(0.14, 0.26), 1.4, 16, 10, 0.2);

    // филёнки: две по вертикали, шаг 256 px
    for (let px = 0; px < w; px += 256) {
      const panel = function (yy) {
        const hh = 196;
        g.fillStyle = 'rgba(8,20,12,0.55)';
        g.fillRect(px + 28, yy + 28, 200, hh);
        g.fillStyle = 'rgba(120,168,124,0.16)';
        g.fillRect(px + 34, yy + 34, 188, hh - 12);
        g.strokeStyle = 'rgba(6,16,10,0.85)'; g.lineWidth = 7;
        g.strokeRect(px + 26, yy + 26, 204, hh + 4);
        g.strokeStyle = 'rgba(160,200,158,0.3)'; g.lineWidth = 2;
        g.strokeRect(px + 32, yy + 32, 192, hh - 8);
        g.strokeStyle = 'rgba(224,190,110,0.55)'; g.lineWidth = 1;
        g.strokeRect(px + 20, yy + 20, 216, hh + 16);
        g.strokeRect(px + 26, yy + 26, 204, hh + 4);
      };
      panel(26);
      panel(282);
      // золотая жилка по центру простенка
      g.fillStyle = 'rgba(214,176,96,0.5)'; g.fillRect(px + 250, 0, 4, h);
      g.fillStyle = 'rgba(255,232,168,0.22)'; g.fillRect(px + 251, 0, 1, h);
    }
    pores(g, 0, 0, w, h, 1500, '8,18,12', 0.28);
    specks(g, w, h, 700, '190,220,186', 0.12, 1);
  }, { levels: 32, sat: 1.16, grade: { contrast: 1.12, sat: 1.12, lift: 0.06 }, grain: 0.028, scale: 4 });

  /* ================== ПОТОЛОК: гладкая штукатурка ================== */
  TEX.ceil = mk(256, 256, function (g, w, h) {
    // гладкий штукатурный свод: ни кессонов, ни рамок, ни квадратов.
    // Текстура тайлится, поэтому фон ровный, а пятна рисуются с переносом
    // через край — стыков не видно.
    g.fillStyle = '#dcc99e'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 26; i++) {
      const px = rr(0, w), py = rr(0, h), rad = rr(22, 96);
      const col = i % 2 ? '246,237,212' : '198,176,136', al = rr(0.05, 0.13);
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) blob(g, px + dx * w, py + dy * h, rad, col, al);
    }
    // длинные штукатурные волокна — только мягкие мазки
    for (let i = 0; i < 12; i++) {
      g.strokeStyle = 'rgba(' + (i % 2 ? '252,245,224' : '188,166,124') + ',' + rr(0.04, 0.09).toFixed(2) + ')';
      g.lineWidth = rr(3, 9);
      const y = rr(0, h), x0 = rr(-40, w * 0.3);
      g.beginPath(); g.moveTo(x0, y);
      g.bezierCurveTo(x0 + w * 0.3, y + rr(-10, 10), x0 + w * 0.55, y + rr(-10, 10), x0 + w * 0.85, y + rr(-6, 6));
      g.stroke();
    }
    specks(g, w, h, 900, '122,102,70', 0.14, 2);
  }, { levels: 28, sat: 1.08, grade: { contrast: 1.06, sat: 1.02 }, grain: 0.01, scale: 3 });

  /* ================== ПОЗОЛОТА ================== */
  TEX.gold = mk(256, 128, function (g, w, h) {
    const gr = g.createLinearGradient(0, 0, 0, h);
    gr.addColorStop(0, '#7a5410');
    gr.addColorStop(0.12, '#c9972e');
    gr.addColorStop(0.28, '#f4d488');
    gr.addColorStop(0.44, '#d8a63c');
    gr.addColorStop(0.6, '#f7dc96');
    gr.addColorStop(0.78, '#b07f22');
    gr.addColorStop(1, '#5f420e');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    // акант: завитки
    g.strokeStyle = 'rgba(255,236,170,0.55)'; g.lineWidth = 2;
    for (let x = 8; x < w; x += 34) {
      g.beginPath();
      g.arc(x, h * 0.38, 9, Math.PI * 0.15, Math.PI * 1.35);
      g.stroke();
      g.beginPath();
      g.arc(x + 17, h * 0.72, 8, Math.PI * 1.15, Math.PI * 2.35);
      g.stroke();
    }
    // жемчужник
    for (let x = 6; x < w; x += 17) {
      g.fillStyle = 'rgba(255,244,196,0.65)';
      g.beginPath(); g.arc(x, h * 0.16, 2.6, 0, 6.2832); g.fill();
      g.fillStyle = 'rgba(96,68,14,0.5)';
      g.beginPath(); g.arc(x + 8, h * 0.88, 2.2, 0, 6.2832); g.fill();
    }
    // патина в углублениях
    g.strokeStyle = 'rgba(90,62,12,0.35)'; g.lineWidth = 1;
    for (let i = 0; i < 40; i++) {
      const x = rr(0, w), y = rr(0, h);
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + rr(-6, 6), y + rr(-3, 3)); g.stroke();
    }
    scuffs(g, w, h, 30, '84,58,12', 0.28);
    specks(g, w, h, 500, '86,60,14', 0.24, 2);
    specks(g, w, h, 300, '255,244,198', 0.24, 1);
  }, { levels: 28, sat: 1.14, grade: { contrast: 1.18, sat: 1.10 }, grain: 0.015, scale: 3 });

  /* ================== РАМЫ ==================
     Отдельная позолота для багетов: ровное тёплое золото с тонкой
     полировкой и лёгкой патиной. Прежняя текстура с крупными завитками
     и вертикальным градиентом на узких брусках читалась как полосы. */
  TEX.frame = mk(128, 128, function (g, w, h) {
    const gr = g.createLinearGradient(0, 0, w, h);
    gr.addColorStop(0, '#c39a44');
    gr.addColorStop(0.30, '#e6c479');
    gr.addColorStop(0.55, '#d3a94f');
    gr.addColorStop(0.78, '#eed392');
    gr.addColorStop(1, '#bd923c');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    // полировка: тонкие продольные штрихи
    for (let i = 0; i < 90; i++) {
      const x = rr(0, w), y = rr(0, h), l = rr(10, 60);
      g.strokeStyle = i % 3 ? 'rgba(255,242,198,0.09)' : 'rgba(92,66,18,0.10)';
      g.lineWidth = rr(0.6, 1.6);
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + rr(-2, 2), y + l); g.stroke();
    }
    // патина в редких точках
    specks(g, w, h, 40, '72,50,12', 0.10, 1.5);
    specks(g, w, h, 26, '255,246,206', 0.12, 1.2);
  }, { levels: 32, sat: 1.06, grade: { contrast: 1.04, sat: 1.02 }, grain: 0.012, scale: 2 });

  /* ================== КОЛОННА: каннелюры ================== */
  TEX.column = mk(512, 512, function (g, w, h) {
    // мраморная основа
    g.fillStyle = '#e2cea8'; g.fillRect(0, 0, w, h);
    marbleField(g, w, h, {
      clouds: 26, cloudR: [24, 120], cloudA: [0.06, 0.18],
      hi: '255,246,222', lo: '176,152,116'
    });
    for (let i = 0; i < 12; i++)
      veinTree(g, rr(0, w), rr(0, h), '150,124,92', rr(0.14, 0.3), 1.4, 16, 9, 0.3);
    for (let i = 0; i < 8; i++)
      veinTree(g, rr(0, w), rr(0, h), '255,250,234', rr(0.16, 0.3), 1.6, 12, 10, 0.2);

    // каннелюры: 16 желобов с цилиндрическим освещением
    const N = 16;
    for (let x = 0; x < w; x++) {
      const phase = (x / w) * N;
      const v = 0.5 + 0.5 * Math.cos(phase * 6.2832);
      const slope = -Math.sin(phase * 6.2832);
      const shade = 0.30 + v * 0.62;
      const rim = Math.max(0, slope) * 0.55;
      g.fillStyle = 'rgba(' + Math.round(58 + shade * 168) + ',' +
        Math.round(44 + shade * 156) + ',' + Math.round(28 + shade * 132) + ',0.42)';
      g.fillRect(x, 0, 1, h);
      if (rim > 0.12) {
        g.fillStyle = 'rgba(255,248,226,' + (rim * 0.30).toFixed(3) + ')';
        g.fillRect(x, 0, 1, h);
      }
      if (v > 0.985) { g.fillStyle = 'rgba(60,42,24,0.35)'; g.fillRect(x, 0, 1, h); }
    }
    // тёплая патина книзу и лёгкая копоть сверху
    let gr = g.createLinearGradient(0, h * 0.72, 0, h);
    gr.addColorStop(0, 'rgba(136,96,44,0)'); gr.addColorStop(1, 'rgba(136,96,44,0.32)');
    g.fillStyle = gr; g.fillRect(0, h * 0.72, w, h * 0.28);
    gr = g.createLinearGradient(0, 0, 0, h * 0.16);
    gr.addColorStop(0, 'rgba(70,52,30,0.2)'); gr.addColorStop(1, 'rgba(70,52,30,0)');
    g.fillStyle = gr; g.fillRect(0, 0, w, h * 0.16);
    pores(g, 0, 0, w, h, 900, '150,124,90', 0.16);
  }, { levels: 28, sat: 1.14, grade: { contrast: 1.12, sat: 1.10 }, grain: 0.03, scale: 4 });

  /* ================== КАМЕНЬ ПЬЕДЕСТАЛОВ ================== */
  TEX.stone = mk(256, 256, function (g, w, h) {
    g.fillStyle = '#8f7a5c'; g.fillRect(0, 0, w, h);
    // гранит: крупные пятна + плотная крошка
    for (let i = 0; i < 40; i++)
      blob(g, rr(0, w), rr(0, h), rr(10, 70),
        i % 3 === 0 ? '156,140,114' : i % 3 === 1 ? '78,64,46' : '120,96,66', rr(0.08, 0.24));
    for (let i = 0; i < 9; i++)
      veinTree(g, rr(0, w), rr(0, h), '196,182,156', rr(0.1, 0.2), rr(1, 2), 12, 7, 0.25);
    // крошка: тёмная, светлая, тёплая
    pores(g, 0, 0, w, h, 2600, '58,48,34', 0.3);
    pores(g, 0, 0, w, h, 1400, '214,202,176', 0.26);
    pores(g, 0, 0, w, h, 700, '176,132,80', 0.22);
    // скол и потёртости
    scuffs(g, w, h, 18, '58,46,30', 0.28);
    scuffs(g, w, h, 10, '226,214,188', 0.2);
    specks(g, w, h, 300, '250,242,220', 0.16, 1);
  }, { levels: 28, sat: 1.14, grade: { contrast: 1.16, sat: 1.10 }, grain: 0.03, scale: 3 });

  /* ================== МРАМОР СТАТУЙ ================== */
  TEX.statue = mk(512, 512, function (g, w, h) {
    g.fillStyle = '#dcc9a8'; g.fillRect(0, 0, w, h);
    // тёплые и холодные пятна камня
    for (let i = 0; i < 34; i++)
      blob(g, rr(0, w), rr(0, h), rr(20, 130), i % 2 ? '255,250,232' : '176,158,128', rr(0.09, 0.26));
    for (let i = 0; i < 22; i++)
      blob(g, rr(0, w), rr(0, h), rr(24, 120), '214,168,110', rr(0.07, 0.2));
    for (let i = 0; i < 16; i++)
      blob(g, rr(0, w), rr(0, h), rr(30, 120), '132,140,146', rr(0.06, 0.16));
    // прожилки: тонкие, как в карраре
    for (let i = 0; i < 16; i++)
      veinTree(g, rr(0, w), rr(0, h), '172,158,134', rr(0.1, 0.24), rr(1, 2), 18, 12, 0.35);
    for (let i = 0; i < 10; i++)
      veinTree(g, rr(0, w), rr(0, h), '255,252,240', rr(0.14, 0.3), rr(1, 2), 12, 14, 0.2);
    // следы резца и сколы
    g.lineWidth = 1;
    for (let i = 0; i < 60; i++) {
      const x = rr(0, w), y = rr(0, h);
      g.strokeStyle = 'rgba(184,166,138,' + rr(0.08, 0.24).toFixed(2) + ')';
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + rr(-14, 14), y + rr(-6, 6)); g.stroke();
    }
    // крупные затенённые залысины — объём без геометрии
    for (let i = 0; i < 12; i++)
      blob(g, rr(0, w), rr(0, h), rr(40, 130), '118,104,84', rr(0.07, 0.17));
    for (let i = 0; i < 8; i++)
      blob(g, rr(0, w), rr(0, h), rr(30, 100), '236,206,158', rr(0.05, 0.12));
    // глубокая мраморная крошка: даёт «сахар» под Nearest-фильтром
    pores(g, 0, 0, w, h, 3400, '148,132,108', 0.30);
    pores(g, 0, 0, w, h, 1500, '255,252,240', 0.22);
    for (let i = 0; i < 7; i++)
      blob(g, rr(0, w), rr(0, h), rr(24, 70), '116,104,84', rr(0.06, 0.13));
    specks(g, w, h, 400, '255,252,244', 0.14, 1);
  }, { levels: 30, sat: 1.18, grade: { contrast: 1.20, sat: 1.10, lift: -0.04 }, grain: 0.03, scale: 3 });

  /* ================== БРОНЗА ================== */
  TEX.bronze = mk(256, 256, function (g, w, h) {
    g.fillStyle = '#6b5327'; g.fillRect(0, 0, w, h);
    // литая поверхность: вертикальные потёки и удары
    for (let i = 0; i < 190; i++) {
      const x = rr(0, w), y = rr(0, h), l = rr(10, 70);
      const gr = g.createLinearGradient(x, 0, x + 3, 0);
      gr.addColorStop(0, 'rgba(30,22,8,0.10)');
      gr.addColorStop(0.5, 'rgba(214,176,94,' + rr(0.04, 0.14).toFixed(2) + ')');
      gr.addColorStop(1, 'rgba(30,22,8,0.10)');
      g.fillStyle = gr; g.fillRect(x, y, rr(2, 6), l);
    }
    // патина в углублениях
    for (let i = 0; i < 34; i++)
      blob(g, rr(0, w), rr(0, h), rr(12, 60), '74,132,102', rr(0.06, 0.2));
    for (let i = 0; i < 12; i++)
      blob(g, rr(0, w), rr(0, h), rr(20, 70), '52,104,94', rr(0.05, 0.14));
    // тёмные раковины и светлые блики
    for (let i = 0; i < 26; i++)
      blob(g, rr(0, w), rr(0, h), rr(3, 16), '28,22,10', rr(0.15, 0.4));
    for (let i = 0; i < 18; i++)
      blob(g, rr(0, w), rr(0, h), rr(4, 20), '242,204,120', rr(0.08, 0.24));
    specks(g, w, h, 900, '240,198,116', 0.18, 1);
    specks(g, w, h, 600, '34,26,12', 0.2, 2);
  }, { levels: 30, sat: 1.12, grade: { contrast: 1.14, sat: 1.08 }, grain: 0.03, scale: 3 });

  /* ================== ДЕРЕВО ================== */
  TEX.wood = mk(256, 256, function (g, w, h) {
    g.fillStyle = '#6a4226'; g.fillRect(0, 0, w, h);
    // слои: тёмные и светлые волокна
    for (let i = 0; i < 200; i++) {
      const y = rr(0, h);
      const c = i % 5 === 0 ? '176,122,70' : i % 5 === 1 ? '52,30,16' :
        i % 5 === 2 ? '128,84,46' : '94,58,32';
      g.fillStyle = 'rgba(' + c + ',' + rr(0.1, 0.34).toFixed(2) + ')';
      g.fillRect(0, y, w, rr(1, 4));
    }
    // длинные волокна с изгибом
    for (let i = 0; i < 46; i++) {
      let x = rr(-20, 0), y = rr(0, h);
      g.strokeStyle = 'rgba(' + (i % 3 ? '150,104,60' : '34,20,10') + ',' + rr(0.12, 0.34).toFixed(2) + ')';
      g.lineWidth = rr(1, 2);
      g.beginPath(); g.moveTo(x, y);
      for (let k = 0; k < 8; k++) { x += rr(20, 42); y += Math.sin(x * 0.05) * 2 + rr(-2, 2); g.lineTo(x, y); }
      g.stroke();
    }
    // сучки с годовыми кольцами
    for (let i = 0; i < 3; i++) {
      const cx = rr(20, w - 20), cy = rr(20, h - 20);
      for (let k = 0; k < 6; k++) {
        g.strokeStyle = 'rgba(' + (k % 2 ? '42,24,12' : '152,104,58') + ',' + (0.4 - k * 0.05).toFixed(2) + ')';
        g.lineWidth = 1.4;
        g.beginPath(); g.ellipse(cx, cy, 2 + k * 3.4, 1.5 + k * 2.6, 0.4, 0, 6.2832); g.stroke();
      }
    }
    // лак: широкие блики
    for (let i = 0; i < 5; i++) {
      const y = rr(0, h);
      const lg = g.createLinearGradient(0, y, 0, y + 40);
      lg.addColorStop(0, 'rgba(255,214,164,0)');
      lg.addColorStop(0.5, 'rgba(255,214,164,0.14)');
      lg.addColorStop(1, 'rgba(255,214,164,0)');
      g.fillStyle = lg; g.fillRect(0, y, w, 40);
    }
    pores(g, 0, 0, w, h, 500, '26,14,6', 0.3);
  }, { levels: 30, sat: 1.18, grade: { contrast: 1.12, sat: 1.10 }, grain: 0.028, scale: 3 });

  /* ================== КОВЁР ================== */
  TEX.carpet = mk(256, 256, function (g, w, h) {
    g.fillStyle = '#9c2230'; g.fillRect(0, 0, w, h);
    // ровный ворс: только мелкая фактура, без крупных тёмных клякс
    for (let i = 0; i < 18; i++) blob(g, rr(0, w), rr(0, h), rr(8, 20), i % 2 ? '172,46,56' : '140,32,44', 0.05);
    // тканый ромбовидный узор
    g.strokeStyle = 'rgba(206,158,74,0.22)'; g.lineWidth = 1;
    for (let y = -24; y < h + 24; y += 32) {
      for (let x = -24; x < w + 24; x += 32) {
        g.beginPath(); g.moveTo(x, y + 16); g.lineTo(x + 16, y); g.lineTo(x + 32, y + 16); g.lineTo(x + 16, y + 32); g.closePath(); g.stroke();
        g.fillStyle = 'rgba(196,52,60,0.25)';
        g.beginPath(); g.arc(x + 16, y + 16, 3, 0, 6.2832); g.fill();
      }
    }
    // широкая кайма с золотым ключом
    for (const x0 of [0, w - 30]) {
      g.fillStyle = '#b8933c'; g.fillRect(x0, 0, 30, h);
      g.fillStyle = '#e0bb64'; g.fillRect(x0 + 4, 0, 22, h);
      g.fillStyle = '#7a1520';
      for (let y = 0; y < h; y += 20) {
        g.fillRect(x0 + 8, y + 4, 14, 10);
        g.fillRect(x0 + 14, y + 12, 2, 8);
      }
      g.fillStyle = 'rgba(250,226,168,0.5)'; g.fillRect(x0 + 2, 0, 2, h);
      g.fillStyle = 'rgba(40,6,10,0.5)'; g.fillRect(x0 + 28, 0, 2, h);
    }
    // ворс и потёртости
    specks(g, w, h, 2200, '58,14,20', 0.07, 2);
    specks(g, w, h, 900, '190,150,110', 0.06, 1);
  }, { levels: 28, sat: 1.08, grade: { contrast: 1.14, sat: 1.04 }, grain: 0.018, scale: 3 });

  /* ================== МОЗАИЧНЫЙ БОРДЮР ПОЛА ================== */
  TEX.mosaic = mk(128, 128, function (g, w, h) {
    g.fillStyle = '#241d16'; g.fillRect(0, 0, w, h);
    marbleField(g, w, h, {
      clouds: 10, cloudR: [10, 42], cloudA: [0.06, 0.16],
      hi: '126,116,76', lo: '10,12,9'
    });
    // золотые полосы по краям — идут вдоль зала
    for (const x0 of [3, w - 13]) {
      g.fillStyle = 'rgba(146,112,50,0.92)'; g.fillRect(x0, 0, 10, h);
      g.fillStyle = 'rgba(228,192,112,0.96)'; g.fillRect(x0 + 2, 0, 6, h);
      g.fillStyle = 'rgba(255,234,172,0.55)'; g.fillRect(x0 + 2, 0, 2, h);
      g.fillStyle = 'rgba(66,46,16,0.6)'; g.fillRect(x0 + 8, 0, 2, h);
    }
    // цепочка ромбов с рубиновой вставкой — повторяется без стыков
    for (let i = 0; i < 2; i++) {
      const cy = 32 + i * 64, cx = w / 2;
      g.strokeStyle = 'rgba(216,178,98,0.94)'; g.lineWidth = 3;
      g.beginPath(); g.moveTo(cx, cy - 20); g.lineTo(cx + 17, cy);
      g.lineTo(cx, cy + 20); g.lineTo(cx - 17, cy); g.closePath(); g.stroke();
      g.fillStyle = 'rgba(122,26,34,0.9)';
      g.beginPath(); g.arc(cx, cy, 5, 0, 6.2832); g.fill();
      g.fillStyle = 'rgba(244,210,136,0.95)';
      g.beginPath(); g.arc(cx, cy, 2, 0, 6.2832); g.fill();
      g.fillStyle = 'rgba(232,200,132,0.8)';
      g.beginPath(); g.arc(cx, cy + 32, 2.2, 0, 6.2832); g.fill();
    }
    specks(g, w, h, 170, '255,238,184', 0.08, 1);
    pores(g, 0, 0, w, h, 90, '10,8,6', 0.25);
  }, { levels: 28, sat: 1.10, grain: 0.015, scale: 4 });

  /* ================== СВЕТОВОЙ СТОЛБ ================== */
  TEX.skylight = mk(256, 256, function (g, w, h) {
    // ровное небо за стеклом: ни переплёта, ни клеток
    const gr = g.createLinearGradient(0, 0, 0, h);
    gr.addColorStop(0, '#ecf5fd'); gr.addColorStop(0.5, '#d6e7f4'); gr.addColorStop(1, '#bcd4e8');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 16; i++)
      blob(g, rr(0, w), rr(0, h), rr(30, 110), i % 2 ? '255,255,255' : '168,196,218', rr(0.05, 0.18));
    // вытянутые облачные волокна — читаются как глубина неба
    for (let i = 0; i < 9; i++) {
      g.strokeStyle = 'rgba(255,255,255,' + rr(0.06, 0.18).toFixed(2) + ')';
      g.lineWidth = rr(3, 12);
      const y = rr(0, h), x0 = rr(-30, w * 0.4);
      g.beginPath(); g.moveTo(x0, y);
      g.bezierCurveTo(x0 + w * 0.3, y + rr(-14, 14), x0 + w * 0.5, y + rr(-14, 14), x0 + w * 0.8, y + rr(-8, 8));
      g.stroke();
    }
    specks(g, w, h, 220, '190,206,220', 0.10, 2);
  }, { post: false, sat: 1.10 });

  /* ================== ПЛАФОН НА СТЕНЕ ================== */
  TEX.lamp = mk(48, 64, function (g, w, h) {
    const gr = g.createRadialGradient(w / 2, h * 0.4, 1, w / 2, h * 0.4, w * 0.62);
    gr.addColorStop(0, 'rgba(255,254,244,1)');
    gr.addColorStop(0.3, 'rgba(255,240,192,0.98)');
    gr.addColorStop(0.62, 'rgba(255,204,116,0.75)');
    gr.addColorStop(1, 'rgba(226,160,64,0)');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    // латунная чаша
    g.fillStyle = 'rgba(190,146,60,0.9)';
    g.fillRect(2, h - 10, w - 4, 5);
    g.fillStyle = 'rgba(255,230,160,0.8)';
    g.fillRect(2, h - 10, w - 4, 1);
    g.fillStyle = 'rgba(110,76,24,0.7)';
    g.fillRect(2, h - 6, w - 4, 2);
  }, { post: false });

  /* ================== СВЕЧЕНИЕ ================== */
  TEX.glow = mk(64, 64, function (g, w, h) {
    const cx = w / 2, cy = h / 2;
    const gr = g.createRadialGradient(cx, cy, 0, cx, cy, cx);
    gr.addColorStop(0, 'rgba(255,255,255,1)');
    gr.addColorStop(0.28, 'rgba(255,248,228,0.62)');
    gr.addColorStop(0.62, 'rgba(255,230,180,0.16)');
    gr.addColorStop(1, 'rgba(255,220,160,0)');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
  }, { post: false });

  /* ==================================================================
     ХОЛСТЫ. Всемирно известные картины, написанные кодом.
     ================================================================== */
  function varnish(g, w, h, a) {
    const gr = g.createRadialGradient(w / 2, h * 0.45, Math.min(w, h) * 0.22, w / 2, h / 2, Math.max(w, h) * 0.8);
    gr.addColorStop(0, 'rgba(0,0,0,0)');
    gr.addColorStop(0.72, 'rgba(40,26,10,' + (a * 0.45) + ')');
    gr.addColorStop(1, 'rgba(26,16,6,' + (a + 0.12) + ')');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(206,150,60,0.07)';
    g.fillRect(0, 0, w, h);
  }
  function impasto(g, w, h, n, a) {
    for (let i = 0; i < n; i++) {
      const x = rr(0, w), y = rr(0, h), l = rr(2, 8), an = rr(-0.5, 0.5) + (rnd() < 0.5 ? 0 : Math.PI / 2);
      g.strokeStyle = 'rgba(' + (rnd() < 0.52 ? '255,246,222' : '38,26,16') + ',' +
        rr(a * 0.25, a).toFixed(3) + ')';
      g.lineWidth = rnd() < 0.82 ? 1 : 1.7;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(an) * l, y + Math.sin(an) * l); g.stroke();
    }
  }
  function craquelure(g, w, h, n) {
    g.strokeStyle = 'rgba(30,22,12,0.16)'; g.lineWidth = 1;
    for (let i = 0; i < n; i++) {
      let x = rr(0, w), y = rr(0, h);
      g.beginPath(); g.moveTo(x, y);
      for (let k = 0; k < 3; k++) { x += rr(-8, 8); y += rr(-8, 8); g.lineTo(x, y); }
      g.stroke();
    }
  }
  function P(g, x, y, w, h, c) { g.fillStyle = c; g.fillRect(x, y, w, h); }
  function E(g, x, y, rx, ry, c, rot) {
    g.fillStyle = c; g.beginPath(); g.ellipse(x, y, Math.max(0.5, rx), Math.max(0.5, ry), rot || 0, 0, 6.2832); g.fill();
  }
  function POL(g, pts, c) {
    g.fillStyle = c; g.beginPath(); g.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]);
    g.closePath(); g.fill();
  }
  function LN(g, x1, y1, x2, y2, c, wd) {
    g.strokeStyle = c; g.lineWidth = wd || 1; g.lineCap = 'round';
    g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke();
  }
  function BT(g, x1, y1, cx, cy, x2, y2, c, wd) {
    g.strokeStyle = c; g.lineWidth = wd || 1; g.lineCap = 'round';
    g.beginPath(); g.moveTo(x1, y1); g.quadraticCurveTo(cx, cy, x2, y2); g.stroke();
  }
  function VG(g, x0, y0, x1, y1, stops) {
    const gr = g.createLinearGradient(x0, y0, x1, y1);
    for (let i = 0; i < stops.length; i++) gr.addColorStop(stops[i][0], stops[i][1]);
    return gr;
  }
  function aged(g, w, h, a) {
    impasto(g, w, h, Math.round(w * h / 150), 0.06);
    craquelure(g, w, h, 34);
    varnish(g, w, h, a === undefined ? 0.42 : a);
  }

  /* --- Леонардо да Винчи. Мона Лиза --- */
  function monaLisa(g, w, h) {
    g.fillStyle = VG(g, 0, 0, 0, h, [[0, '#807a62'], [0.34, '#6a6750'], [0.6, '#493f2c'], [1, '#241c12']]);
    g.fillRect(0, 0, w, h);
    // дальние горы и вода
    POL(g, [[0, h * 0.46], [w * 0.14, h * 0.33], [w * 0.27, h * 0.43], [w * 0.4, h * 0.31],
      [w * 0.53, h * 0.4], [w * 0.68, h * 0.29], [w * 0.84, h * 0.38], [w, h * 0.32],
      [w, h * 0.6], [0, h * 0.6]], '#8d8c74');
    POL(g, [[0, h * 0.5], [w * 0.2, h * 0.41], [w * 0.36, h * 0.49], [w * 0.55, h * 0.39],
      [w * 0.72, h * 0.47], [w * 0.9, h * 0.4], [w, h * 0.45], [w, h * 0.6], [0, h * 0.6]], '#6c725d');
    POL(g, [[0, h * 0.55], [w * 0.3, h * 0.52], [w * 0.62, h * 0.56], [w, h * 0.53],
      [w, h * 0.6], [0, h * 0.62]], '#a9a98c');
    for (let i = 0; i < 12; i++) BT(g, w * rr(0.05, 0.95), h * rr(0.42, 0.56),
      w * rr(0.1, 0.9), h * rr(0.4, 0.55), w * rr(0.05, 0.95), h * rr(0.42, 0.57), 'rgba(214,210,180,0.22)', 1);
    // кресло
    P(g, w * 0.7, h * 0.55, w * 0.2, h * 0.45, '#332414');
    P(g, w * 0.72, h * 0.56, w * 0.05, h * 0.42, '#553f24');
    // платье и плащ
    POL(g, [[w * 0.27, h * 0.52], [w * 0.73, h * 0.52], [w * 0.9, h], [w * 0.1, h]], '#2b2113');
    POL(g, [[w * 0.35, h * 0.52], [w * 0.65, h * 0.52], [w * 0.74, h * 0.95], [w * 0.26, h * 0.95]], '#3d2e1a');
    // рукава
    E(g, w * 0.28, h * 0.73, w * 0.11, h * 0.13, '#332718', -0.2);
    E(g, w * 0.72, h * 0.73, w * 0.11, h * 0.13, '#332718', 0.2);
    // руки
    E(g, w * 0.455, h * 0.84, w * 0.08, h * 0.045, '#c79b70');
    E(g, w * 0.545, h * 0.85, w * 0.08, h * 0.045, '#b98c63');
    // шея и грудь
    P(g, w * 0.455, h * 0.43, w * 0.09, h * 0.1, '#c0946b');
    POL(g, [[w * 0.38, h * 0.51], [w * 0.62, h * 0.51], [w * 0.56, h * 0.6], [w * 0.44, h * 0.6]], '#d2aa80');
    // волосы, лицо
    E(g, w * 0.5, h * 0.3, w * 0.165, h * 0.165, '#241a10');
    E(g, w * 0.34, h * 0.45, w * 0.055, h * 0.16, '#2b1f12', 0.12);
    E(g, w * 0.66, h * 0.45, w * 0.055, h * 0.16, '#2b1f12', -0.12);
    E(g, w * 0.5, h * 0.285, w * 0.108, h * 0.125, '#d3aa80');
    E(g, w * 0.5, h * 0.36, w * 0.075, h * 0.045, '#c79b70');
    // черты лица
    LN(g, w * 0.455, h * 0.255, w * 0.48, h * 0.252, 'rgba(68,48,30,0.8)', 2);
    LN(g, w * 0.52, h * 0.252, w * 0.545, h * 0.255, 'rgba(68,48,30,0.8)', 2);
    E(g, w * 0.468, h * 0.268, w * 0.012, h * 0.008, '#3a2a1a');
    E(g, w * 0.532, h * 0.268, w * 0.012, h * 0.008, '#3a2a1a');
    LN(g, w * 0.5, h * 0.27, w * 0.497, h * 0.315, 'rgba(150,110,76,0.6)', 2);
    LN(g, w * 0.478, h * 0.345, w * 0.522, h * 0.345, 'rgba(118,68,50,0.85)', 2);
    // вуаль
    BT(g, w * 0.36, h * 0.2, w * 0.5, h * 0.13, w * 0.64, h * 0.2, 'rgba(60,44,24,0.5)', 2);
    // дымка
    for (let i = 0; i < 8; i++) blob(g, rr(0, w), rr(0, h), rr(30, 110), '28,20,10', rr(0.04, 0.1));
    aged(g, w, h, 0.55);
  }

  /* --- Ван Гог. Звёздная ночь --- */
  function starry(g, w, h) {
    g.fillStyle = VG(g, 0, 0, 0, h, [[0, '#0f1b3f'], [0.42, '#25437c'], [0.7, '#3b5c95'], [1, '#182a4c']]);
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 11; i++) {
      const cx = rr(w * 0.08, w * 0.94), cy = rr(h * 0.04, h * 0.55), R = rr(w * 0.05, w * 0.15);
      for (let k = 0; k < 5; k++)
        BT(g, cx - R, cy + k * 3, cx + rr(-R, R) * 0.2, cy - R * 0.8,
          cx + R, cy + k * 3, k % 2 ? 'rgba(150,182,232,0.5)' : 'rgba(84,118,186,0.55)', rr(3, 6));
    }
    // звёзды
    for (let i = 0; i < 11; i++) {
      const x = rr(w * 0.06, w * 0.94), y = rr(h * 0.05, h * 0.5), r = rr(w * 0.008, w * 0.018);
      blob(g, x, y, r * 4.4, '246,232,150', 0.3);
      E(g, x, y, r, r, '#f6eaa8');
      E(g, x, y, r * 0.55, r * 0.55, '#fffbe0');
    }
    // луна
    E(g, w * 0.86, h * 0.14, w * 0.045, h * 0.06, '#f2c94c');
    E(g, w * 0.878, h * 0.12, w * 0.04, h * 0.055, '#e8b93c');
    blob(g, w * 0.86, h * 0.14, w * 0.1, '246,214,110', 0.22);
    // холмы и деревня
    POL(g, [[0, h * 0.72], [w * 0.2, h * 0.66], [w * 0.44, h * 0.71], [w * 0.66, h * 0.65],
      [w * 0.86, h * 0.7], [w, h * 0.67], [w, h], [0, h]], '#1b2b45');
    POL(g, [[0, h * 0.8], [w * 0.22, h * 0.74], [w * 0.5, h * 0.79], [w * 0.74, h * 0.73],
      [w, h * 0.78], [w, h], [0, h]], '#16233a');
    for (let i = 0; i < 14; i++) {
      const x = rr(w * 0.06, w * 0.94), y = rr(h * 0.76, h * 0.92), ww = rr(w * 0.03, w * 0.07);
      POL(g, [[x, y], [x + ww / 2, y - h * 0.03], [x + ww, y], [x + ww, y + h * 0.05], [x, y + h * 0.05]], '#101a2c');
      if (i % 3 === 0) P(g, x + ww * 0.3, y + h * 0.01, ww * 0.22, h * 0.02, '#e0b45a');
    }
    // церковь
    POL(g, [[w * 0.46, h * 0.85], [w * 0.48, h * 0.6], [w * 0.505, h * 0.56], [w * 0.52, h * 0.72],
      [w * 0.53, h * 0.85]], '#0d1726');
    // кипарис
    POL(g, [[w * 0.17, h], [w * 0.2, h * 0.82], [w * 0.19, h * 0.64], [w * 0.23, h * 0.45],
      [w * 0.22, h * 0.28], [w * 0.26, h * 0.12], [w * 0.29, h * 0.3], [w * 0.28, h * 0.55],
      [w * 0.32, h * 0.74], [w * 0.3, h]], '#15251a');
    for (let i = 0; i < 26; i++)
      BT(g, w * rr(0.19, 0.29), h * rr(0.1, 0.98), w * rr(0.18, 0.31), h * rr(0.1, 0.98),
        w * rr(0.19, 0.3), h * rr(0.1, 0.98), 'rgba(70,110,64,0.45)', 2);
    // мазки по небу
    for (let i = 0; i < 260; i++) {
      const x = rr(0, w), y = rr(0, h * 0.72), l = rr(4, 14), a = rr(-0.4, 0.4) + Math.PI / 2;
      LN(g, x, y, x + Math.cos(a) * l, y + Math.sin(a) * l, 'rgba(' + (i % 3 ? '120,155,215' : '214,226,246') + ',0.2)', 2);
    }
    aged(g, w, h, 0.3);
  }

  /* --- Мунк. Крик --- */
  function scream(g, w, h) {
    const cols = ['#3b3363', '#5c3f6e', '#8a4358', '#b4463a', '#d46734', '#efa14b', '#f7cb79'];
    for (let i = 0; i < cols.length; i++) {
      const y0 = h * (i / cols.length) * 0.74, y1 = h * ((i + 1) / cols.length) * 0.74;
      g.fillStyle = cols[i];
      g.beginPath(); g.moveTo(0, y0);
      for (let x = 0; x <= w; x += w / 14) g.lineTo(x, y0 + Math.sin(x / w * 7 + i) * h * 0.018);
      g.lineTo(w, y1); g.lineTo(0, y1); g.closePath(); g.fill();
    }
    for (let i = 0; i < 26; i++) {
      const y = h * rr(0.03, 0.6);
      BT(g, rr(-w * 0.1, w * 0.6), y, rr(w * 0.3, w * 0.8), y + rr(-h * 0.1, h * 0.1),
        rr(w * 0.6, w * 1.1), y + rr(-h * 0.03, h * 0.03),
        i % 2 ? 'rgba(246,196,110,0.5)' : 'rgba(170,58,44,0.5)', rr(3, 8));
    }
    // фьорд
    POL(g, [[0, h * 0.66], [w * 0.42, h * 0.6], [w, h * 0.52], [w, h], [0, h]], '#2d4152');
    POL(g, [[0, h * 0.74], [w * 0.4, h * 0.68], [w, h * 0.62], [w, h * 0.82], [0, h * 0.9]], '#3d5a6a');
    for (let i = 0; i < 10; i++) BT(g, 0, h * rr(0.62, 0.8), w * 0.5, h * rr(0.6, 0.76), w, h * rr(0.55, 0.7), 'rgba(150,178,186,0.3)', 2);
    // мост
    POL(g, [[0, h * 0.86], [w, h * 0.55], [w, h * 0.63], [0, h * 0.98]], '#6d4a28');
    POL(g, [[0, h * 0.84], [w, h * 0.53], [w, h * 0.56], [0, h * 0.88]], '#b08b57');
    LN(g, 0, h * 0.84, w, h * 0.53, 'rgba(240,212,160,0.5)', 3);
    for (let i = 1; i < 5; i++) {
      const t = i / 5, x = w * t, y = h * (0.84 - 0.31 * t);
      LN(g, x, y - h * 0.09, x, y + h * 0.06, '#4a2f18', 4);
      E(g, x, y - h * 0.1, w * 0.012, h * 0.02, '#6d4a28');
    }
    // две фигуры вдали
    for (let i = 0; i < 2; i++) {
      const x = w * (0.72 + i * 0.06), y = h * (0.52 + i * 0.015);
      E(g, x, y - h * 0.04, w * 0.012, h * 0.018, '#201c1c');
      P(g, x - w * 0.014, y - h * 0.03, w * 0.028, h * 0.1, '#201c1c');
    }
    // фигура
    P(g, w * 0.35, h * 0.62, w * 0.13, h * 0.36, '#2b2b2b');
    POL(g, [[w * 0.36, h * 0.64], [w * 0.46, h * 0.64], [w * 0.5, h], [w * 0.32, h]], '#232323');
    E(g, w * 0.405, h * 0.56, w * 0.048, h * 0.065, '#d9c49e');
    E(g, w * 0.405, h * 0.55, w * 0.05, h * 0.055, '#e6d3ae');
    // руки у щёк
    E(g, w * 0.36, h * 0.565, w * 0.021, h * 0.045, '#d2b78e', 0.5);
    E(g, w * 0.45, h * 0.565, w * 0.021, h * 0.045, '#d2b78e', -0.5);
    E(g, w * 0.406, h * 0.6, w * 0.018, h * 0.032, '#3a2a26');
    // полосы тревоги
    for (let i = 0; i < 8; i++)
      BT(g, w * rr(0.3, 0.55), h * rr(0.5, 0.9), w * rr(0.2, 0.7), h * rr(0.5, 0.9),
        w * rr(0.3, 0.6), h * rr(0.5, 1), 'rgba(20,18,20,0.18)', 2);
    aged(g, w, h, 0.25);
  }

  /* --- Ван Гог. Подсолнухи --- */
  function sunflowers(g, w, h) {
    g.fillStyle = VG(g, 0, 0, 0, h, [[0, '#e0b53e'], [0.55, '#d6a52e'], [1, '#b8862a']]);
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 90; i++) {
      const x = rr(0, w), y = rr(0, h), l = rr(10, 34);
      LN(g, x, y, x + rr(-8, 8), y + l, 'rgba(' + (i % 2 ? '244,206,90' : '178,128,36') + ',0.22)', rr(3, 6));
    }
    P(g, 0, h * 0.82, w, h * 0.18, '#a9761f');
    P(g, 0, h * 0.82, w, 3, '#e2b84c');
    // стол и ваза
    P(g, w * 0.38, h * 0.64, w * 0.24, h * 0.2, '#c7952f');
    POL(g, [[w * 0.36, h * 0.56], [w * 0.64, h * 0.56], [w * 0.68, h * 0.84], [w * 0.32, h * 0.84]], '#d2a238');
    P(g, w * 0.34, h * 0.63, w * 0.32, h * 0.03, '#8c5f1e');
    P(g, w * 0.34, h * 0.8, w * 0.32, h * 0.04, '#8c5f1e');
    P(g, w * 0.37, h * 0.58, w * 0.05, h * 0.22, 'rgba(250,222,140,0.4)');
    // стебли и листья
    for (let i = 0; i < 13; i++) {
      const x = w * (0.32 + i * 0.03);
      BT(g, x, h * 0.6, x + rr(-14, 14), h * 0.36, w * (0.24 + i * 0.042), h * rr(0.16, 0.36), '#4c6128', 3);
    }
    for (let i = 0; i < 18; i++)
      E(g, rr(w * 0.24, w * 0.76), rr(h * 0.36, h * 0.58), rr(4, 12), rr(2, 6), i % 2 ? '#3f5524' : '#5d7430', rr(0, 3));
    // цветы
    const petals = ['#f6cf52', '#eeb02e', '#f4c23c', '#d98f1c', '#f8dc7a'];
    for (let i = 0; i < 13; i++) {
      const x = w * rr(0.2, 0.8), y = h * rr(0.13, 0.48), R = rr(w * 0.025, w * 0.05);
      for (let k = 0; k < 14; k++) {
        const a = k / 14 * 6.2832, rr2 = R * rr(1.0, 1.5);
        E(g, x + Math.cos(a) * rr2, y + Math.sin(a) * rr2, R * 0.36, R * 0.19, petals[(i + k) % petals.length], a);
      }
      E(g, x, y, R * 0.55, R * 0.55, '#5a3a14');
      E(g, x, y, R * 0.34, R * 0.34, '#3a230c');
      for (let k = 0; k < 8; k++) {
        const a = k / 8 * 6.2832;
        E(g, x + Math.cos(a) * R * 0.36, y + Math.sin(a) * R * 0.36, R * 0.08, R * 0.08, '#8a5e22');
      }
    }
    aged(g, w, h, 0.25);
  }

  /* --- Хокусай. Большая волна в Канагаве --- */
  function greatWave(g, w, h) {
    g.fillStyle = VG(g, 0, 0, 0, h, [[0, '#e8ddc2'], [0.55, '#d8cba8'], [1, '#b9ac8a']]);
    g.fillRect(0, 0, w, h);
    // Фудзи
    POL(g, [[w * 0.55, h * 0.72], [w * 0.63, h * 0.52], [w * 0.68, h * 0.5], [w * 0.76, h * 0.72]], '#7f8fa0');
    POL(g, [[w * 0.625, h * 0.55], [w * 0.65, h * 0.5], [w * 0.665, h * 0.5], [w * 0.69, h * 0.57],
      [w * 0.67, h * 0.56], [w * 0.655, h * 0.58]], '#f2efe4');
    // большая волна
    POL(g, [[0, h * 0.3], [w * 0.06, h * 0.16], [w * 0.18, h * 0.07], [w * 0.34, h * 0.05],
      [w * 0.47, h * 0.13], [w * 0.55, h * 0.28], [w * 0.5, h * 0.44], [w * 0.36, h * 0.52],
      [w * 0.2, h * 0.55], [w * 0.08, h * 0.62], [0, h * 0.68]], '#1c447e');
    POL(g, [[0, h * 0.18], [w * 0.12, h * 0.08], [w * 0.28, h * 0.04], [w * 0.42, h * 0.08],
      [w * 0.52, h * 0.2], [w * 0.54, h * 0.34], [w * 0.46, h * 0.44], [w * 0.33, h * 0.5],
      [w * 0.17, h * 0.52], [w * 0.05, h * 0.56], [0, h * 0.58]], '#2a5a99');
    POL(g, [[0, h * 0.12], [w * 0.12, h * 0.04], [w * 0.3, h * 0.02], [w * 0.44, h * 0.06],
      [w * 0.5, h * 0.15], [w * 0.44, h * 0.24], [w * 0.3, h * 0.3], [w * 0.14, h * 0.32], [0, h * 0.34]], '#3f76b4');
    // пена на гребне
    for (let i = 0; i < 24; i++) {
      const t = i / 24;
      const x = w * (0.03 + t * 0.52);
      const y = h * (0.24 - Math.sin(t * Math.PI) * 0.22 + rr(-0.015, 0.015));
      E(g, x, y, w * rr(0.012, 0.026), h * rr(0.012, 0.026), '#f4f1e4');
    }
    for (let i = 0; i < 18; i++) {
      const t = i / 18, x = w * (0.06 + t * 0.47), y = h * (0.2 - Math.sin(t * Math.PI) * 0.19);
      E(g, x, y, w * 0.012, h * 0.028, '#ffffff', -0.4);
      E(g, x - w * 0.01, y - h * 0.02, w * 0.006, h * 0.014, '#ffffff', -0.6);
    }
    // вторая волна справа
    POL(g, [[w * 0.62, h], [w * 0.7, h * 0.66], [w * 0.8, h * 0.52], [w * 0.9, h * 0.62],
      [w, h * 0.72], [w, h]], '#24507f');
    for (let i = 0; i < 8; i++)
      E(g, w * rr(0.72, 0.98), h * rr(0.62, 0.78), w * 0.018, h * 0.012, '#e8e4d4');
    // лодки
    for (let i = 0; i < 3; i++) {
      const x = w * (0.3 + i * 0.13), y = h * (0.68 + i * 0.05);
      POL(g, [[x, y], [x + w * 0.11, y - h * 0.02], [x + w * 0.1, y + h * 0.03], [x - w * 0.005, y + h * 0.035]], '#5b4326');
      for (let k = 0; k < 4; k++) E(g, x + w * (0.02 + k * 0.022), y + h * 0.005, w * 0.006, h * 0.012, '#2c2218');
    }
    // подпись-картуш
    P(g, w * 0.04, h * 0.06, w * 0.075, h * 0.14, '#e6dcc0');
    for (let i = 0; i < 5; i++) P(g, w * 0.052, h * (0.08 + i * 0.022), w * 0.05, h * 0.008, '#3a3328');
    for (let i = 0; i < 60; i++) E(g, rr(0, w), rr(0, h * 0.7), rr(0.5, 2), rr(0.5, 2), 'rgba(255,255,245,0.4)');
    aged(g, w, h, 0.2);
  }

  /* --- Вермеер. Девушка с жемчужной серёжкой --- */
  function pearlGirl(g, w, h) {
    g.fillStyle = VG(g, 0, 0, 0, h, [[0, '#131513'], [0.6, '#191b18'], [1, '#0c0d0c']]);
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 8; i++) blob(g, rr(0, w), rr(0, h), rr(20, 80), '40,46,38', rr(0.05, 0.12));
    // корпус
    POL(g, [[w * 0.1, h], [w * 0.28, h * 0.66], [w * 0.6, h * 0.6], [w * 0.86, h * 0.72], [w * 0.98, h]], '#2b241a');
    // жёлтая ткань
    POL(g, [[w * 0.56, h * 0.4], [w * 0.78, h * 0.5], [w * 0.72, h * 0.72], [w * 0.52, h * 0.66]], '#c79a34');
    POL(g, [[w * 0.62, h * 0.46], [w * 0.8, h * 0.56], [w * 0.75, h * 0.7], [w * 0.58, h * 0.64]], '#a87a24');
    // шея и лицо
    P(g, w * 0.44, h * 0.5, w * 0.12, h * 0.14, '#d7ab80');
    E(g, w * 0.46, h * 0.36, w * 0.115, h * 0.14, '#e0b58c');
    // затылок/поворот
    E(g, w * 0.39, h * 0.38, w * 0.07, h * 0.12, '#d3a67c');
    // тюрбан
    POL(g, [[w * 0.32, h * 0.27], [w * 0.4, h * 0.18], [w * 0.56, h * 0.19], [w * 0.62, h * 0.3],
      [w * 0.57, h * 0.36], [w * 0.36, h * 0.36]], '#3d63a4');
    POL(g, [[w * 0.35, h * 0.22], [w * 0.42, h * 0.16], [w * 0.52, h * 0.17], [w * 0.47, h * 0.24]], '#5a82c4');
    POL(g, [[w * 0.33, h * 0.27], [w * 0.38, h * 0.23], [w * 0.42, h * 0.3], [w * 0.36, h * 0.33]], '#d8b34a');
    POL(g, [[w * 0.56, h * 0.19], [w * 0.6, h * 0.24], [w * 0.58, h * 0.46], [w * 0.52, h * 0.42]], '#e0c05a');
    // лицо: глаза, нос, губы
    E(g, w * 0.435, h * 0.34, w * 0.013, h * 0.009, '#2a2018');
    E(g, w * 0.505, h * 0.335, w * 0.013, h * 0.009, '#2a2018');
    LN(g, w * 0.42, h * 0.315, w * 0.45, h * 0.31, 'rgba(80,54,34,0.8)', 2);
    LN(g, w * 0.49, h * 0.31, w * 0.523, h * 0.315, 'rgba(80,54,34,0.8)', 2);
    LN(g, w * 0.472, h * 0.33, w * 0.468, h * 0.4, 'rgba(170,124,88,0.6)', 2);
    E(g, w * 0.472, h * 0.425, w * 0.022, h * 0.011, '#a85a4c');
    E(g, w * 0.472, h * 0.45, w * 0.028, h * 0.016, '#c98d74');
    // жемчужина
    blob(g, w * 0.63, h * 0.5, w * 0.055, '230,226,214', 0.4);
    E(g, w * 0.63, h * 0.5, w * 0.032, h * 0.04, '#e8e4d8');
    E(g, w * 0.622, h * 0.485, w * 0.012, h * 0.012, '#ffffff');
    E(g, w * 0.642, h * 0.52, w * 0.014, h * 0.016, '#9a968a');
    // воротник
    POL(g, [[w * 0.33, h * 0.58], [w * 0.42, h * 0.52], [w * 0.57, h * 0.53], [w * 0.64, h * 0.6], [w * 0.5, h * 0.66]], '#d9d4c4');
    // свет слева
    for (let i = 0; i < 10; i++) blob(g, w * rr(0.2, 0.45), h * rr(0.18, 0.55), rr(20, 60), '244,226,190', rr(0.05, 0.14));
    aged(g, w, h, 0.4);
  }

  /* --- Рембрандт. Ночной дозор --- */
  function nightWatch(g, w, h) {
    g.fillStyle = VG(g, 0, 0, 0, h, [[0, '#0e0b08'], [0.5, '#231a11'], [1, '#0b0906']]);
    g.fillRect(0, 0, w, h);
    // арка
    g.strokeStyle = 'rgba(120,88,48,0.5)'; g.lineWidth = 5;
    g.beginPath(); g.arc(w * 0.5, h * 0.5, w * 0.38, Math.PI, 0); g.stroke();
    // золотой свет слева
    for (let i = 0; i < 14; i++) blob(g, w * rr(0.08, 0.5), h * rr(0.2, 0.8), rr(30, 120), '216,164,86', rr(0.05, 0.16));
    // знамя
    POL(g, [[w * 0.11, h * 0.1], [w * 0.26, h * 0.14], [w * 0.24, h * 0.4], [w * 0.1, h * 0.34]], '#8a2c26');
    POL(g, [[w * 0.11, h * 0.1], [w * 0.19, h * 0.12], [w * 0.18, h * 0.38], [w * 0.1, h * 0.34]], '#2e4a7a');
    LN(g, w * 0.1, h * 0.08, w * 0.1, h * 0.9, '#4a3520', 4);
    // фигуры
    function man(x, y, bw, bh, coat, extra) {
      E(g, x, y - bh * 0.86, w * 0.03, h * 0.042, '#c99a6c');
      POL(g, [[x - bw / 2, y], [x - bw * 0.36, y - bh * 0.78], [x + bw * 0.36, y - bh * 0.78], [x + bw / 2, y]], coat);
      if (extra) extra(x, y, bw, bh);
    }
    man(w * 0.27, h * 0.92, w * 0.12, h * 0.5, '#211a12', function (x, y, bw) {
      P(g, x - bw * 0.3, y - h * 0.42, bw * 0.6, h * 0.03, '#d8d2c2');
    });
    man(w * 0.4, h * 0.94, w * 0.13, h * 0.54, '#15120d', function (x, y, bw, bh) {
      POL(g, [[x - bw * 0.34, y - bh * 0.72], [x + bw * 0.34, y - bh * 0.6], [x + bw * 0.3, y - bh * 0.54], [x - bw * 0.36, y - bh * 0.66]], '#8c2e28');
      P(g, x - bw * 0.26, y - bh * 0.76, bw * 0.52, h * 0.025, '#e0d8c4');
    });
    man(w * 0.62, h * 0.95, w * 0.15, h * 0.58, '#c9a444', function (x, y, bw, bh) {
      POL(g, [[x - bw * 0.4, y - bh * 0.7], [x + bw * 0.1, y - bh * 0.5], [x + bw * 0.08, y - bh * 0.44], [x - bw * 0.42, y - bh * 0.64]], '#e8e0cc');
      P(g, x + bw * 0.2, y - bh * 0.84, bw * 0.08, h * 0.36, '#6a4a28');
    });
    man(w * 0.78, h * 0.96, w * 0.12, h * 0.52, '#3a2a1a');
    man(w * 0.88, h * 0.98, w * 0.11, h * 0.48, '#241c14');
    man(w * 0.53, h * 0.99, w * 0.12, h * 0.46, '#4a3522');
    // головы/шляпы
    E(g, w * 0.42, h * 0.39, w * 0.075, h * 0.035, '#0e0c08');
    E(g, w * 0.64, h * 0.4, w * 0.07, h * 0.03, '#d8bc74');
    E(g, w * 0.78, h * 0.44, w * 0.055, h * 0.055, '#1a1610');
    // алебарды
    LN(g, w * 0.24, h * 0.16, w * 0.32, h * 0.95, '#5a4322', 4);
    LN(g, w * 0.32, h * 0.16, w * 0.36, h * 0.95, '#5a4322', 4);
    LN(g, w * 0.86, h * 0.2, w * 0.82, h * 0.98, '#5a4322', 3);
    for (let i = 0; i < 5; i++) E(g, w * (0.22 + i * 0.02), h * (0.18 + i * 0.02), w * 0.012, h * 0.012, '#9a8a62');
    // барабан
    E(g, w * 0.82, h * 0.86, w * 0.06, h * 0.05, '#8a2e26');
    E(g, w * 0.82, h * 0.86, w * 0.06, h * 0.05, '#b03a30', 0);
    E(g, w * 0.82, h * 0.86, w * 0.045, h * 0.038, '#e0c48a');
    // тени и блики
    for (let i = 0; i < 40; i++) E(g, rr(0, w), rr(h * 0.3, h), rr(1, 3), rr(1, 3), 'rgba(240,210,150,0.25)');
    aged(g, w, h, 0.5);
  }

  /* --- Климт. Поцелуй --- */
  function kiss(g, w, h) {
    g.fillStyle = VG(g, 0, 0, w, h, [[0, '#c79a34'], [0.5, '#e0bb56'], [1, '#b8882a']]);
    g.fillRect(0, 0, w, h);
    // золотые узоры фона
    for (let i = 0; i < 70; i++) {
      const x = rr(0, w), y = rr(0, h), s = rr(2, 7);
      if (rnd() < 0.5) E(g, x, y, s, s, 'rgba(246,222,140,0.5)');
      else P(g, x, y, s, s, 'rgba(120,80,20,0.3)');
    }
    for (let i = 0; i < 12; i++) blob(g, rr(0, w), rr(0, h), rr(20, 70), '250,230,150', rr(0.06, 0.16));
    // луг
    POL(g, [[0, h * 0.78], [w * 0.23, h * 0.72], [w * 0.38, h * 0.86], [0, h]], '#4b6a34');
    for (let i = 0; i < 26; i++) E(g, rr(0, w * 0.38), rr(h * 0.76, h), rr(1, 3), rr(1, 3), i % 2 ? '#d8b84a' : '#8aa25a');
    // плащ пары
    POL(g, [[w * 0.28, h * 0.22], [w * 0.66, h * 0.12], [w * 0.9, h * 0.4], [w * 0.86, h * 0.84],
      [w * 0.44, h * 0.92], [w * 0.3, h * 0.7]], '#d8b24a');
    POL(g, [[w * 0.5, h * 0.16], [w * 0.7, h * 0.2], [w * 0.82, h * 0.48], [w * 0.78, h * 0.8],
      [w * 0.5, h * 0.88], [w * 0.36, h * 0.7], [w * 0.38, h * 0.38]], '#c69c34');
    // узоры плаща
    const mot = ['#2a1c10', '#f2e2a8', '#8c6a1e', '#e8d28a'];
    for (let i = 0; i < 90; i++) {
      const x = rr(w * 0.38, w * 0.86), y = rr(h * 0.34, h * 0.9);
      if (rnd() < 0.5) E(g, x, y, rr(2, 5), rr(2, 5), mot[i % mot.length]);
      else P(g, x, y, rr(2, 4), rr(2, 6), mot[(i + 1) % mot.length]);
    }
    // головы
    E(g, w * 0.42, h * 0.27, w * 0.1, h * 0.11, '#2a1c10');
    E(g, w * 0.45, h * 0.3, w * 0.085, h * 0.095, '#d8ac84');
    POL(g, [[w * 0.4, h * 0.24], [w * 0.47, h * 0.22], [w * 0.5, h * 0.31], [w * 0.42, h * 0.33]], '#3a2614');
    E(g, w * 0.56, h * 0.36, w * 0.075, h * 0.085, '#e0b58c');
    POL(g, [[w * 0.5, h * 0.3], [w * 0.58, h * 0.28], [w * 0.63, h * 0.36], [w * 0.58, h * 0.42],
      [w * 0.51, h * 0.4]], '#e8c05a');
    for (let i = 0; i < 20; i++) E(g, rr(w * 0.5, w * 0.63), rr(h * 0.28, h * 0.42), rr(1, 3), rr(1, 3), '#8c5a1e');
    // руки
    E(g, w * 0.52, h * 0.56, w * 0.055, h * 0.032, '#e0b58c', -0.5);
    E(g, w * 0.6, h * 0.52, w * 0.05, h * 0.028, '#d8ac84', 0.5);
    // золотые брызги
    for (let i = 0; i < 60; i++) E(g, rr(w * 0.3, w * 0.9), rr(h * 0.15, h * 0.9), rr(0.5, 2), rr(0.5, 2), 'rgba(255,240,170,0.6)');
    aged(g, w, h, 0.12);
  }

  /* --- Фридрих. Странник над морем тумана --- */
  function wanderer(g, w, h) {
    g.fillStyle = VG(g, 0, 0, 0, h, [[0, '#8c949c'], [0.4, '#b8bcba'], [0.7, '#d8d4c4'], [1, '#c0b8a4']]);
    g.fillRect(0, 0, w, h);
    // горы
    for (let i = 0; i < 5; i++) {
      POL(g, [[0, h * (0.55 + i * 0.03)], [w * 0.18, h * (0.48 + i * 0.02)],
        [w * 0.34, h * (0.54 + i * 0.02)], [w * 0.52, h * (0.46 + i * 0.03)], [w * 0.7, h * (0.52 + i * 0.02)],
        [w * 0.86, h * (0.47 + i * 0.03)], [w, h * (0.52 + i * 0.02)], [w, h], [0, h]],
        ['#6d7a80', '#7f8a8c', '#909a96', '#a2a89e', '#b4b8aa'][i]);
    }
    // туман
    for (let i = 0; i < 9; i++) {
      const y = h * (0.58 + i * 0.035);
      for (let k = 0; k < 5; k++) blob(g, rr(0, w), y + rr(-4, 4), rr(20, 70), '236,234,224', rr(0.1, 0.24));
    }
    // скала
    POL(g, [[0, h], [0, h * 0.82], [w * 0.18, h * 0.76], [w * 0.36, h * 0.81], [w * 0.5, h * 0.73],
      [w * 0.66, h * 0.8], [w * 0.84, h * 0.75], [w, h * 0.82], [w, h]], '#3e3a30');
    POL(g, [[0, h], [0, h * 0.9], [w * 0.3, h * 0.86], [w * 0.6, h * 0.92], [w, h * 0.88], [w, h]], '#2e2a22');
    // фигура со спины
    const cx = w * 0.5, cy = h * 0.62;
    POL(g, [[cx - w * 0.07, cy + h * 0.24], [cx - w * 0.075, cy + h * 0.02], [cx - w * 0.045, cy - h * 0.08],
      [cx + w * 0.045, cy - h * 0.08], [cx + w * 0.075, cy + h * 0.02], [cx + w * 0.07, cy + h * 0.24]], '#23262a');
    E(g, cx, cy - h * 0.115, w * 0.036, h * 0.045, '#2a2c30');
    E(g, cx, cy - h * 0.12, w * 0.04, h * 0.04, '#6a5a44');
    // ветер в волосах
    for (let i = 0; i < 5; i++) BT(g, cx + w * 0.02, cy - h * 0.13, cx + w * 0.07, cy - h * 0.15,
      cx + w * 0.1, cy - h * 0.12, 'rgba(120,96,64,0.8)', 2);
    // ноги и трость
    LN(g, cx - w * 0.028, cy + h * 0.24, cx - w * 0.04, cy + h * 0.3, '#1a1c20', 5);
    LN(g, cx + w * 0.03, cy + h * 0.24, cx + w * 0.045, cy + h * 0.28, '#1a1c20', 5);
    LN(g, cx + w * 0.09, cy + h * 0.05, cx + w * 0.12, cy + h * 0.3, '#4a3a26', 3);
    aged(g, w, h, 0.3);
  }

  /* --- Боттичелли. Рождение Венеры --- */
  function birthVenus(g, w, h) {
    g.fillStyle = VG(g, 0, 0, 0, h, [[0, '#9fb6b2'], [0.5, '#c8d6c6'], [0.62, '#7fa9a2'], [1, '#3f7c82']]);
    g.fillRect(0, 0, w, h);
    // море
    POL(g, [[0, h * 0.58], [w, h * 0.55], [w, h], [0, h]], '#4f8f88');
    for (let i = 0; i < 26; i++) {
      const y = h * rr(0.6, 0.96);
      BT(g, rr(0, w * 0.8), y, rr(w * 0.2, w * 0.7), y - rr(2, 8), rr(w * 0.4, w), y,
        'rgba(210,228,214,0.35)', rr(1, 3));
    }
    // раковина
    const cx = w * 0.47, cy = h * 0.78;
    E(g, cx, cy, w * 0.17, h * 0.18, '#d8c08e');
    for (let i = 0; i < 13; i++) {
      const a = Math.PI + i / 12 * Math.PI;
      LN(g, cx, cy, cx + Math.cos(a) * w * 0.17, cy + Math.sin(a) * h * 0.18,
        i % 2 ? 'rgba(168,128,72,0.6)' : 'rgba(246,230,190,0.6)', 2);
    }
    // Венера
    const bx = cx, by = h * 0.5;
    E(g, bx, by - h * 0.17, w * 0.034, h * 0.045, '#e8c9a8');
    P(g, bx - w * 0.035, by - h * 0.14, w * 0.07, h * 0.05, '#e8c9a8');
    POL(g, [[bx - w * 0.055, by - h * 0.1], [bx - w * 0.075, by + h * 0.16], [bx + w * 0.075, by + h * 0.16],
      [bx + w * 0.05, by - h * 0.1]], '#e4c2a0');
    E(g, bx - w * 0.02, by - h * 0.05, w * 0.03, h * 0.035, '#efcfae');
    E(g, bx + w * 0.02, by - h * 0.05, w * 0.03, h * 0.035, '#efcfae');
    POL(g, [[bx - w * 0.08, by + h * 0.12], [bx + w * 0.08, by + h * 0.12], [bx + w * 0.05, by + h * 0.22],
      [bx - w * 0.05, by + h * 0.22]], '#d8b48c');
    // руки
    LN(g, bx - w * 0.05, by - h * 0.11, bx - w * 0.085, by + h * 0.02, '#e8c9a8', 5);
    LN(g, bx + w * 0.05, by - h * 0.11, bx + w * 0.09, by + h * 0.05, '#e8c9a8', 5);
    // волосы
    for (let i = 0; i < 10; i++) BT(g, bx + rr(-w * 0.05, w * 0.02), by - h * 0.2,
      bx + rr(-w * 0.1, w * 0.08), by - h * 0.02, bx + rr(-w * 0.07, w * 0.09), by + h * 0.14,
      'rgba(196,150,62,0.75)', rr(2, 4));
    // зефиры слева
    for (let i = 0; i < 2; i++) {
      const x = w * (0.12 + i * 0.06), y = h * 0.28;
      E(g, x, y, w * 0.03, h * 0.035, '#e0c0a0');
      POL(g, [[x - w * 0.03, y + h * 0.02], [x + w * 0.05, y + h * 0.05], [x + w * 0.02, y + h * 0.14],
        [x - w * 0.04, y + h * 0.1]], '#5f84b0');
      for (let k = 0; k < 4; k++) BT(g, x - w * 0.03, y + h * (0.06 + k * 0.02), x - w * 0.1, y + h * 0.1,
        x - w * 0.13, y + h * (0.04 + k * 0.02), 'rgba(160,190,220,0.5)', 2);
    }
    // оры справа с плащом
    const hx = w * 0.8, hy = h * 0.36;
    E(g, hx, hy, w * 0.032, h * 0.04, '#e0c0a0');
    POL(g, [[hx - w * 0.03, hy + h * 0.02], [hx + w * 0.05, hy + h * 0.06], [hx + w * 0.03, hy + h * 0.22],
      [hx - w * 0.04, hy + h * 0.16]], '#d8d0b8');
    for (let i = 0; i < 14; i++) E(g, rr(w * 0.7, w * 0.92), rr(h * 0.4, h * 0.66), rr(2, 5), rr(2, 5), i % 2 ? '#d88a8a' : '#e8e0c8');
    // деревья справа
    P(g, w * 0.93, h * 0.15, w * 0.07, h * 0.7, '#2f4a2c');
    for (let i = 0; i < 18; i++) E(g, rr(w * 0.92, w), rr(h * 0.16, h * 0.5), rr(2, 4), rr(2, 4), '#e0a838');
    aged(g, w, h, 0.35);
  }

  /* --- Моне. Водяные лилии --- */
  function waterLilies(g, w, h) {
    g.fillStyle = VG(g, 0, 0, 0, h, [[0, '#6d8f96'], [0.3, '#4f7a8a'], [0.65, '#35596e'], [1, '#243f52']]);
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 90; i++) {
      const y = rr(0, h);
      BT(g, rr(0, w), y, rr(w * 0.2, w * 0.8), y + rr(-6, 6), rr(0, w), y,
        'rgba(' + (i % 3 === 0 ? '196,214,214' : i % 3 === 1 ? '90,130,150' : '70,110,110') + ',0.25)', rr(2, 5));
    }
    // листья
    for (let i = 0; i < 26; i++) {
      const x = rr(0, w), y = rr(0, h), rx = rr(w * 0.03, w * 0.09), ry = rx * rr(0.3, 0.5);
      E(g, x, y, rx, ry, i % 3 === 0 ? '#2e4f2c' : i % 3 === 1 ? '#426b38' : '#365c32', rr(-0.4, 0.4));
      E(g, x - rx * 0.2, y - ry * 0.2, rx * 0.45, ry * 0.35, 'rgba(140,176,120,0.3)', 0);
    }
    // цветы
    for (let i = 0; i < 10; i++) {
      const x = rr(w * 0.05, w * 0.95), y = rr(h * 0.1, h * 0.9), r = rr(w * 0.015, w * 0.035);
      for (let k = 0; k < 7; k++) {
        const a = k / 7 * 6.2832;
        E(g, x + Math.cos(a) * r, y + Math.sin(a) * r * 0.6, r * 0.55, r * 0.35,
          k % 2 ? '#f0e0dc' : '#e8b8c0', a);
      }
      E(g, x, y, r * 0.3, r * 0.3, '#e8c04a');
    }
    for (let i = 0; i < 8; i++) blob(g, rr(0, w), rr(0, h), rr(20, 60), '220,230,220', rr(0.05, 0.12));
    aged(g, w, h, 0.25);
  }

  /* --- Вуд. Американская готика --- */
  function americanGothic(g, w, h) {
    g.fillStyle = VG(g, 0, 0, 0, h, [[0, '#8aa0b0'], [0.5, '#b4c0be'], [1, '#8a9a7a']]);
    g.fillRect(0, 0, w, h);
    // дом
    POL(g, [[w * 0.32, h * 0.62], [w * 0.32, h * 0.26], [w * 0.6, h * 0.2], [w * 0.74, h * 0.26], [w * 0.74, h * 0.62]], '#d8d4c4');
    POL(g, [[w * 0.28, h * 0.28], [w * 0.61, h * 0.16], [w * 0.8, h * 0.28]], '#6a6a5a');
    for (let i = 0; i < 14; i++) LN(g, w * (0.33 + i * 0.028), h * 0.28, w * (0.33 + i * 0.028), h * 0.62, 'rgba(130,130,116,0.3)', 1);
    // готическое окно
    POL(g, [[w * 0.5, h * 0.28], [w * 0.5, h * 0.46], [w * 0.6, h * 0.46], [w * 0.6, h * 0.28],
      [w * 0.55, h * 0.22]], '#2a3034');
    LN(g, w * 0.55, h * 0.23, w * 0.55, h * 0.46, '#d8d4c4', 2);
    LN(g, w * 0.5, h * 0.35, w * 0.6, h * 0.35, '#d8d4c4', 2);
    // деревья
    for (let i = 0; i < 4; i++)
      E(g, w * (0.12 + i * 0.05), h * (0.4 + i * 0.02), w * 0.06, h * 0.1, '#4a6242');
    // люди
    // мужчина справа
    E(g, w * 0.66, h * 0.44, w * 0.045, h * 0.06, '#d8a878');
    POL(g, [[w * 0.6, h], [w * 0.62, h * 0.52], [w * 0.7, h * 0.52], [w * 0.74, h]], '#3a4a68');
    P(g, w * 0.635, h * 0.5, w * 0.06, h * 0.09, '#d8d4c0');
    // очки
    E(g, w * 0.648, h * 0.44, w * 0.012, h * 0.008, '#2a2a28');
    E(g, w * 0.677, h * 0.44, w * 0.012, h * 0.008, '#2a2a28');
    // вилы
    LN(g, w * 0.56, h * 0.32, w * 0.56, h * 0.92, '#5a4a32', 4);
    for (let i = -1; i <= 1; i++) LN(g, w * (0.545 + i * 0.018), h * 0.28, w * (0.545 + i * 0.018), h * 0.42, '#5a4a32', 3);
    // женщина слева
    E(g, w * 0.37, h * 0.43, w * 0.04, h * 0.055, '#d8ac84');
    POL(g, [[w * 0.32, h], [w * 0.33, h * 0.52], [w * 0.41, h * 0.52], [w * 0.43, h]], '#2a2a2a');
    P(g, w * 0.345, h * 0.34, w * 0.05, h * 0.16, '#4a3a2a');
    E(g, w * 0.37, h * 0.4, w * 0.035, h * 0.04, '#c89a70');
    E(g, w * 0.37, h * 0.53, w * 0.012, h * 0.015, '#b8a048');
    aged(g, w, h, 0.25);
  }

  /* --- Дали. Постоянство памяти --- */
  function persistence(g, w, h) {
    g.fillStyle = VG(g, 0, 0, 0, h, [[0, '#a8c4d4'], [0.5, '#d8d8c0'], [1, '#c0a86a']]);
    g.fillRect(0, 0, w, h);
    // море и скалы
    POL(g, [[0, h * 0.5], [w, h * 0.46], [w, h * 0.58], [0, h * 0.62]], '#6a8a9a');
    POL(g, [[w * 0.66, h * 0.56], [w * 0.8, h * 0.42], [w * 1.02, h * 0.48], [w, h * 0.72], [w * 0.72, h * 0.7]], '#b8904a');
    POL(g, [[w * 0.8, h * 0.45], [w * 0.9, h * 0.38], [w * 1.02, h * 0.42], [w * 1.02, h * 0.58], [w * 0.86, h * 0.58]], '#9a7434');
    // земля
    POL(g, [[0, h * 0.58], [w * 0.66, h * 0.56], [w, h * 0.7], [w, h], [0, h]], '#7a6238');
    POL(g, [[0, h * 0.8], [w * 0.5, h * 0.72], [w, h * 0.82], [w, h], [0, h]], '#5a4626');
    // сухая ветвь
    POL(g, [[w * 0.27, h * 0.98], [w * 0.29, h * 0.52], [w * 0.31, h * 0.5], [w * 0.315, h * 0.98]], '#3a2c18');
    LN(g, w * 0.29, h * 0.58, w * 0.37, h * 0.46, '#3a2c18', 5);
    // блок
    POL(g, [[w * 0.46, h * 0.66], [w * 0.56, h * 0.64], [w * 0.58, h * 0.84], [w * 0.46, h * 0.86]], '#b89a60');
    // часы 1 — свисают с ветки
    E(g, w * 0.35, h * 0.5, w * 0.055, h * 0.06, '#e8e0c8');
    POL(g, [[w * 0.31, h * 0.52], [w * 0.36, h * 0.6], [w * 0.35, h * 0.64], [w * 0.29, h * 0.56]], '#e8e0c8');
    E(g, w * 0.35, h * 0.49, w * 0.012, h * 0.012, '#3a3226');
    LN(g, w * 0.35, h * 0.49, w * 0.35, h * 0.52, '#3a3226', 2);
    LN(g, w * 0.35, h * 0.49, w * 0.37, h * 0.5, '#3a3226', 2);
    // часы 2 — на блоке
    E(g, w * 0.52, h * 0.63, w * 0.06, h * 0.05, '#ece4cc');
    POL(g, [[w * 0.48, h * 0.64], [w * 0.52, h * 0.72], [w * 0.58, h * 0.68], [w * 0.56, h * 0.62]], '#ece4cc');
    E(g, w * 0.52, h * 0.63, w * 0.012, h * 0.012, '#3a3226');
    // часы 3 — на лице
    E(g, w * 0.42, h * 0.8, w * 0.09, h * 0.07, '#e0d8bc');
    E(g, w * 0.42, h * 0.79, w * 0.06, h * 0.05, '#e8e0c8');
    E(g, w * 0.42, h * 0.79, w * 0.01, h * 0.01, '#3a3226');
    // лицо-форма
    POL(g, [[w * 0.3, h * 0.86], [w * 0.34, h * 0.76], [w * 0.5, h * 0.74], [w * 0.56, h * 0.84],
      [w * 0.5, h * 0.94], [w * 0.34, h * 0.94]], '#d8b884');
    E(g, w * 0.31, h * 0.86, w * 0.03, h * 0.03, '#d8b884');
    // карманные часы с муравьями
    E(g, w * 0.14, h * 0.84, w * 0.045, h * 0.04, '#c98a2a');
    for (let i = 0; i < 14; i++) E(g, w * (0.1 + rr(0, 0.07)), h * (0.8 + rr(0, 0.07)), rr(1, 2), rr(1, 2), '#2a2418');
    aged(g, w, h, 0.3);
  }

  /* --- Хоппер. Полночники --- */
  function nighthawks(g, w, h) {
    g.fillStyle = VG(g, 0, 0, 0, h, [[0, '#16241e'], [0.6, '#1e3228'], [1, '#0e1a14']]);
    g.fillRect(0, 0, w, h);
    // здание закусочной
    POL(g, [[w * 0.32, h * 0.18], [w, h * 0.06], [w, h], [w * 0.32, h]], '#2a2420');
    POL(g, [[w * 0.36, h * 0.24], [w * 0.94, h * 0.16], [w * 0.94, h * 0.72], [w * 0.36, h * 0.7]], '#c8b45a');
    // витрина
    POL(g, [[w * 0.38, h * 0.28], [w * 0.9, h * 0.21], [w * 0.9, h * 0.66], [w * 0.38, h * 0.64]], '#e0cc74');
    for (let i = 0; i < 5; i++) LN(g, w * (0.44 + i * 0.1), h * 0.22, w * (0.44 + i * 0.1), h * 0.66, 'rgba(80,70,30,0.35)', 2);
    LN(g, w * 0.38, h * 0.42, w * 0.9, h * 0.38, 'rgba(80,70,30,0.3)', 2);
    // интерьер: стойка и люди
    P(g, w * 0.44, h * 0.5, w * 0.42, h * 0.1, '#2a2a24');
    P(g, w * 0.44, h * 0.58, w * 0.42, h * 0.04, '#8a2e26');
    // посетители (силуэты)
    for (let i = 0; i < 3; i++) {
      const x = w * (0.48 + i * 0.12);
      E(g, x, h * 0.45, w * 0.022, h * 0.03, '#3a3226');
      POL(g, [[x - w * 0.03, h * 0.58], [x - w * 0.025, h * 0.46], [x + w * 0.025, h * 0.46], [x + w * 0.035, h * 0.58]], '#2a2620');
    }
    // продавец
    E(g, w * 0.82, h * 0.38, w * 0.022, h * 0.03, '#d8b48c');
    POL(g, [[w * 0.78, h * 0.58], [w * 0.79, h * 0.4], [w * 0.85, h * 0.4], [w * 0.87, h * 0.58]], '#e8e0cc');
    // улица
    POL(g, [[0, h], [w * 0.32, h], [w * 0.32, h * 0.62], [0, h * 0.72]], '#1a2a22');
    for (let i = 0; i < 20; i++) LN(g, rr(0, w * 0.7), h * rr(0.78, 1), rr(0, w * 0.8), h * rr(0.78, 1), 'rgba(90,120,90,0.25)', 1);
    // отражения
    for (let i = 0; i < 16; i++) {
      const x = rr(w * 0.3, w), y = rr(h * 0.78, h);
      P(g, x, y, rr(2, 6), rr(2, 8), 'rgba(216,196,110,0.18)');
    }
    // вывеска
    POL(g, [[w * 0.52, h * 0.1], [w * 0.74, h * 0.07], [w * 0.74, h * 0.12], [w * 0.52, h * 0.15]], '#d8c46a');
    aged(g, w, h, 0.25);
  }

  /* --- Леонардо. Тайная вечеря --- */
  function lastSupper(g, w, h) {
    g.fillStyle = VG(g, 0, 0, 0, h, [[0, '#4a4230'], [0.6, '#6a5c42'], [1, '#3a3022']]);
    g.fillRect(0, 0, w, h);
    // кессонный потолок
    for (let i = 0; i < 6; i++) {
      P(g, w * 0.13, h * (0.02 + i * 0.06), w * 0.74, h * 0.02, '#3a3022');
      LN(g, w * (0.16 + i * 0.12), 0, w * (0.16 + i * 0.12), h * 0.3, 'rgba(40,32,22,0.35)', 2);
    }
    // три окна
    for (let i = 0; i < 3; i++) {
      const x = w * (0.29 + i * 0.18);
      POL(g, [[x, h * 0.34], [x, h * 0.12], [x + w * 0.07, h * 0.12], [x + w * 0.07, h * 0.34]], '#8aa8b8');
      POL(g, [[x, h * 0.34], [x, h * 0.28], [x + w * 0.07, h * 0.26], [x + w * 0.07, h * 0.34]], '#5a7a62');
      E(g, x + w * 0.035, h * 0.12, w * 0.035, h * 0.05, '#8aa8b8');
      LN(g, x + w * 0.035, h * 0.08, x + w * 0.035, h * 0.34, '#4a3a28', 2);
    }
    // стол
    P(g, w * 0.1, h * 0.62, w * 0.8, h * 0.18, '#e0d8c0');
    P(g, w * 0.1, h * 0.78, w * 0.8, h * 0.06, '#b8ac90');
    // апостолы
    const xs = [0.16, 0.22, 0.28, 0.36, 0.42, 0.47, 0.53, 0.58, 0.64, 0.72, 0.78, 0.84];
    for (let i = 0; i < xs.length; i++) {
      const x = w * xs[i], y = h * 0.58;
      const coat = i % 3 === 0 ? '#6a3a2a' : i % 3 === 1 ? '#3a4a62' : '#5a5232';
      E(g, x, y - h * 0.14, w * 0.017, h * 0.026, '#d8ac84');
      POL(g, [[x - w * 0.022, y + h * 0.08], [x - w * 0.02, y - h * 0.06], [x + w * 0.02, y - h * 0.06],
        [x + w * 0.022, y + h * 0.08]], coat);
      E(g, x, y - h * 0.03, w * 0.022, h * 0.014, '#d8ac84');
    }
    // Христос
    const cx = w * 0.5;
    E(g, cx, h * 0.36, w * 0.022, h * 0.032, '#e0b58c');
    POL(g, [[cx - w * 0.05, h * 0.62], [cx - w * 0.04, h * 0.4], [cx + w * 0.04, h * 0.4], [cx + w * 0.05, h * 0.62]], '#a8342a');
    POL(g, [[cx - w * 0.035, h * 0.62], [cx - w * 0.03, h * 0.42], [cx + w * 0.03, h * 0.42], [cx + w * 0.035, h * 0.62]], '#3a5a8a');
    LN(g, cx - w * 0.04, h * 0.45, cx - w * 0.08, h * 0.58, '#e0b58c', 4);
    LN(g, cx + w * 0.04, h * 0.45, cx + w * 0.08, h * 0.58, '#e0b58c', 4);
    // посуда
    for (let i = 0; i < 9; i++) E(g, w * (0.18 + i * 0.07), h * 0.67, w * 0.012, h * 0.008, '#d8ccb0');
    aged(g, w, h, 0.45);
  }

  /* --- Мондриан. Композиция с красным, синим и жёлтым --- */
  function mondrian(g, w, h) {
    g.fillStyle = '#f0ece0'; g.fillRect(0, 0, w, h);
    const X = [0, 0.12, 0.34, 0.62, 0.86, 1], Y = [0, 0.18, 0.44, 0.7, 1];
    P(g, w * 0.34, h * 0.18, w * 0.28, h * 0.26, '#c22a22');
    P(g, w * 0.62, h * 0.44, w * 0.24, h * 0.26, '#244a9a');
    P(g, w * 0.12, h * 0.7, w * 0.22, h * 0.3, '#e0b42a');
    P(g, w * 0.86, h * 0.18, w * 0.14, h * 0.26, '#f4f0e4');
    g.strokeStyle = '#141414'; g.lineWidth = Math.max(4, w * 0.014);
    for (let i = 0; i < X.length; i++) LN(g, w * X[i], 0, w * X[i], h, '#141414', g.lineWidth);
    for (let i = 0; i < Y.length; i++) LN(g, 0, h * Y[i], w, h * Y[i], '#141414', g.lineWidth);
    // мелкие линии
    LN(g, w * 0.62, h * 0.18, w * 0.62, h * 1, '#141414', g.lineWidth * 0.8);
    LN(g, 0, h * 0.44, w * 1, h * 0.44, '#141414', g.lineWidth * 0.8);
    for (let i = 0; i < 40; i++) LN(g, rr(0, w), rr(0, h), rr(0, w), rr(0, h), 'rgba(80,74,60,0.05)', 1);
    // без старения: чистая современная живопись
    impasto(g, w, h, 300, 0.03);
  }

  /* --- Ван Гог. Терраса кафе вечером --- */
  function cafeTerrace(g, w, h) {
    g.fillStyle = VG(g, 0, 0, 0, h, [[0, '#1a2a5a'], [0.55, '#24407a'], [1, '#2a3050']]);
    g.fillRect(0, 0, w, h);
    // звёзды
    for (let i = 0; i < 18; i++) {
      const x = rr(0, w), y = rr(0, h * 0.5), r = rr(1, 3);
      E(g, x, y, r, r, '#f2e6a8');
      blob(g, x, y, r * 4, '240,220,140', 0.2);
    }
    // дома
    POL(g, [[0, h * 0.2], [w * 0.22, h * 0.16], [w * 0.22, h], [0, h]], '#2a2a3a');
    POL(g, [[w * 0.76, h * 0.14], [w, h * 0.2], [w, h], [w * 0.76, h]], '#2a2a3a');
    for (let i = 0; i < 6; i++) P(g, w * (0.02 + (i % 2) * 0.1), h * (0.24 + i * 0.1), w * 0.05, h * 0.06, 'rgba(220,180,80,0.5)');
    // маркиза и кафе
    P(g, w * 0.24, h * 0.28, w * 0.52, h * 0.1, '#e8c040');
    POL(g, [[w * 0.24, h * 0.28], [w * 0.76, h * 0.28], [w * 0.7, h * 0.2], [w * 0.3, h * 0.2]], '#d8a82a');
    P(g, w * 0.28, h * 0.38, w * 0.44, h * 0.14, '#f0cf60');
    for (let i = 0; i < 8; i++) E(g, w * (0.3 + i * 0.06), h * 0.4, w * 0.012, h * 0.02, '#f8e89a');
    // столы и стулья
    for (let i = 0; i < 4; i++) {
      const x = w * (0.28 + i * 0.12), y = h * (0.6 + (i % 2) * 0.08);
      E(g, x, y, w * 0.035, h * 0.012, '#3a2a1a');
      LN(g, x, y, x, y + h * 0.08, '#2a1e12', 3);
      LN(g, x - w * 0.025, y - h * 0.02, x - w * 0.025, y + h * 0.06, '#2a1e12', 2);
      LN(g, x + w * 0.025, y - h * 0.02, x + w * 0.025, y + h * 0.06, '#2a1e12', 2);
    }
    // люди
    for (let i = 0; i < 3; i++) {
      const x = w * (0.36 + i * 0.14), y = h * 0.58;
      E(g, x, y - h * 0.04, w * 0.012, h * 0.016, '#d8b48c');
      POL(g, [[x - w * 0.014, y + h * 0.02], [x - w * 0.012, y - h * 0.02], [x + w * 0.012, y - h * 0.02],
        [x + w * 0.014, y + h * 0.02]], i % 2 ? '#2a2a3a' : '#5a3a2a');
    }
    // мостовая с отражениями
    POL(g, [[0, h], [0, h * 0.72], [w, h * 0.66], [w, h]], '#4a3a2a');
    for (let i = 0; i < 40; i++) {
      const x = rr(0, w), y = rr(h * 0.72, h);
      P(g, x, y, rr(2, 8), rr(1, 3), i % 3 ? 'rgba(232,192,80,0.22)' : 'rgba(150,120,80,0.3)');
    }
    for (let i = 0; i < 260; i++) {
      const x = rr(0, w), y = rr(0, h), l = rr(5, 16);
      LN(g, x, y, x + rr(-6, 6), y + l, 'rgba(' + (i % 2 ? '120,150,200' : '230,200,120') + ',0.14)', 2);
    }
    aged(g, w, h, 0.2);
  }

  /* --- Делакруа. Свобода на баррикадах --- */
  function liberty(g, w, h) {
    g.fillStyle = VG(g, 0, 0, 0, h, [[0, '#8a7a6a'], [0.4, '#b4a490'], [0.7, '#d0c0a8'], [1, '#8a7a62']]);
    g.fillRect(0, 0, w, h);
    // дым
    for (let i = 0; i < 14; i++) blob(g, rr(0, w), rr(0, h * 0.7), rr(30, 110), '230,224,210', rr(0.1, 0.24));
    // город
    POL(g, [[w * 0.68, h * 0.42], [w * 0.72, h * 0.24], [w * 0.75, h * 0.2], [w * 0.78, h * 0.24],
      [w * 0.82, h * 0.2], [w * 0.86, h * 0.24], [w * 0.9, h * 0.42]], '#8a7a6a');
    for (let i = 0; i < 10; i++) P(g, w * (0.7 + i * 0.02), h * (0.28 + (i % 3) * 0.03), w * 0.012, h * 0.03, '#5a4a3a');
    // баррикада
    POL(g, [[0, h], [0, h * 0.74], [w * 0.12, h * 0.7], [w * 0.24, h * 0.76], [w * 0.4, h * 0.72],
      [w * 0.56, h * 0.78], [w * 0.74, h * 0.74], [w, h * 0.8], [w, h]], '#4a3a2a');
    for (let i = 0; i < 18; i++) {
      const x = rr(0, w), y = rr(h * 0.74, h * 0.92);
      LN(g, x, y, x + rr(-20, 20), y + rr(-8, 8), 'rgba(30,24,18,0.4)', rr(2, 5));
    }
    // флаг
    LN(g, w * 0.47, h * 0.1, w * 0.47, h * 0.9, '#3a2a1a', 5);
    POL(g, [[w * 0.47, h * 0.1], [w * 0.66, h * 0.14], [w * 0.66, h * 0.3], [w * 0.47, h * 0.26]], '#2a4a9a');
    POL(g, [[w * 0.53, h * 0.115], [w * 0.6, h * 0.128], [w * 0.6, h * 0.29], [w * 0.53, h * 0.275]], '#f0ece0');
    POL(g, [[w * 0.6, h * 0.128], [w * 0.66, h * 0.14], [w * 0.66, h * 0.3], [w * 0.6, h * 0.29]], '#c22a22');
    // Свобода
    E(g, w * 0.45, h * 0.3, w * 0.028, h * 0.04, '#e0b58c');
    POL(g, [[w * 0.46, h * 0.28], [w * 0.5, h * 0.24], [w * 0.51, h * 0.31], [w * 0.47, h * 0.34]], '#c22a22');
    POL(g, [[w * 0.42, h * 0.9], [w * 0.43, h * 0.36], [w * 0.48, h * 0.34], [w * 0.5, h * 0.9]], '#d8b45a');
    POL(g, [[w * 0.43, h * 0.9], [w * 0.44, h * 0.6], [w * 0.5, h * 0.62], [w * 0.5, h * 0.9]], '#c8a44a');
    E(g, w * 0.44, h * 0.42, w * 0.022, h * 0.028, '#e8c49c');
    E(g, w * 0.47, h * 0.42, w * 0.022, h * 0.028, '#e8c49c');
    LN(g, w * 0.44, h * 0.36, w * 0.47, h * 0.1, '#e0b58c', 5);
    LN(g, w * 0.42, h * 0.44, w * 0.36, h * 0.6, '#e0b58c', 5);
    // ружьё
    LN(g, w * 0.36, h * 0.52, w * 0.3, h * 0.86, '#4a3520', 4);
    // толпа
    for (let i = 0; i < 8; i++) {
      const x = w * (0.1 + i * 0.11), y = h * (0.62 + (i % 3) * 0.04);
      E(g, x, y - h * 0.1, w * 0.018, h * 0.025, '#d8b48c');
      POL(g, [[x - w * 0.025, y + h * 0.24], [x - w * 0.02, y - h * 0.05], [x + w * 0.02, y - h * 0.05],
        [x + w * 0.025, y + h * 0.24]], i % 3 === 0 ? '#3a3a4a' : i % 3 === 1 ? '#5a3a2a' : '#2a2a2a');
      if (i % 2) LN(g, x + w * 0.01, y - h * 0.02, x + w * 0.05, y - h * 0.24, '#3a2a1a', 2);
    }
    // цилиндр слева
    P(g, w * 0.2, h * 0.43, w * 0.05, h * 0.04, '#1a1a1a');
    P(g, w * 0.205, h * 0.34, w * 0.04, h * 0.1, '#1a1a1a');
    // павшие
    for (let i = 0; i < 4; i++) {
      E(g, w * (0.1 + i * 0.14), h * 0.92, w * 0.04, h * 0.025, '#c8a07a', 0.2);
      P(g, w * (0.08 + i * 0.14), h * 0.92, w * 0.08, h * 0.05, i % 2 ? '#3a4a6a' : '#6a3a2a');
    }
    aged(g, w, h, 0.35);
  }

  /* ================== ЗНАМЕНИТЫЕ ХОЛСТЫ ================== */
  const PAINT = { levels: 24, sat: 1.14, scale: 3, grain: 0.03 };

  /* Запасная живопись для новых холстов: если src/art-real.js не подключён,
     вместо репродукций рисуются сдержанные тональные пластины. */
  function masterPlate(c1, c2, c3) {
    return function (g, w, h) {
      g.fillStyle = VG(g, 0, 0, 0, h, [[0, c1], [0.55, c2], [1, c3]]);
      g.fillRect(0, 0, w, h);
      for (let i = 0; i < 16; i++)
        blob(g, rr(0, w), rr(0, h), rr(w * 0.06, w * 0.26), hexRgb(i % 2 ? c3 : c1), rr(0.05, 0.16));
      for (let i = 0; i < 8; i++) {
        g.strokeStyle = 'rgba(30,24,16,' + rr(0.07, 0.18).toFixed(2) + ')';
        g.lineWidth = rr(1, 4);
        const y = rr(h * 0.2, h * 0.95);
        g.beginPath(); g.moveTo(rr(0, w * 0.2), y);
        g.bezierCurveTo(w * 0.4, y + rr(-h * 0.08, h * 0.08),
          w * 0.7, y + rr(-h * 0.08, h * 0.08), w, y + rr(-h * 0.03, h * 0.03));
        g.stroke();
      }
      aged(g, w, h, 0.3);
    };
  }
  /* Если есть настоящая репродукция (art-real.js), программную живопись
     не рисуем вовсе: она всё равно будет заменена картинкой. Это убирает
     самую долгую часть генерации текстур — 23 «нарисованных» холста. */
  const ART_READY = (typeof window !== 'undefined' && window.REAL_ART) ? window.REAL_ART : {};
  function ft(key, w, h, fn, opts) {
    if (ART_READY[key]) {
      // тёмный холст-заглушка: пока картинка едет, вместо чёрной дыры виден
      // тёплый тон рамы, а не прозрачный (он же чёрный) пиксель
      const c = document.createElement('canvas');
      c.width = 2; c.height = 2;
      const g = c.getContext('2d');
      if (g) { g.fillStyle = '#2b2419'; g.fillRect(0, 0, 2, 2); }
      const t = new THREE.CanvasTexture(c);
      tuneTex(t, 2, 2);
      return t;
    }
    return mk(w, h, fn, opts);
  }

  TEX.famous = {
    mona: ft('mona', 320, 420, monaLisa, PAINT),
    starry: ft('starry', 420, 310, starry, PAINT),
    scream: ft('scream', 330, 410, scream, PAINT),
    sunflowers: ft('sunflowers', 420, 320, sunflowers, PAINT),
    wave: ft('wave', 440, 310, greatWave, PAINT),
    pearl: ft('pearl', 320, 390, pearlGirl, PAINT),
    nightwatch: ft('nightwatch', 440, 350, nightWatch, PAINT),
    kiss: ft('kiss', 340, 340, kiss, PAINT),
    wanderer: ft('wanderer', 340, 430, wanderer, PAINT),
    venus: ft('venus', 500, 320, birthVenus, PAINT),
    lilies: ft('lilies', 440, 280, waterLilies, PAINT),
    gothic: ft('gothic', 330, 410, americanGothic, PAINT),
    memory: ft('memory', 420, 320, persistence, PAINT),
    nighthawks: ft('nighthawks', 440, 280, nighthawks, PAINT),
    supper: ft('supper', 540, 260, lastSupper, PAINT),
    mondrian: ft('mondrian', 300, 300, mondrian, { levels: 12, sat: 1.04, scale: 2, grain: 0.02 }),
    cafe: ft('cafe', 390, 300, cafeTerrace, PAINT),
    liberty: ft('liberty', 440, 350, liberty, PAINT),
    garden: ft('garden', 460, 260, masterPlate('#3b5a3a', '#7a8f5e', '#c9a85e'), PAINT),
    madonna: ft('madonna', 330, 430, masterPlate('#8a7a62', '#c9b08a', '#3f4a5c'), PAINT),
    babel: ft('babel', 400, 330, masterPlate('#6b5a3e', '#b9a06a', '#3a4a5a'), PAINT),
    morning: ft('morning', 440, 300, masterPlate('#2f4433', '#6f8a5c', '#d8c48a'), PAINT),
    ninth: ft('ninth', 440, 300, masterPlate('#24405a', '#5a7e96', '#d9c9a0'), PAINT),
    /* правое крыло */
    milkmaid: ft('milkmaid', 320, 360, masterPlate('#2c3340', '#7d6a4e', '#d8c07a'), PAINT),
    sunrise: ft('sunrise', 420, 320, masterPlate('#5a6a7a', '#c08a5a', '#e8c07a'), PAINT),
    irises: ft('irises', 420, 324, masterPlate('#2f4433', '#5f7a4c', '#7a86b0'), PAINT),
    moulin: ft('moulin', 420, 312, masterPlate('#3a3a2c', '#8a7444', '#d8b878'), PAINT),
    meninas: ft('meninas', 330, 380, masterPlate('#2a2420', '#5a4a3a', '#c9a86a'), PAINT),
    primavera: ft('primavera', 460, 306, masterPlate('#2f3a28', '#7a8a52', '#d8bc86'), PAINT),
    hunters: ft('hunters', 430, 306, masterPlate('#3a4a4a', '#7a8a7a', '#c8d0c0'), PAINT),
    grande: ft('grande', 460, 306, masterPlate('#3a5a3a', '#7a9a5c', '#d8c08a'), PAINT),
    temeraire: ft('temeraire', 420, 312, masterPlate('#5a4a3a', '#9a7a4a', '#d8c090'), PAINT),
    dance: ft('dance', 460, 303, masterPlate('#8a3a2a', '#3a5a9a', '#4a7a4a'), PAINT),
    athens: ft('athens', 480, 313, masterPlate('#4a4234', '#8a7a5a', '#c8b48a'), PAINT)
  };

  /* ================== РЕАЛЬНЫЕ РЕПРОДУКЦИИ ==================
     Если подключён src/art-real.js (data:URL с Wikimedia Commons),
     холсты заменяются настоящими картинами: канва перерисовывается,
     пропорции берутся из файла, а стиль (насыщенность, постеризация,
     зерно) остаётся общим с остальными материалами. */
  /* Холст после drawImage должен быть не однотонно-чёрным. Проверяем
     девять точек: так на телефоне ловится случай, когда картинка
     «загрузилась», но в холст не попала. */
  function looksBlank(g, w, h) {
    try {
      let mn = 255, mx = 0;
      const pts = [[0.5, 0.5], [0.25, 0.3], [0.75, 0.3], [0.25, 0.7], [0.75, 0.7],
        [0.5, 0.15], [0.5, 0.85], [0.12, 0.5], [0.88, 0.5]];
      for (let i = 0; i < pts.length; i++) {
        const d = g.getImageData(Math.floor(w * pts[i][0]), Math.floor(h * pts[i][1]), 1, 1).data;
        const l = d[0] * 0.3 + d[1] * 0.6 + d[2] * 0.1;
        if (l < mn) mn = l;
        if (l > mx) mx = l;
      }
      return mx < 8 && (mx - mn) < 3;
    } catch (e) { return false; }
  }

  let artStarted = false;
  function loadRealArt() {
    const ART = (typeof window !== 'undefined') && window.REAL_ART;
    if (!ART) return false;
    if (artStarted) return true;
    artStarted = true;
    /* Очередь: 34 больших JPEG нельзя декодировать все сразу в момент
       компиляции шейдеров — на телефоне часть картинок не доезжает.
       Без img.decode(): в Safari этот промис иногда не завершается вовсе.
       Загрузка по onload + опрос img.complete, сторожевой таймер на каждую
       картинку; сбой одной не останавливает остальные. Второй проход
       повторяет всё, что не доехало, — по одной и в уменьшенном размере. */
    const coarse = (typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches) ||
      (navigator.maxTouchPoints || 0) > 0;
    /* ?artsafe=1 — аварийный режим для старых телефонов: мелкие холсты
       по одному, без спешки. Если картины чёрные из-за памяти — помогает. */
    const SAFE = (typeof location !== 'undefined' && /[?&]artsafe=1/.test(location.search));
    const PAR = SAFE ? 1 : (coarse ? 2 : 4);
    const RETRY = 2;
    const CAP = SAFE ? 256 : (coarse ? 512 : 768);
    const CAP2 = SAFE ? 192 : (coarse ? 320 : 512);
    const jobs = [];
    Object.keys(TEX.famous).forEach(function (key) {
      if (ART[key]) jobs.push({ tex: TEX.famous[key], src: ART[key], tries: 0, cap: CAP, ok: false, dead: false });
    });
    const stat = (window.__art = { total: jobs.length, loaded: 0, failed: 0 });
    const queue = jobs.slice();
    let active = 0, pending = 0, lastMove = Date.now(), second = false;

    function pump() {
      while (active < PAR && queue.length) run(queue.shift());
      if (active === 0 && !queue.length && pending === 0) finishPass();
    }
    function requeue(job, delay) {
      pending++;
      setTimeout(function () {
        pending--;
        queue.push(job);
        pump();
      }, delay);
    }
    function finishPass() {
      if (second) return;
      second = true;
      const dead = jobs.filter(function (j) { return !j.ok; });
      if (!dead.length) return;
      dead.forEach(function (j) { j.tries = 0; j.cap = CAP2; });
      dead.forEach(function (j, i) { requeue(j, 1600 + i * 800); });
    }
    function settle(job, ok) {
      active--;
      lastMove = Date.now();
      job.ok = ok;
      if (ok) {
        stat.loaded++;
      } else if (job.tries < RETRY) {
        job.tries++;
        requeue(job, 220 * job.tries);
        return;
      } else if (!job.dead) {
        job.dead = true;
        stat.failed++;
      }
      pump();
    }
    function run(job) {
      active++;
      const img = new Image();
      let done = false, poll = 0, watch = 0;
      function cleanup() {
        done = true;
        clearInterval(poll);
        clearTimeout(watch);
        img.onload = img.onerror = null;
        try { img.src = ''; } catch (e) { /* ignore */ }
      }
      function fail() {
        if (done) return;
        cleanup();
        settle(job, false);
      }
      function draw() {
        if (done) return;
        let drew = false;
        try {
          const iw = img.naturalWidth || img.width;
          const ih = img.naturalHeight || img.height;
          if (iw && ih) {
            const k = Math.min(1, job.cap / Math.max(iw, ih));
            const cw = Math.max(1, Math.round(iw * k));
            const ch = Math.max(1, Math.round(ih * k));
            const c = job.tex.image;
            c.width = cw; c.height = ch;
            const g = c.getContext('2d');
            if (g) {
              g.imageSmoothingEnabled = true;
              g.imageSmoothingQuality = 'high';
              g.drawImage(img, 0, 0, cw, ch);
              // Safari иногда «рисует» пустоту вместо картинки: проверяем
              // несколько точек и, если холст совсем чёрный, пробуем ещё раз
              if (!looksBlank(g, cw, ch)) {
                // размеры стали произвольными: на WebGL1 NPOT-текстуру нельзя
                // оставлять с мипмапами и повторением — переключаем на CLAMP
                tuneTex(job.tex, cw, ch);
                drew = true;
              }
            }
          }
        } catch (e) { drew = false; }
        cleanup();
        settle(job, drew);
      }
      img.onload = draw;
      img.onerror = fail;
      /* страховка от Safari: onload иногда не приходит, а картинка уже
         готова — тогда её можно забрать по img.complete */
      poll = setInterval(function () {
        if (!done && img.complete && (img.naturalWidth || img.width)) draw();
      }, 300);
      watch = setTimeout(fail, 15000);
      img.src = job.src;
    }
    /* общий сторож: если всё встало и счётчик не двигается, не даём
       очереди умереть молча — пинаем её ещё раз */
    setInterval(function () {
      if (active === 0 && !queue.length && pending === 0) return;
      if (Date.now() - lastMove > 9000) { lastMove = Date.now(); pump(); }
    }, 3000);
    pump();
    return true;
  }
  window.__loadArt = loadRealArt;
  loadRealArt();

  /* ================== ТАБЛИЧКА ================== */
  TEX.plaqueTex = function (title, sub) {
    return mk(256, 64, function (g, w, h) {
      const gr = g.createLinearGradient(0, 0, w, h);
      gr.addColorStop(0, '#9c7326');
      gr.addColorStop(0.28, '#e6c477');
      gr.addColorStop(0.55, '#c69a3e');
      gr.addColorStop(0.8, '#e2bd6a');
      gr.addColorStop(1, '#8a621e');
      g.fillStyle = gr; g.fillRect(0, 0, w, h);
      g.strokeStyle = 'rgba(52,36,10,0.7)'; g.lineWidth = 2; g.strokeRect(4, 4, w - 8, h - 8);
      g.strokeStyle = 'rgba(255,240,190,0.4)'; g.lineWidth = 1; g.strokeRect(7, 7, w - 14, h - 14);
      const tf = fitText(g, title, w - 22, sub ? 16 : 18, 0.4);
      if (sub) {
        drawText(g, title, w / 2, 23, tf, '#33260e', 0.4);
        drawText(g, sub, w / 2, 44, 11, 'rgba(50,38,16,0.78)', 0.4);
      } else {
        drawText(g, title, w / 2, 32, tf, '#33260e', 0.4);
      }
      specks(g, w, h, 140, '58,42,14', 0.18, 2);
    }, { levels: 24, sat: 1.08, scale: 2, grain: 0.015 });   // 512×128 — степень двойки
  };
  window.__tTex1 = performance.now();
})();
