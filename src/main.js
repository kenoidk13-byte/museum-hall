/* ------------------------------------------------------------------
   main.js — музей. Кадр шириной 1920 (высота по пропорциям окна),
   дизеринг, скан-линии, виньетка. Ходьба WASD, обзор мышью,
   плавное покачивание головы. Только залы, свет и картины.
   ------------------------------------------------------------------ */
(function () {
  'use strict';

  const params = new URLSearchParams(location.search);

  /* Кадр шириной 1920: на 16:9 это 1920x1080, на 16:10 — 1920x1200.
     Ширина подстраивается под экран и плотность пикселей (M1 Retina,
     внешние мониторы), но не выходит за 1920 и бюджет ~2.7 Мп.
     ?res=1600x900 — жёсткое переопределение для отладки. */
  /* Телефон/планшет определяем по грубому указателю и тач-точкам.
     ?m=1 — включить мобильный режим принудительно, ?m=0 — выключить. */
  const IS_TOUCH = params.has('m') ? params.get('m') !== '0'
    : ((typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches) ||
       (navigator.maxTouchPoints || 0) > 0);
  const BASE_W = 1920, MIN_W = IS_TOUCH ? 480 : 960, MAX_W = 1920;
  /* на телефоне держим кадр около 1 Мп: этого хватает, а батарею не жжёт */
  const PIXEL_BUDGET = IS_TOUCH ? 1050000 : 2700000;
  /* динамический масштаб разрешения: если кадр не тянет — рисуем мельче */
  let drs = 1;
  let resOverride = null;
  if (params.has('res')) {
    const m = /^(\d{3,4})x(\d{3,4})$/.exec(params.get('res'));
    if (m) resOverride = { w: Math.max(320, Math.min(2560, +m[1])), h: Math.max(240, Math.min(1600, +m[2])) };
  }
  let W = BASE_W, H = 1200;
  let lastVW = 0, lastVH = 0, lastDPR = 0;

  function pickSize() {
    const vw = Math.max(320, window.innerWidth);
    const vh = Math.max(240, window.innerHeight);
    if (resOverride) { W = resOverride.w; H = resOverride.h; return; }
    const aspect = vw / vh;
    const dpr = Math.min(window.devicePixelRatio || 1, IS_TOUCH ? 2 : 1.5);
    let w = Math.min(MAX_W, Math.max(MIN_W, Math.round(vw * dpr * drs)));
    const byBudget = Math.floor(Math.sqrt(PIXEL_BUDGET * aspect));
    if (w > byBudget) w = Math.max(MIN_W, byBudget);
    W = w;
    H = Math.max(360, Math.round(w / aspect));
  }
  pickSize();

  /* Мягкий пиксель-арт: сцена рисуется в буфер в PX раз мельче кадра,
     затем растягивается точными квадратами. Масштаб целочисленный, поэтому
     пиксели ровные; дизеринг и зерно считаются по этой же сетке, чтобы
     картинка оставалась чистой. ?px=1 — выключить, ?px=2|3 — крупнее. */
  let PX = 1;
  function pickPx() {
    if (params.has('px')) PX = Math.max(1, Math.min(4, parseInt(params.get('px'), 10) || 1));
    else PX = 1; // чёткие текстуры по умолчанию; ?px=2 — пиксель-арт
  }
  pickPx();

  const glCanvas = document.getElementById('gl');
  const hudCanvas = document.getElementById('hud');
  const hintEl = document.getElementById('hint');
  if (IS_TOUCH && hintEl) {
    hintEl.innerHTML = '<b>левый палец</b> — идти (до края — быстрее) &nbsp;·&nbsp; ' +
      '<b>правый</b> — обзор &nbsp;·&nbsp; <b>тап</b> — звук<br>' +
      'названия картин — на табличках под рамами';
  }
  hudCanvas.width = W; hudCanvas.height = H;
  const hx = hudCanvas.getContext('2d');

  /* ------------------------- рендер ------------------------- */
  const renderer = new THREE.WebGLRenderer({ canvas: glCanvas, antialias: false, alpha: false, powerPreference: 'high-performance', preserveDrawingBuffer: true });
  renderer.setPixelRatio(1);
  renderer.setSize(W, H, false);
  renderer.setClearColor(0x000000, 1);
  renderer.autoClear = false;

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0x4b3826, 18, 92);

  const camera = new THREE.PerspectiveCamera(72, W / H, 0.05, 95);
  camera.rotation.order = 'YXZ';

  if (params.get('nofog')) scene.fog = null;

  // ?nomerge=1 — не склеивать статику (для отладки)
  const __tBuild0 = performance.now();
  const level = LEVEL.build(scene, {
    merge: !params.has('nomerge')
  });
  window.__tBuild = performance.now();
  window.__tBuildMs = window.__tBuild - __tBuild0;
  window.__scene = scene;
  window.__camera = camera;
  window.__renderer = renderer;   // только для диагностики (?diag=1)

  const START_Z = level.START_Z;
  const EYE = 1.62;
  const BODY = 0.34;
  const STEP = 0.80;               // спокойнее каденция при возросшей скорости
  const WALK = 2.9, RUN = 5.2;
  const ACCEL = 11;
  const LOOK_SMOOTH = 20;          // скорость доводки обзора до цели

  let px = level.START_X || 0, pz = START_Z;
  let vx = 0, vz = 0;
  let yaw = 0, pitch = 0;
  let bobDist = 0, lastStepIdx = 0, lastStepAt = 0;
  let elapsed = 0;
  let fade = params.get('still') ? 0 : 1;
  const keys = { fwd: 0, back: 0, left: 0, right: 0, run: 0 };

  if (params.has('d')) {
    const d = Math.max(0, Math.min(78, parseFloat(params.get('d')) || 0));
    pz = Math.max(level.HALL.z0 + 1.2, START_Z - d);
    fade = 0;
  }
  if (params.has('x')) px = parseFloat(params.get('x')) || 0;
  if (params.has('z')) pz = parseFloat(params.get('z')) || 0;
  if (params.has('x') || params.has('z')) {
    // точка из адреса всегда попадает в доступную зону: зал, проём или крыло
    const R = level.WALK;
    let bx = px, bz = pz, bd = Infinity;
    for (let i = 0; i < R.length; i++) {
      const r = R[i];
      const cx = Math.max(r[0] + 0.05, Math.min(r[1] - 0.05, px));
      const cz = Math.max(r[2] + 0.05, Math.min(r[3] - 0.05, pz));
      const d2 = (cx - px) * (cx - px) + (cz - pz) * (cz - pz);
      if (d2 < bd) { bd = d2; bx = cx; bz = cz; }
    }
    px = bx; pz = bz;
  }
  if (params.has('yaw')) yaw = wrapAngle(parseFloat(params.get('yaw')) * Math.PI / 180);
  if (params.has('pitch')) pitch = Math.max(-1.1, Math.min(1.1, parseFloat(params.get('pitch')) * Math.PI / 180));
  let yawT = yaw, pitchT = pitch;   // цель обзора: мышь двигает её, камера догоняет

  /* --------------------- пост-обработка --------------------- */
  const rt = new THREE.WebGLRenderTarget(Math.ceil(W / PX), Math.ceil(H / PX), {
    minFilter: THREE.NearestFilter,
    magFilter: THREE.NearestFilter,
    depthBuffer: true,
    stencilBuffer: false,
    samples: 2
  });

  const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  const bd = new Uint8Array(16 * 4);
  for (let i = 0; i < 16; i++) {
    const v = Math.round((BAYER[i] + 0.5) / 16 * 255);
    bd[i * 4] = v; bd[i * 4 + 1] = v; bd[i * 4 + 2] = v; bd[i * 4 + 3] = 255;
  }
  const bayerTex = new THREE.DataTexture(bd, 4, 4, THREE.RGBAFormat, THREE.UnsignedByteType);
  bayerTex.magFilter = THREE.NearestFilter;
  bayerTex.minFilter = THREE.NearestFilter;
  bayerTex.needsUpdate = true;

  const postScene = new THREE.Scene();
  const postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const postMat = new THREE.ShaderMaterial({
    uniforms: {
      tDiffuse: { value: rt.texture },
      uBayer: { value: bayerTex },
      uTime: { value: 0 },
      uRes: { value: new THREE.Vector2(W, H) },
      uFade: { value: 1 },
      uGain: { value: 1 },
      uVig: { value: 1 },
      uScan: { value: 0.05 },
      uGrain: { value: 0.022 },
      uGs: { value: 2.0 },
      uWarm: { value: 1 },
      uCalm: { value: 1 },
      uReal: { value: 0.6 },
      uPx: { value: 1 },
      uLevels: { value: 40 }
    },
    vertexShader: [
      'varying vec2 vUv;',
      'void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }'
    ].join('\n'),
    fragmentShader: [
      'precision mediump float;',
      'uniform sampler2D tDiffuse;',
      'uniform sampler2D uBayer;',
      'uniform float uTime;',
      'uniform vec2 uRes;',
      'uniform float uFade;',
      'uniform float uGain;',
      'uniform float uVig;',
      'uniform float uScan;',
      'uniform float uGrain;',
      'uniform float uGs;',
      'uniform float uWarm;',
      'uniform float uCalm;',
      'uniform float uReal;',
      'uniform float uPx;',
      'uniform float uLevels;',
      'varying vec2 vUv;',
      'void main(){',
      '  vec2 uv = vUv;',
      '  vec3 c = texture2D(tDiffuse, uv).rgb * uGain;',
      '  vec2 px = floor(uv * uRes);',
      '  vec2 bpx = floor(px / uPx);',
      // 1) спокойнее и ровнее: лёгкая общая десатурация, тёплые тона мягче,
      //    контраст чуть приподнят в тенях
      '  float lum = dot(c, vec3(0.299, 0.587, 0.114));',
      // реализм: на «фотографичном» конце цвета чуть плотнее, меньше вымывания
      '  c = mix(c, vec3(lum), 0.10 * uCalm * (1.0 - 0.55 * uReal));',
      '  float yel = clamp((min(c.r, c.g) - c.b) * 1.7, 0.0, 1.0);',
      '  vec3 muted = mix(vec3(dot(c, vec3(0.299, 0.587, 0.114))), c, mix(0.62, 0.78, uReal));',
      '  muted.b = min(1.0, muted.b + yel * 0.05);',
      '  c = mix(c, muted, yel * 0.90 * uWarm);',
      '  c = c * 0.96 + 0.014 + 0.008 * uReal;',
      // 1a) мягкая S-кривая: глубже тени, чище свет, без выбитых пятен
      '  c = (c - 0.18) * (1.0 + 0.16 * uReal) + 0.18;',
      '  c = max(c, vec3(0.0)) * (1.0 - 0.075 * uReal);',
      // 1b) киношный сдвиг: холоднее в тенях, теплее в светах
      '  c += vec3(-0.008, -0.001, 0.010) * uReal * (1.0 - smoothstep(0.0, 0.42, lum));',
      '  c += vec3(0.008, 0.004, -0.006) * uReal * smoothstep(0.30, 0.88, lum);',
      // 1c) мягкое «плечо» плёнки: света не выбиваются в белое
      '  c = c - max(c - 0.86, 0.0) * 0.55 * uReal;',
      // 2) дизеринг по пиксельной сетке: чистая палитра без случайного шума
      '  float d = texture2D(uBayer, (floor(mod(bpx, 4.0)) + 0.5) / 4.0).r - 0.5;',
      '  float lv = mix(uLevels, 160.0, uReal);',
      '  c = floor(c * lv + d * mix(1.1, 0.30, uReal)) / lv;',
      // скан-линии и виньетка слабеют: на реализме остаётся только оптика
      '  c *= 1.0 - uScan * (1.0 - 0.88 * uReal) * mod(px.y, 2.0);',
      '  vec2 v = (uv - 0.5) * vec2(1.0, 1.05);',
      '  c *= 1.0 - uVig * mix(0.30, 0.11, uReal) * dot(v, v);',
      // 3) плёночное зерно: две октавы — основная (размер uGs пикселей,
      //    по умолчанию 2) и вдвое крупнее, обе с треугольным распределением
      //    (мягче цифрового шума); 24 кадра/с, как у настоящей плёнки: зерно
      //    «живёт», но не рябит построчно. Размер — ?gsize=1..4
      '  float gt = floor(uTime * 24.0);',
      '  vec2 gb1 = floor(bpx / uGs) + gt * vec2(13.0, 7.0);',
      '  float n1 = fract(sin(dot(gb1, vec2(12.9898, 78.233))) * 43758.5453);',
      '  float n2 = fract(sin(dot(gb1 + vec2(0.37, 0.71), vec2(39.3467, 11.1351))) * 24634.6345);',
      '  vec2 gb2 = floor(bpx / (uGs * 2.0)) + gt * vec2(5.0, 11.0);',
      '  float n3 = fract(sin(dot(gb2, vec2(23.1731, 61.7719))) * 31574.2371);',
      '  float n4 = fract(sin(dot(gb2 + vec2(0.61, 0.23), vec2(15.9283, 43.5171))) * 19467.7713);',
      '  float g = ((n1 + n2 - 1.0) * 0.45 + (n3 + n4 - 1.0) * 0.95) * 0.85;',
      '  float gAmt = uGrain * mix(1.0, 0.58, uReal) * (0.40 + 0.85 * lum);',
      '  c += g * gAmt;',
      '  c += vec3(0.26, 0.06, -0.22) * g * gAmt * 0.35;',
      '  c = mix(c, vec3(0.0), uFade);',
      '  gl_FragColor = vec4(c, 1.0);',
      '}'
    ].join('\n'),
    depthTest: false,
    depthWrite: false
  });
  postScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), postMat));
  postMat.uniforms.uGain.value = parseFloat(params.get('gain') || '1');
  postMat.uniforms.uVig.value = params.get('novig') ? 0 : 1;
  postMat.uniforms.uWarm.value = params.has('warm') ? parseFloat(params.get('warm')) : 1;
  postMat.uniforms.uCalm.value = params.has('calm') ? parseFloat(params.get('calm')) : 1;
  postMat.uniforms.uReal.value = params.has('real')
    ? Math.max(0, Math.min(1, parseFloat(params.get('real')) || 0)) : 0.6;
  postMat.uniforms.uPx.value = 1;
  postMat.uniforms.uLevels.value = Math.max(8, Math.min(96, parseFloat(params.get('levels') || '48')));
  /* размер зерна в пикселях: ?gsize=1..4 (1 — мелкое, 2 — по умолчанию, крупнее) */
  postMat.uniforms.uGs.value = Math.max(1, Math.min(4,
    parseFloat(params.get('gsize') || '2') || 2));
  /* зерно по умолчанию выключено; ?grain=0..0.15 включает вручную */
  const GRAIN = params.has('grain')
    ? Math.max(0, Math.min(0.15, parseFloat(params.get('grain')) || 0)) : 0;

  /* --------------------- столкновения --------------------- */
  function inRect(x, z, x0, x1, z0, z1) {
    return x > x0 && x < x1 && z > z0 && z < z1;
  }
  function hitProp(x, z) {
    const P = level.PROPS;
    for (let i = 0; i < P.length; i++) {
      const p = P[i];
      if (x > p[0] - p[2] / 2 - BODY && x < p[0] + p[2] / 2 + BODY &&
          z > p[1] - p[3] / 2 - BODY && z < p[1] + p[3] / 2 + BODY) return true;
    }
    return false;
  }
  function walkable(x, z) {
    if (hitProp(x, z)) return false;
    const R = level.WALK;
    for (let i = 0; i < R.length; i++) {
      const r = R[i];
      if (inRect(x, z, r[0], r[1], r[2], r[3])) return true;
    }
    return false;
  }

  /* ------------------------- звук ------------------------- */
  const Snd = {
    ctx: null, master: null, noise: null, muted: false,
    init: function () {
      if (this.ctx !== null) return;
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) { this.ctx = false; return; }
      try {
        const ctx = new AC();
        this.ctx = ctx;
        const master = ctx.createGain();
        master.gain.value = 0.32;
        master.connect(ctx.destination);
        this.master = master;

        const len = Math.floor(ctx.sampleRate * 2.4);
        const buf = ctx.createBuffer(1, len, ctx.sampleRate);
        const data = buf.getChannelData(0);
        for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len * 0.18);
        this.noise = buf;

        // ровный гул пустого зала
        const rum = ctx.createBufferSource(); rum.buffer = buf; rum.loop = true;
        const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 240; lp.Q.value = 0.5;
        const rg = ctx.createGain(); rg.gain.value = 0.11;
        rum.connect(lp).connect(rg).connect(master); rum.start();

        // очень тихий «воздух» вентиляции
        const air = ctx.createBufferSource(); air.buffer = buf; air.loop = true;
        const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1400; bp.Q.value = 0.4;
        const ag = ctx.createGain(); ag.gain.value = 0.007;
        air.connect(bp).connect(ag).connect(master); air.start();

        // далёкий трансформатор
        const o1 = ctx.createOscillator(); o1.type = 'sine'; o1.frequency.value = 50;
        const g1 = ctx.createGain(); g1.gain.value = 0.017;
        o1.connect(g1).connect(master); o1.start();
      } catch (e) { this.ctx = false; }
    },
    step: function (hard) {
      const ctx = this.ctx; if (!ctx) return;
      const t = ctx.currentTime;
      // каблук по мрамору: короткий щелчок
      const src = ctx.createBufferSource(); src.buffer = this.noise;
      src.playbackRate.value = 1.1 + Math.random() * 0.3;
      const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 1700;
      const g = ctx.createGain();
      const amp = hard ? 0.038 : 0.028;          // шаги совсем тихие
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(amp, t + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
      src.connect(hp).connect(g).connect(this.master);
      src.start(t); src.stop(t + 0.12);
      // низкий удар подошвы
      const o = ctx.createOscillator(); o.type = 'sine';
      o.frequency.setValueAtTime(120, t);
      o.frequency.exponentialRampToValueAtTime(52, t + 0.1);
      const og = ctx.createGain();
      og.gain.setValueAtTime(amp * 0.6, t);
      og.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
      o.connect(og).connect(this.master); o.start(t); o.stop(t + 0.15);
      // отзвук пустого зала
      const e = ctx.createBufferSource(); e.buffer = this.noise;
      e.playbackRate.value = 0.7;
      const ebp = ctx.createBiquadFilter(); ebp.type = 'bandpass'; ebp.frequency.value = 900; ebp.Q.value = 0.8;
      const eg = ctx.createGain();
      eg.gain.setValueAtTime(0.0001, t + 0.02);
      eg.gain.linearRampToValueAtTime(0.007, t + 0.06);
      eg.gain.exponentialRampToValueAtTime(0.0001, t + 0.9);
      e.connect(ebp).connect(eg).connect(this.master);
      e.start(t + 0.02); e.stop(t + 0.95);
    },
    distant: function () {
      const ctx = this.ctx; if (!ctx) return;
      const t = ctx.currentTime;
      const o = ctx.createOscillator(); o.type = 'sine';
      o.frequency.setValueAtTime(84 + Math.random() * 30, t);
      o.frequency.exponentialRampToValueAtTime(38, t + 1.6);
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 260;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.021, t + 0.15);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 2.2);
      o.connect(lp).connect(g).connect(this.master);
      o.start(t); o.stop(t + 2.3);
      const src = ctx.createBufferSource(); src.buffer = this.noise;
      src.playbackRate.value = 0.5;
      const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 480; bp.Q.value = 0.6;
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.0001, t + 0.1);
      ng.gain.linearRampToValueAtTime(0.012, t + 0.35);
      ng.gain.exponentialRampToValueAtTime(0.0001, t + 2.0);
      src.connect(bp).connect(ng).connect(this.master);
      src.start(t + 0.1); src.stop(t + 2.1);
    }
  };

  function audioOn() {
    Snd.init();
    if (Snd.ctx && Snd.ctx.state === 'suspended') Snd.ctx.resume();
  }

  /* ------------------------- ввод ------------------------- */
  const KEYMAP = {
    KeyW: 'fwd', ArrowUp: 'fwd',
    KeyS: 'back', ArrowDown: 'back',
    KeyA: 'left', ArrowLeft: 'left',
    KeyD: 'right', ArrowRight: 'right',
    ShiftLeft: 'run', ShiftRight: 'run'
  };
  const SENS = 0.0030;
  let dragging = false, dragX = 0, dragY = 0, clickDrag = 0;
  let hintDone = params.has('still');
  /* два пальца: левый — аналоговый джойстик, правый — обзор */
  const touch = {
    moveId: null, lookId: null, active: false,
    base: { x: 0, y: 0 }, nx: 0, ny: 0, mag: 0, radius: 64
  };

  function wrapAngle(a) {
    const t = Math.PI * 2;
    return ((a + Math.PI) % t + t) % t - Math.PI;
  }
  function rotateView(dx, dy) {
    yawT = wrapAngle(yawT - dx * SENS);
    pitchT = Math.max(-1.1, Math.min(1.1, pitchT - dy * SENS));
  }
  function lockMouse() {
    if (document.pointerLockElement === glCanvas) return;
    if (!glCanvas.requestPointerLock) return;
    try {
      const r = glCanvas.requestPointerLock();
      if (r && r.catch) r.catch(function () {});
    } catch (e) { /* останется обзор движением мыши */ }
  }
  function hideHint() {
    if (hintEl) hintEl.style.opacity = '0';
    hintDone = true;
  }

  window.addEventListener('wheel', function (e) {
    e.preventDefault(); audioOn(); hideHint();
  }, { passive: false });

  window.addEventListener('keydown', function (e) {
    const k = KEYMAP[e.code];
    if (k) { keys[k] = 1; e.preventDefault(); audioOn(); hideHint(); lockMouse(); return; }
    if (e.code === 'KeyM') {
      audioOn();
      if (Snd.master) {
        Snd.muted = !Snd.muted;
        Snd.master.gain.value = Snd.muted ? 0 : 0.32;
      }
    }
  });
  window.addEventListener('keyup', function (e) {
    const k = KEYMAP[e.code];
    if (k) { keys[k] = 0; e.preventDefault(); }
  });
  window.addEventListener('blur', function () {
    keys.fwd = keys.back = keys.left = keys.right = keys.run = 0;
    dragging = false;
  });

  glCanvas.addEventListener('click', function () {
    audioOn(); hideHint();
    if (IS_TOUCH) return;               // на телефоне курсор не нужен
    if (clickDrag > 8) return;
    if (document.pointerLockElement !== glCanvas) lockMouse();
  });
  glCanvas.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  document.addEventListener('gesturestart', function (e) { e.preventDefault(); });
  document.addEventListener('mousemove', function (e) {
    if (document.pointerLockElement !== glCanvas &&
        e.target !== glCanvas && e.target !== hudCanvas) return;
    const dx = e.movementX || 0, dy = e.movementY || 0;
    if (dx || dy) rotateView(dx, dy);
  });
  document.addEventListener('pointerlockchange', function () {
    const locked = document.pointerLockElement === glCanvas;
    document.body.classList.toggle('locked', locked);
    if (locked) hideHint();
    else if (hintEl) { hintEl.style.opacity = '0.5'; }
  });
  glCanvas.addEventListener('pointerdown', function (e) {
    audioOn(); hideHint();
    if (e.pointerType === 'touch') {
      e.preventDefault();
      const r = glCanvas.getBoundingClientRect();
      const lx = e.clientX - r.left, ly = e.clientY - r.top;
      try { glCanvas.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
      // левая нижняя половина — ход, остальное — обзор; пальцы не мешают друг другу
      if (touch.moveId === null && lx < r.width * 0.45) {
        touch.moveId = e.pointerId;
        touch.active = true;
        touch.radius = Math.max(46, Math.min(78, r.width * 0.15));
        touch.base.x = lx; touch.base.y = ly;
        touch.nx = 0; touch.ny = 0; touch.mag = 0;
      } else if (touch.lookId === null) {
        touch.lookId = e.pointerId;
        dragging = true;
        dragX = e.clientX; dragY = e.clientY;
      }
      return;
    }
    clickDrag = 0;
    dragging = true;
    dragX = e.clientX; dragY = e.clientY;
  });
  glCanvas.addEventListener('pointermove', function (e) {
    if (e.pointerType === 'touch') {
      if (e.pointerId === touch.moveId) {
        e.preventDefault();
        const r = glCanvas.getBoundingClientRect();
        const lx = e.clientX - r.left, ly = e.clientY - r.top;
        const R = touch.radius;
        let dx = lx - touch.base.x, dy = ly - touch.base.y;
        const d = Math.hypot(dx, dy);
        if (d > R) {                    // основание идёт за пальцем, круг не рвётся
          touch.base.x += dx * (1 - R / d);
          touch.base.y += dy * (1 - R / d);
          dx = lx - touch.base.x; dy = ly - touch.base.y;
        }
        const m = Math.min(1, Math.hypot(dx, dy) / R);
        touch.mag = m < 0.08 ? 0 : m;
        touch.nx = dx / R; touch.ny = dy / R;
        const nd = Math.hypot(touch.nx, touch.ny);
        if (nd > 1) { touch.nx /= nd; touch.ny /= nd; }
        return;
      }
      if (e.pointerId === touch.lookId) {
        e.preventDefault();
        const dx = e.clientX - dragX, dy = e.clientY - dragY;
        dragX = e.clientX; dragY = e.clientY;
        clickDrag += Math.abs(dx) + Math.abs(dy);
        rotateView(dx * 1.35, dy * 1.35);   // палец чуть быстрее мыши
        return;
      }
      return;
    }
    if (!dragging) return;
    const dx = e.clientX - dragX, dy = e.clientY - dragY;
    dragX = e.clientX; dragY = e.clientY;
    clickDrag += Math.abs(dx) + Math.abs(dy);
    if (document.pointerLockElement !== glCanvas) rotateView(dx, dy);
  });
  function endPointer(e) {
    if (e.pointerId === touch.moveId) {
      touch.moveId = null; touch.active = false;
      touch.mag = 0; touch.nx = 0; touch.ny = 0;
    } else if (e.pointerId === touch.lookId) {
      touch.lookId = null; dragging = false;
    } else if (e.pointerType !== 'touch') {
      dragging = false;
    }
  }
  window.addEventListener('pointerup', endPointer);
  window.addEventListener('pointercancel', endPointer);
  window.addEventListener('blur', function () {
    touch.moveId = null; touch.lookId = null; touch.active = false;
    touch.mag = 0; touch.nx = 0; touch.ny = 0;
  });

  /* ------------------------- HUD ------------------------- */
  /* Подписи — только таблички под картинами, всплывающих надписей нет. */
  const UW = 400, UH = 300;
  function drawHud() {
    hx.setTransform(W / UW, 0, 0, H / UH, 0, 0);
    hx.clearRect(0, 0, UW, UH);
    if (touch.active) drawJoystick();
  }
  /* джойстик рисуется в CSS-пикселях: круг под пальцем и мягкий бегунок */
  function drawJoystick() {
    const r = glCanvas.getBoundingClientRect();
    if (!r.width || !r.height) return;
    hx.setTransform(W / r.width, 0, 0, H / r.height, 0, 0);
    const R = touch.radius;
    hx.lineWidth = 1.5;
    hx.strokeStyle = 'rgba(214,176,96,0.34)';
    hx.beginPath(); hx.arc(touch.base.x, touch.base.y, R, 0, 6.2832); hx.stroke();
    hx.strokeStyle = 'rgba(214,176,96,0.16)';
    hx.beginPath(); hx.arc(touch.base.x, touch.base.y, R * 0.60, 0, 6.2832); hx.stroke();
    const kx = touch.base.x + touch.nx * R, ky = touch.base.y + touch.ny * R;
    const g = hx.createRadialGradient(kx, ky, 1, kx, ky, 20);
    g.addColorStop(0, 'rgba(250,230,178,0.72)');
    g.addColorStop(1, 'rgba(206,162,82,0.18)');
    hx.fillStyle = g;
    hx.beginPath(); hx.arc(kx, ky, 19, 0, 6.2832); hx.fill();
  }

  /* ------------------------- размер ------------------------- */
  function resize() {
    const vw = Math.max(320, window.innerWidth);
    const vh = Math.max(240, window.innerHeight);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (vw === lastVW && vh === lastVH && dpr === lastDPR) return;
    lastVW = vw; lastVH = vh; lastDPR = dpr;
    applySize();
  }
  function applySize() {
    const vw = Math.max(320, window.innerWidth);
    const vh = Math.max(240, window.innerHeight);

    pickSize();
    pickPx();

    renderer.setPixelRatio(1);
    renderer.setSize(W, H, false);
    rt.setSize(Math.ceil(W / PX), Math.ceil(H / PX));
    postMat.uniforms.uRes.value.set(W, H);
    postMat.uniforms.uPx.value = PX;
    // скан-линии и зерно слабее на большом кадре, иначе рябит
    const fine = Math.min(1, 900 / H);
    postMat.uniforms.uScan.value = 0.05 * fine;
    postMat.uniforms.uGrain.value = GRAIN * fine;
    camera.aspect = W / H;
    camera.updateProjectionMatrix();
    hudCanvas.width = W; hudCanvas.height = H;

    // холст заполняет окно; при жёстком ?res= — вписывается с полями
    let cw = vw, ch = vh;
    if (resOverride) {
      const sc = Math.min(vw / W, vh / H);
      cw = Math.round(W * sc); ch = Math.round(H * sc);
    }
    const left = Math.round((vw - cw) / 2), top = Math.round((vh - ch) / 2);
    [glCanvas, hudCanvas].forEach(function (c) {
      c.style.width = cw + 'px';
      c.style.height = ch + 'px';
      c.style.left = left + 'px';
      c.style.top = top + 'px';
    });
  }
  window.addEventListener('resize', resize);
  window.addEventListener('orientationchange', resize);
  if (window.visualViewport) window.visualViewport.addEventListener('resize', resize);
  resize();

  /* ------------------------- цикл ------------------------- */
  const clock = new THREE.Clock();
  let nextDistant = 16 + Math.random() * 18;
  let sway = 0;
  let sceneTris = 0, sceneCalls = 0;
  let fov = 72;

  let drsAcc = 0, drsN = 0, drsCool = 2;
  function watchPerf(rawDt) {
    if (!IS_TOUCH || params.get('dr') === '0') return;   // ?dr=0 — фиксированное разрешение
    drsAcc += rawDt; drsN++;
    if (drsAcc < 0.9) return;
    const fps = drsN / drsAcc;
    drsAcc = 0; drsN = 0;
    if (elapsed < 2.5) return;            // первый кадр всегда тяжёлый
    if (drsCool > 0) { drsCool--; return; }
    if (fps < 46 && drs > 0.61) {
      drs = Math.max(0.6, drs * 0.86); applySize(); drsCool = 2;
    } else if (fps > 57 && drs < 0.995) {
      drs = Math.min(1, drs * 1.05); applySize(); drsCool = 3;
    }
  }

  function frame() {
    requestAnimationFrame(frame);
    const rawDt = clock.getDelta();
    const dt = Math.min(rawDt, 0.1);
    elapsed += dt;
    watchPerf(rawDt);

    // ---------- ходьба ----------
    let fwd = 0, strafe = 0;
    if (keys.fwd) fwd += 1;
    if (keys.back) fwd -= 1;
    if (keys.right) strafe += 1;
    if (keys.left) strafe -= 1;
    /* джойстик: чем дальше палец от центра, тем быстрее шаг */
    if (touch.mag > 0.08) {
      fwd += -touch.ny * touch.mag;
      strafe += touch.nx * touch.mag;
    }
    const ilen = Math.hypot(fwd, strafe);
    const mag = Math.min(1, ilen);
    if (ilen > 1) { fwd /= ilen; strafe /= ilen; }
    const running = keys.run || touch.mag > 0.94;
    /* у самого края круга шаг плавно переходит в бег */
    const spdMax = (running && touch.mag > 0.94)
      ? WALK + (RUN - WALK) * Math.min(1, (mag - 0.94) / 0.06)
      : (running ? RUN : WALK) * mag;
    const sy = Math.sin(yaw), cy = Math.cos(yaw);
    const wantVX = (-sy * fwd + cy * strafe) * spdMax;
    const wantVZ = (-cy * fwd - sy * strafe) * spdMax;
    const acc = 1 - Math.exp(-dt * (ilen > 0 ? ACCEL : ACCEL * 1.7));
    vx += (wantVX - vx) * acc;
    vz += (wantVZ - vz) * acc;
    if (Math.abs(vx) < 0.02) vx = 0;
    if (Math.abs(vz) < 0.02) vz = 0;

    const oldX = px, oldZ = pz;
    if (walkable(px + vx * dt, pz)) px += vx * dt; else vx = 0;
    if (walkable(px, pz + vz * dt)) pz += vz * dt; else vz = 0;
    const moved = Math.hypot(px - oldX, pz - oldZ);
    bobDist += moved;

    const spd = moved / Math.max(dt, 1e-4);
    const walkBlend = Math.min(1, spd / 1.5);

    const phase = (bobDist / STEP) * Math.PI;
    const bobY = Math.sin(phase) * 0.021 * walkBlend;
    const bobX = Math.cos(phase * 0.5) * 0.012 * walkBlend;
    const roll = Math.cos(phase * 0.5) * 0.0044 * walkBlend;

    // дыхание, когда стоим
    if (!window.__freezeIdle) sway += dt * (0.9 + walkBlend * 0.0);
    const idleY = Math.sin(sway) * 0.004 * (1 - walkBlend);
    const idleRoll = Math.sin(sway * 0.6) * 0.0016 * (1 - walkBlend);

    const lookK = 1 - Math.exp(-dt * LOOK_SMOOTH);
    yaw = wrapAngle(yaw + wrapAngle(yawT - yaw) * lookK);
    pitch += (pitchT - pitch) * lookK;

    // бег слегка расширяет обзор — мягко, без рывка
    const fovT = (running && ilen > 0.05) ? 77 : 72;
    fov += (fovT - fov) * (1 - Math.exp(-dt * 6));
    if (Math.abs(camera.fov - fov) > 0.005) { camera.fov = fov; camera.updateProjectionMatrix(); }

    camera.position.set(px + bobX, EYE + bobY + idleY, pz);
    camera.rotation.set(pitch, yaw, roll + idleRoll);

    const k = Math.floor(bobDist / STEP + 0.0001);
    if (k !== lastStepIdx) {
      if (moved > 0.0005 && elapsed - lastStepAt > 0.22) {
        Snd.step(running ? 1 : 0);
        lastStepAt = elapsed;
      }
      lastStepIdx = k;
    }

    // (этикетки только на стенах)

    // ---------- свет, пыль ----------
    if (level.update) level.update(dt, elapsed);

    if (elapsed > nextDistant) {
      Snd.distant();
      nextDistant = elapsed + 22 + Math.random() * 26;
    }

    if (fade > 0) {
      fade -= dt * 0.75;
      if (fade < 0) fade = 0;
    }
    if (!hintDone && elapsed > 9.0) { hintDone = true; if (hintEl) hintEl.style.opacity = '0.28'; }

    if (!window.__grainFreeze) postMat.uniforms.uTime.value = elapsed;
    postMat.uniforms.uFade.value = fade;

    drawHud();

    renderer.setRenderTarget(rt);
    renderer.clear(true, true, true);
    renderer.render(scene, camera);
    sceneTris = renderer.info.render.triangles;
    sceneCalls = renderer.info.render.calls;
    renderer.setRenderTarget(null);
    renderer.clear(true, true, true);
    renderer.render(postScene, postCam);
  }

  window.__tFirstFrame = performance.now();

  /* ------------------------- отладка ------------------------- */
  window.__look = function (deg, pdeg) {
    yaw = yawT = wrapAngle(deg * Math.PI / 180);
    if (pdeg !== undefined) pitch = pitchT = Math.max(-1.1, Math.min(1.1, pdeg * Math.PI / 180));
  };
  window.__teleport = function (x, z) { px = x; pz = z; };
  window.__walkable = walkable;
  window.__levelProps = level.PROPS;
  window.__dbg = function () {
    return {
      x: +px.toFixed(2), z: +pz.toFixed(2),
      cam: camera.position.toArray().map(function (v) { return +v.toFixed(2); }),
      yaw: +yaw.toFixed(3), pitch: +pitch.toFixed(3),
      elapsed: +elapsed.toFixed(2), fade: +fade.toFixed(2),
      caption: '',
      props: level.PROPS.length,
      paintings: level.paintings.length,
      tris: sceneTris,
      calls: sceneCalls,
      res: [W, H],
      px: PX,
      buf: [rt.width, rt.height],
      dpr: window.devicePixelRatio,
      mobile: IS_TOUCH,
      drs: +drs.toFixed(2),
      touch: touch.active ? +touch.mag.toFixed(2) : 0,
      art: window.__art || null
    };
  };

  /* ?diag=1 — маленькая плашка с состоянием: сколько картин доехало,
     сколько не смогло, разрешение и устройство. Нужна, если на телефоне
     что-то не отрисовалось: скриншот сразу показывает причину. */
  if (params.has('diag')) {
    const d = document.createElement('div');
    d.id = 'diag';
    d.style.cssText = 'position:fixed;left:8px;top:8px;z-index:9;font:11px/1.5 ui-monospace,Menlo,monospace;' +
      'color:#d9c489;background:rgba(0,0,0,.62);padding:6px 8px;border-radius:4px;pointer-events:none;white-space:pre';
    document.body.appendChild(d);
    const isP2 = function (v) { return v > 0 && (v & (v - 1)) === 0; };
    const potCount = function () {
      let pot = 0, npot = 0;
      try {
        Object.keys(TEX.famous).forEach(function (k) {
          const im = TEX.famous[k].image;
          const w = (im && (im.width || im.naturalWidth)) || 0;
          const h = (im && (im.height || im.naturalHeight)) || 0;
          if (!w || !h) return;
          if (isP2(w) && isP2(h)) pot++; else npot++;
        });
      } catch (e) { /* ignore */ }
      return pot + 'P/' + npot + 'N';
    };
    /* Читаем пиксель с самого кадра: яркость крупнейшей картины в поле
       зрения. 0 — значит текстура чёрная (не доехала до видеопамяти),
       а не «её не видно из-за света». */
    const paintProbe = function () {
      try {
        const list = level.paintings;
        if (!list || !list.length) return '—';
        const gl = renderer.getContext();
        const cw = gl.drawingBufferWidth, chh = gl.drawingBufferHeight;
        const canvas = renderer.domElement;
        let best = null, bestA = 0;
        for (let i = 0; i < list.length; i++) {
          const m = list[i], g = m.geometry;
          if (!g || !g.attributes.position) continue;
          g.computeBoundingBox();
          const b = g.boundingBox;
          const c = new THREE.Vector3().addVectors(b.min, b.max).multiplyScalar(0.5)
            .applyMatrix4(m.matrixWorld);
          const v = c.clone().project(camera);
          if (Math.abs(v.x) > 0.85 || Math.abs(v.y) > 0.85 || v.z > 1) continue;
          const size = b.getSize(new THREE.Vector3());
          const area = size.x * size.y + size.z * size.y;
          if (area > bestA) { bestA = area; best = v; }
        }
        if (!best) return '—';
        const X = Math.round((best.x * 0.5 + 0.5) * cw);
        const Y = Math.round((best.y * 0.5 + 0.5) * chh);
        const n = 9, buf = new Uint8Array(4 * n * n);
        gl.readPixels(X - 4, Y - 4, n, n, gl.RGBA, gl.UNSIGNED_BYTE, buf);
        let sum = 0;
        for (let i = 0; i < buf.length; i += 4) sum += buf[i] * 0.3 + buf[i + 1] * 0.6 + buf[i + 2] * 0.1;
        return String(Math.round(sum / (n * n)));
      } catch (e) { return '?'; }
    };
    setInterval(function () {
      const a = window.__art || {};
      d.textContent = 'картины ' + (a.loaded || 0) + '/' + (a.total || 0) + ', ошибок ' + (a.failed || 0) + ', холст ' + paintProbe() +
        '\n' + (navigator.userAgent || '').replace(/^Mozilla\/5\.0 /, '').slice(0, 64) +
        '\n' + (renderer.capabilities.isWebGL2 ? 'WebGL2' : 'WebGL1') + ' max' + renderer.capabilities.maxTextureSize +
        ' · текстур ' + renderer.info.memory.textures + ' · ' + potCount() +
        '\nкадр ' + W + 'x' + H + ' · drs ' + drs.toFixed(2) + ' · ' + sceneCalls + ' · сборка 7';
    }, 900);
  }

  /* тихий счётчик загрузки репродукций: виден только пока картины едут,
     и остаётся, если что-то не доехало — тогда причину видно без консоли */
  (function artBadge() {
    const b = document.createElement('div');
    b.style.cssText = 'position:absolute;left:12px;bottom:calc(10px + env(safe-area-inset-bottom,0px));' +
      'font:10px/1.5 ui-monospace,Menlo,monospace;letter-spacing:.16em;color:#8d7645;' +
      'pointer-events:none;z-index:8;text-shadow:0 0 6px #000;opacity:.9;';
    document.getElementById('stage').appendChild(b);
    let ticks = 0;
    (function tick() {
      const a = window.__art;
      ticks++;
      if (a && a.total) {
        if (a.loaded + a.failed < a.total) {
          b.textContent = 'КАРТИНЫ ' + a.loaded + '/' + a.total + ' · b7';
        } else {
          const gpu = a.gpu ? ' · GPU ' + a.gpu : '';
          b.textContent = 'КАРТИНЫ ' + a.loaded + '/' + a.total +
            (a.failed ? ' · СБОЙ ' + a.failed : ' · ok') + gpu + ' · b7';
          if (a.failed) return;               // со сбоем оставляем навсегда
          setTimeout(function () { b.textContent = ''; }, 12000);
          return;
        }
      } else if (ticks > 40) {
        return;
      }
      setTimeout(tick, 500);
    })();
  })();

  /* Safari иногда молча не доводит часть холстов до видеопамяти: картинка
     загрузилась, а на стене пусто. Форсируем загрузку каждой текстуры и,
     если GL ругнулся, пересоздаём её из того же холста. */
  (function checkArtGpu() {
    let started = false;
    (function tick() {
      const a = window.__art;
      if (!a || !a.total || a.loaded + a.failed < a.total) { setTimeout(tick, 700); return; }
      if (started) return;
      started = true;
      setTimeout(function () {
        try {
          const gl = renderer.getContext();
          while (gl.getError() !== gl.NO_ERROR) { /* сбрасываем старые ошибки */ }
          const seen = Object.create(null);
          level.paintings.forEach(function (m) {
            const mat = m.material;
            const t = mat && mat.map;
            if (!t || seen[t.uuid]) return;
            seen[t.uuid] = 1;
            if (!t.image || !t.image.width || t.image.width < 8) return;
            renderer.initTexture(t);
            if (gl.getError() !== gl.NO_ERROR) {
              const nt = new THREE.CanvasTexture(t.image);
              nt.magFilter = t.magFilter; nt.minFilter = t.minFilter;
              nt.wrapS = t.wrapS; nt.wrapT = t.wrapT;
              nt.generateMipmaps = t.generateMipmaps;
              nt.anisotropy = t.anisotropy;
              nt.needsUpdate = true;
              mat.map = nt;
              mat.needsUpdate = true;
              renderer.initTexture(nt);
              a.gpu = (a.gpu || 0) + 1;
            }
          });
        } catch (e) { /* ignore */ }
      }, 500);
    })();
  })();

  frame();
  window.__ready = true;
})();
