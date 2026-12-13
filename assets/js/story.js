/* An Unfinished Apology — the story after the hero */
(() => {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const root = document.documentElement;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

  /* ---------------- reveal on scroll ---------------- */
  const rvo = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); rvo.unobserve(e.target); } }),
    { rootMargin: '0px 0px -12% 0px', threshold: 0.08 });
  $$('.rv').forEach(el => rvo.observe(el));

  /* ---------------- The stage: one night, twelve moments ----------------
     A fixed 16:9 stage, always showing the full width of the picture. Twelve plates, one per keyframe,
     built offline from the twelve paintings so that every plate shares the ridges of keyframe 01 and
     the branch of 01–08 sits where it sits in 01. Between two plates the change is staggered by region:
     the sky turns first, then the valley's light and mist, then the branch. Fireflies, petals and the seed
     were lifted out of the paintings and travel on a second canvas, so nothing is ever shown twice.
     Scroll position → chapter number f (0 … 11, and a little past 11 for the seed's flight). */
  const IW = 1672, IH = 941, NK = 12;
  const TITLES = [['I', 'Before the Dawn'], ['II', 'Three Grandmas'], ['III', 'The Weight of Silence'], ['IV', 'What Justice Means to Them'],
    ['V', 'A Voice in Their Own Justice'], ['VI', 'The Apology That Never Came'], ['VII', 'From Wound to Memory'], ['VIII', 'What Media Can Carry'],
    ['IX', 'Since 2023'], ['', ''], ['', ''], ['', 'Their stories have reached you. Where will you take them next?']];
  const pad = i => String(i + 1).padStart(2, '0');
  const lowRes = () => innerWidth * Math.min(2, devicePixelRatio || 1) < 1200;
  // which painting each chapter shows: III uses the fourth painting (the one with a single firefly), as IV does
  // IX and the epilogue share the tenth painting
  const PL = i => (i === 2 ? 3 : (i === 8 || i === 10) ? 9 : i);
  const plateSrc = i => `assets/stage/plate-${pad(PL(i))}${lowRes() ? '-960' : ''}.webp`;
  // from VIII to the epilogue the branch is a different branch in every painting: it fades into the landscape and the next grows in, never both at once
  const DIP = () => false;   // from VIII→IX on, each chapter is one whole painting
  const WHOLE = i => i >= 7;
  const bareSrc = i => `assets/stage/bare-${pad(i)}${lowRes() ? '-960' : ''}.webp`;
  const glintSrc = i => `assets/stage/glint-${pad(PL(i))}${lowRes() ? '-960' : ''}.webp`;
  const lerp = (a, b, t) => a + (b - a) * t;
  const smooth = t => t * t * (3 - 2 * t);
  const ss = (a, b, x) => smooth(clamp((x - a) / (b - a), 0, 1));
  const mobile = () => innerWidth < 761;

  // where the picture sits on screen: full width; centred when the screen is wider than 16:9, at the top on a phone held upright
  let R = { x: 0, y: 0, w: 1, h: 1 }, portrait = false;
  function layout() {
    const vw = innerWidth, vh = innerHeight;
    portrait = vw / vh < 0.95;
    const h = vw * IH / IW;
    R = { x: 0, y: portrait ? 0 : (vh - h) / 2, w: vw, h };
    root.classList.toggle('portrait', portrait);
    root.style.setProperty('--stage-h', h.toFixed(1) + 'px');
    root.style.setProperty('--stage-top', Math.max(0, R.y).toFixed(1) + 'px');
  }

  // where the reader is, as a continuous chapter number. Each change takes about one and a half screens of scrolling,
  // centred on the border between two chapters; inside a chapter the picture holds its keyframe exactly.
  const skySecs = $$('[data-sky]');
  function chapterF() {
    const mid = scrollY + innerHeight * 0.5;
    let f = +skySecs[0].dataset.sky, lastEnd = 0;
    for (let k = 1; k < skySecs.length; k++) {
      const a = skySecs[k - 1], b = skySecs[k], va = +a.dataset.sky, vb = +b.dataset.sky;
      if (va === vb) continue;
      const by = b.getBoundingClientRect().top + scrollY;
      const w = clamp(0.3 * Math.min(a.offsetHeight, b.offsetHeight), innerHeight * 0.55, innerHeight * 0.8);
      f += (vb - va) * smooth(clamp((mid - (by - w)) / (2 * w), 0, 1));
      lastEnd = by + w;
    }
    // past the last keyframe: the seed's flight, over one screen
    if (f >= NK - 1) f += clamp((mid - lastEnd) / innerHeight, 0, 1);
    return clamp(f, 0, NK);
  }

  /* ---------- WebGL plates ---------- */
  let glc = $('#stageGL');
  let gl = null, prog = null, U = {}, texMask = null;
  const tex = new Map();          // src → { t: WebGLTexture|null, img, ready }
  const VS = `attribute vec2 p;varying vec2 v;uniform vec4 rect;uniform vec2 res;
    void main(){vec2 px=(p*.5+.5)*res;px.y=res.y-px.y;v=(px-rect.xy)/rect.zw;gl_Position=vec4(p,0.,1.);}`;
  const FS = `precision mediump float;varying vec2 v;
    uniform sampler2D pA,pB,gA,gB,mk,bA,bB;uniform vec3 tr;uniform vec2 zd;uniform float gt,time,tw,below,dip;uniform highp vec4 rect;uniform vec3 bgc;
    float h(vec2 q){return fract(sin(dot(q,vec2(127.1,311.7)))*43758.5453);}
    void main(){
      vec2 uv=clamp(v,vec2(.0005),vec2(.9995));
      vec4 m=texture2D(mk,uv);float wz=m.r;float wl=m.g*(1.-wz);float ws=max(0.,1.-wz-wl);
      vec3 a=texture2D(pA,uv).rgb,b=texture2D(pB,uv).rgb;
      vec3 c=mix(a,b,tr.x)*ws+mix(a,b,tr.y)*wl;
      vec3 z;
      if(dip>.5){vec3 bare=mix(texture2D(bA,uv).rgb,texture2D(bB,uv).rgb,tr.x);z=mix(mix(a,bare,zd.x),b,zd.y);}
      else z=mix(a,b,tr.z);
      c+=z*wz;
      vec2 cell=floor(uv*vec2(240.,135.));float r=h(cell);
      float tk=1.-tw*.5*(.5+.5*sin(time*(.9+r*1.7)+r*40.));
      vec3 g=texture2D(gA,uv).rgb*(1.-gt)+texture2D(gB,uv).rgb*gt;
      c+=g*tk;
      float dy=max(-v.y,v.y-1.)*rect.w;
      if(dy>0.){float lim=v.y>1.?below:160.;c=mix(c,bgc,smoothstep(0.,lim,dy));}
      gl_FragColor=vec4(c,1.);
    }`;
  function initGL() {
    try { gl = glc.getContext('webgl', { alpha: false, antialias: false, premultipliedAlpha: false, preserveDrawingBuffer: false }); } catch (e) { gl = null; }
    if (!gl) return false;
    const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
    try {
      prog = gl.createProgram(); gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error('link');
    } catch (e) { console.warn('stage: WebGL unavailable, using the plain crossfade', e && e.message); gl = null; return false; }
    gl.useProgram(prog);
    const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    ['pA', 'pB', 'gA', 'gB', 'mk', 'bA', 'bB', 'tr', 'zd', 'dip', 'gt', 'time', 'tw', 'below', 'rect', 'res', 'bgc'].forEach(n => U[n] = gl.getUniformLocation(prog, n));
    ['pA', 'pB', 'gA', 'gB', 'mk', 'bA', 'bB'].forEach((n, i) => gl.uniform1i(U[n], i));
    gl.uniform3f(U.bgc, 7 / 255, 12 / 255, 17 / 255);
    glc.addEventListener('webglcontextlost', e => { e.preventDefault(); gl = null; tex.clear(); useFallback(); });
    return true;
  }
  function mkTex(img) {
    const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, img);
    return t;
  }
  function load(src) {
    let e = tex.get(src);
    if (e) return e;
    e = { t: null, img: new Image(), ready: false }; tex.set(src, e);
    e.img.decoding = 'async';
    e.img.onload = () => { e.ready = true; if (gl) e.t = mkTex(e.img); dirty = true; if (reduce) requestAnimationFrame(life); };
    e.img.src = src;
    return e;
  }
  const ensure = i => { if (i >= 0 && i < NK) { load(plateSrc(i)); load(glintSrc(i)); } };
  // the nearest plate that has arrived, so a slow network never shows a blank stage
  function readyPlate(i) {
    for (let d = 0; d < NK; d++) for (const j of [i - d, i + d]) {
      if (j < 0 || j >= NK) continue; const e = tex.get(plateSrc(j)); if (e && e.ready) return { e, j };
    }
    return null;
  }
  let fallback = false;
  function useFallback() {
    fallback = true;
    const c = document.createElement('canvas'); c.className = glc.className; c.id = 'stageGL';
    glc.replaceWith(c); glc = c; sizeLife();
  }

  /* ---------- the living things ---------- */
  const cv = $('#life'), cx = cv.getContext('2d');
  let W = 0, H = 0, dpr = 1;
  function sizeLife() {
    layout();
    dpr = Math.min(2, devicePixelRatio || 1); W = innerWidth; H = innerHeight;
    cv.width = W * dpr; cv.height = H * dpr; cx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const gd = Math.min(1.5, devicePixelRatio || 1);
    glc.width = Math.round(W * gd); glc.height = Math.round(H * gd);
    if (gl) gl.viewport(0, 0, glc.width, glc.height);
    dirty = true;
  }
  // sprite centres and sizes in picture pixels, as they sit in the keyframe they were lifted from
  const SPR = {"s03-p3": [732.5, 695.0, 89, 84], "s06-pa": [597.0, 642.0, 74, 84], "s06-pb": [883.0, 682.0, 74, 64], "s06-f1": [677.0, 460.0, 94, 68], "s06-f2": [762.5, 577.0, 79, 64], "s06-f3": [1092.0, 499.0, 84, 70], "s07-f1": [593.5, 315.0, 121, 90], "s07-f2": [785.0, 510.0, 78, 60], "s07-f3": [1433.0, 430.0, 194, 120], "s07-pa": [600.0, 673.5, 74, 77], "s08-f1": [662.0, 403.5, 136, 107], "s08-f2": [835.0, 518.0, 78, 64], "s08-f5": [942.0, 515.0, 64, 58], "s08-f3": [1273.0, 519.0, 74, 70], "s08-pa": [597.5, 666.0, 69, 72], "s09-q1": [497.0, 248.0, 74, 68], "s09-q2": [596.0, 342.0, 80, 80], "s09-q3": [683.0, 414.0, 82, 76], "s09-q4": [695.0, 524.0, 88, 80], "s10-f4": [592.0, 420.0, 104, 100], "s10-q2": [664.0, 540.5, 84, 77], "s10-q3": [695.0, 617.0, 82, 78], "s10-q4": [795.0, 702.5, 82, 73], "s12-seed": [797.0, 338.0, 186, 204]};
  const sprImg = {};
  const sprite = n => { if (!sprImg[n]) { const im = new Image(); im.decoding = 'async'; im.src = `assets/stage/${n}.webp`; sprImg[n] = im; } return sprImg[n]; };
  // tracks: [t, x, y, alpha, sprite]. At a whole number t the thing is exactly where its keyframe shows it.
  const P = 'petal', Fy = 'fly';
  const TRACKS = [
    // III: one petal leaves the main blossom
    { k: P, keys: [[1.35, 300, 440, 0, 's03-p3'], [1.6, 430, 520, 1], [2, 732.5, 695, 1, 's03-p3'], [2.45, 900, 820, 1], [2.75, 1000, 905, 0]] },
    // VI: two petals fall
    { k: P, keys: [[4.3, 300, 440, 0, 's06-pb'], [4.55, 430, 505, 1], [5, 883, 682, 1, 's06-pb'], [5.5, 1040, 835, 1], [5.75, 1110, 925, 0]] },
    { k: P, keys: [[4.45, 290, 450, 0, 's06-pa'], [4.7, 410, 525, 1], [5, 597, 642, 1, 's06-pa'], [6, 600, 673.5, 1, 's07-pa'], [7, 597.5, 666, 1, 's08-pa'], [7.45, 690, 800, 1], [7.75, 750, 905, 0]] },
    // fireflies rise out of the valley in VI, fly towards the valley in VII, leave light trails in VIII
    { k: Fy, keys: [[4.3, 730, 575, 0, 's06-f1'], [5, 677, 460, 1, 's06-f1'], [6, 593.5, 315, 1, 's07-f1'], [7, 662, 403.5, 1, 's08-f1'], [7.5, 880, 520, .7], [7.8, 990, 565, 0]] },
    { k: Fy, keys: [[4.3, 800, 650, 0, 's06-f2'], [5, 762.5, 577, 1, 's06-f2'], [6, 785, 510, 1, 's07-f2'], [7, 835, 518, 1, 's08-f2'], [7.6, 905, 600, 0]] },
    { k: Fy, keys: [[4.3, 1060, 585, 0, 's06-f3'], [5, 1092, 499, 1, 's06-f3'], [6, 1433, 430, 1, 's07-f3'], [7, 1273, 519, 1, 's08-f3'], [7.6, 1190, 600, 0]] },
    { k: Fy, keys: [[6.4, 965, 600, 0, 's08-f5'], [7, 942, 515, 1, 's08-f5'], [7.6, 1010, 585, 0]] },
    // IX: four petals fall one after another, from the upper left towards the lower right; three are still falling in X
    { k: P, keys: [[7.3, 110, 60, 0, 's09-q1'], [7.55, 260, 140, 1], [8, 497, 248, 1, 's09-q1'], [8.5, 640, 330, 1], [8.75, 720, 385, 0]] },
    { k: P, keys: [[7.4, 120, 95, 0, 's09-q2'], [7.65, 300, 205, 1], [8, 596, 342, 1, 's09-q2'], [9, 664, 540.5, 1, 's10-q2'], [9.5, 760, 700, 1], [9.75, 820, 800, 0]] },
    { k: P, keys: [[7.5, 115, 135, 0, 's09-q3'], [7.75, 330, 262, 1], [8, 683, 414, 1, 's09-q3'], [9, 695, 617, 1, 's10-q3'], [9.5, 780, 760, 1], [9.75, 830, 860, 0]] },
    { k: P, keys: [[7.6, 150, 175, 0, 's09-q4'], [7.82, 380, 330, 1], [8, 695, 524, 1, 's09-q4'], [9, 795, 702.5, 1, 's10-q4'], [9.45, 880, 850, 1], [9.7, 930, 940, 0]] },
    // X: one firefly comes back to the branch, then follows the gold towards the upper right
    { k: Fy, keys: [[8.35, 700, 505, 0, 's10-f4'], [9, 592, 420, 1, 's10-f4'], [9.55, 800, 330, .6], [9.8, 950, 295, 0]] },
    // the epilogue: a single seed leaves the dandelion, and after the keyframe flies away to the upper right
    { k: 'seed', keys: [[10.4, 380, 470, 0, 's12-seed'], [10.65, 500, 420, 1], [11, 797, 338, 1, 's12-seed'], [11.55, 1120, 170, 1], [12, 1560, -80, 0]] }
  ];
  TRACKS.forEach((tr, i) => {
    let last = null; tr.keys.forEach(k => { if (k[4]) last = k[4]; else k[4] = last; });
    tr.ph = i * 1.7;
  });
  const cr = (p0, p1, p2, p3, s) => 0.5 * (2 * p1 + (-p0 + p2) * s + (2 * p0 - 5 * p1 + 4 * p2 - p3) * s * s + (-p0 + 3 * p1 - 3 * p2 + p3) * s * s * s);
  let seedGlow = 0;
  document.addEventListener('seed-release', () => { seedGlow = 1; });

  function drawTracks(f, clock) {
    const sc = R.w / IW;
    TRACKS.forEach(tr => {
      const K = tr.keys; if (f <= K[0][0] || f >= K[K.length - 1][0]) return;
      let i = 0; while (i < K.length - 2 && f > K[i + 1][0]) i++;
      const a = K[i], b = K[i + 1], s = (f - a[0]) / (b[0] - a[0]);
      const p0 = K[Math.max(0, i - 1)], p3 = K[Math.min(K.length - 1, i + 2)];
      let x = cr(p0[1], a[1], b[1], p3[1], s), y = cr(p0[2], a[2], b[2], p3[2], s);
      let al = lerp(a[3], b[3], s);
      if (reduce) {          // no travel: each thing simply appears where its keyframe shows it
        const near = K.find(k => Math.abs(f - k[0]) < 0.35 && k[3] > 0 && Number.isInteger(k[0]));
        if (!near) return; x = near[1]; y = near[2]; al = 1 - Math.abs(f - near[0]) / 0.35;
        drawSprite(near[4], x, y, al, 0, 1, sc); return;
      }
      // a little life when the reader rests: drift, and the fireflies' light breathes
      const bob = tr.k === Fy ? 3 : tr.k === 'seed' ? 2 : 2.2;
      x += Math.sin(clock * 0.7 + tr.ph) * bob; y += Math.cos(clock * 0.9 + tr.ph) * bob * 0.8;
      let rot = 0, sy = 1;
      if (tr.k === P) { rot = 0.55 * Math.sin(Math.PI * s) * Math.sin(2 * Math.PI * s + tr.ph) + Math.sin(clock * 0.8 + tr.ph) * 0.05; sy = 1 - 0.3 * Math.sin(Math.PI * s) * Math.abs(Math.sin(3 * Math.PI * s)); }
      if (tr.k === 'seed') rot = 0.12 * Math.sin(Math.PI * s) * Math.sin(clock * 0.6);
      if (tr.k === Fy) al *= 0.88 + 0.12 * Math.sin(clock * 2.1 + tr.ph);
      if (tr.k === 'seed' && seedGlow > 0) al = Math.min(1, al * (1 + seedGlow));
      if (a[4] === b[4]) drawSprite(a[4], x, y, al, rot, sy, sc);
      else { drawSprite(a[4], x, y, al * (1 - s), rot, sy, sc); drawSprite(b[4], x, y, al * s, rot, sy, sc); }
    });
  }
  function drawSprite(n, x, y, al, rot, sy, sc) {
    if (al <= 0.01) return;
    const im = sprite(n), m = SPR[n]; if (!im.complete || !im.naturalWidth) return;
    const w = m[2] * sc, h = m[3] * sc;
    cx.save(); cx.globalAlpha = clamp(al, 0, 1);
    cx.translate(R.x + x * sc, R.y + y * sc); if (rot) cx.rotate(rot); if (sy !== 1) cx.scale(1, sy);
    cx.drawImage(im, -w / 2, -h / 2, w, h); cx.restore();
  }

  /* ---------- one frame of the stage ---------- */
  let F = 0, dirty = true, clock = 0, tPrev = performance.now(), lastLo = -1, titleI = -1;
  const titleEl = $('#stageTitle'), tNum = $('.stage__num', titleEl), tName = $('.stage__name', titleEl);
  function setTitle(i) {
    if (titleI >= 0 && TITLES[i].join() === TITLES[titleI].join()) return; titleI = i;
    titleEl.classList.add('swap');
    setTimeout(() => { tNum.textContent = TITLES[i][0]; tName.textContent = TITLES[i][1]; titleEl.classList.toggle('epi', !TITLES[i][0]); titleEl.classList.remove('swap'); }, reduce ? 0 : 260);
  }
  function setStage(f) {
    if (f !== F) dirty = true;
    F = f;
    const lo = Math.min(NK - 1, Math.floor(Math.min(f, NK - 1)));
    if (lo !== lastLo) { lastLo = lo; [lo, lo + 1, lo - 1, lo + 2].forEach(ensure); }
    setTitle(clamp(Math.round(Math.min(f, NK - 1)), 0, NK - 1));
  }
  function render() {
    const f = Math.min(F, NK - 1), lo = Math.floor(f), hi = Math.min(NK - 1, lo + 1), u = f - lo;
    if (gl && !fallback) {
      let A = tex.get(plateSrc(lo)), B = tex.get(plateSrc(hi));
      if (!A || !A.ready) { const r = readyPlate(lo); if (!r) return; A = r.e; }
      if (!B || !B.ready) B = A;
      const gA = tex.get(glintSrc(lo)), gB = tex.get(glintSrc(hi));
      if (!texMask) { const e = load('assets/stage/mask.png'); if (e.ready) texMask = e.t; else return; }
      const bind = (unit, t) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); };
      bind(0, A.t); bind(1, B.t);
      bind(2, gA && gA.ready ? gA.t : blackTex()); bind(3, gB && gB.ready ? gB.t : blackTex()); bind(4, texMask);
      const bA = tex.get(bareSrc(lo)), bB = tex.get(bareSrc(hi));
      const dip = DIP(lo) && hi !== lo && bA && bA.ready && bB && bB.ready;
      bind(5, dip ? bA.t : A.t); bind(6, dip ? bB.t : B.t);
      gl.uniform1f(U.dip, dip ? 1 : 0);
      if (WHOLE(lo)) { const v = ss(0.15, 0.85, u); gl.uniform2f(U.zd, v, v); gl.uniform3f(U.tr, v, v, v); }
      else {
        gl.uniform2f(U.zd, ss(0.12, 0.5, u), ss(0.5, 0.88, u));
        gl.uniform3f(U.tr, ss(0.12, 0.7, u), ss(0.22, 0.8, u), ss(0.12, 0.7, u));
      }
      gl.uniform1f(U.gt, ss(0.15, 0.85, u));
      gl.uniform1f(U.time, clock); gl.uniform1f(U.tw, reduce ? 0 : 1);
      const k = glc.width / W;
      gl.uniform4f(U.rect, R.x * k, R.y * k, R.w * k, R.h * k);
      gl.uniform2f(U.res, glc.width, glc.height);
      gl.uniform1f(U.below, (portrait ? 28 : 160) * k);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    } else {
      // without WebGL: the same plates, crossfaded whole on a 2D canvas
      const g = glc.getContext('2d'); if (!g) return;
      const A = tex.get(plateSrc(lo)), B = tex.get(plateSrc(hi)), k = glc.width / W;
      g.fillStyle = '#070c11'; g.fillRect(0, 0, glc.width, glc.height);
      if (A && A.ready) g.drawImage(A.img, R.x * k, R.y * k, R.w * k, R.h * k);
      if (B && B.ready && hi !== lo) { g.globalAlpha = ss(0.15, 0.85, u); g.drawImage(B.img, R.x * k, R.y * k, R.w * k, R.h * k); g.globalAlpha = 1; }
    }
  }
  let black = null;
  function blackTex() {
    if (black) return black;
    black = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, black);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, 1, 1, 0, gl.RGB, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0]));
    return black;
  }
  function life(now) {
    const dt = Math.min(0.05, (now - tPrev) / 1000); tPrev = now;
    if (!reduce) clock += dt;
    seedGlow = Math.max(0, seedGlow - dt * 0.5);
    const show = root.classList.contains('in-story') || scrollY > innerHeight * 0.4;
    if (show) {
      render();
      cx.clearRect(0, 0, W, H);
      drawTracks(F, clock);
    }
    dirty = false;
    if (!reduce && !document.hidden) requestAnimationFrame(life);
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden && !reduce) { tPrev = performance.now(); requestAnimationFrame(life); } });
  if (!initGL()) useFallback();
  sizeLife();
  ensure(0); ensure(1); load('assets/stage/mask.png');
  requestAnimationFrame(life);

  /* ---------------- guide and progress seed ---------------- */
  const hero = $('#top'), story = $('#story'), guideNow = $('#guideNow'), guideBtn = $('#guideBtn'), guideList = $('#guideList'), rail = $('#rail');
  const units = $$('.unit');
  guideBtn.addEventListener('click', () => { const open = guideList.hidden; guideList.hidden = !open; guideBtn.setAttribute('aria-expanded', open); });
  guideList.addEventListener('click', e => { if (e.target.closest('a')) { guideList.hidden = true; guideBtn.setAttribute('aria-expanded', 'false'); } });
  addEventListener('keydown', e => { if (e.key === 'Escape' && !guideList.hidden) { guideList.hidden = true; guideBtn.setAttribute('aria-expanded', 'false'); guideBtn.focus(); } });
  document.addEventListener('click', e => { if (!guideList.hidden && !e.target.closest('#guide')) { guideList.hidden = true; guideBtn.setAttribute('aria-expanded', 'false'); } });
  let lastName = '';
  function updateGuide() {
    const inStory = hero.getBoundingClientRect().bottom < innerHeight * 0.4;
    root.classList.toggle('in-story', inStory);
    let name = 'Prologue', id = '';
    const mid = innerHeight * 0.45;
    units.forEach(u => { if (u.getBoundingClientRect().top < mid) { name = u.dataset.name; id = u.id; } });
    const ep = $('#u10'); if (ep.getBoundingClientRect().top < mid) { name = 'Epilogue'; id = 'u10'; }
    if (name !== lastName) {
      lastName = name; guideNow.textContent = name;
      $$('a', guideList).forEach(a => a.setAttribute('aria-current', a.getAttribute('href') === '#' + id ? 'true' : 'false'));
    }
    const sr = story.getBoundingClientRect();
    rail.style.setProperty('--prog', clamp(-sr.top / (sr.height - innerHeight), 0, 1).toFixed(4));
  }

  /* ---------------- II: focus on the grandmas ---------------- */
  const gms = $$('.gm');
  function updateGmFocus() {
    const h = innerHeight, c = v => Math.max(0, Math.min(1, v));
    // fades in as a block rises from the bottom edge to 40% of the window, fades out as it leaves: the grandmas, the circles of III, and the seed's journey in VII
    const span = (a, b) => { if (!a || !b) return 0; const top = a.getBoundingClientRect().top, bot = b.getBoundingClientRect().bottom; return Math.min(c((h - top) / (h * 0.6)), c(bot / (h * 0.6))); };
    const ringBox = document.getElementById('rings');
    const jBox = document.getElementById('journey');
    const f = Math.max(span(gms[0], gms[gms.length - 1]), span(ringBox, ringBox), span(jBox, jBox)), e = f * f * (3 - 2 * f);
    root.style.setProperty('--gmf', e.toFixed(3));
    root.classList.toggle('gm-focus', e > 0.5);
  }

  /* ---------------- I: timeline ---------------- */
  /* Each entry: d = date, approx = an approximate period rather than a documented date,
     kind = history | research | beyond, label = optional kicker, p = paragraphs (HTML),
     cite = 'id@where;id@where' read by cite.js against window.REFS. */
  const T = [
    { d: 'Early 1931–1945', approx: 1, kind: 'history', p: ['Japanese Imperial forces coerce girls and women into military “comfort stations” across Asia and the Pacific.'],
      cite: 'qiu2014;shanghai2018' },
    { d: 'Post-1945', label: 'Decades of silence', approx: 1, kind: 'history', p: ['Many survivors remain silent for decades. Patriarchal norms, social stigma, cultural conventions and political barriers prevent their stories from being heard.'],
      cite: 'qiu2014' },
    { d: '1946–1948', kind: 'history', p: ['The International Military Tribunal for the Far East, also known as the Tokyo Trial, fails to bring justice and reparations to the victims through legal means.'],
      cite: 'henry2013' },
    { d: '14 August 1991', kind: 'history', p: ['Kim Hak-sun becomes the first Korean survivor to publicly testify about her experiences in the Japanese military’s system of sexual slavery. Her testimony helps bring this history into public awareness.'],
      cite: 'jad2017' },
    { d: 'Early 1990s', approx: 1, kind: 'history', p: ['The Comfort Women Redress Movement, initiated by South Korean and Japanese scholars and women’s groups, draws worldwide attention to the issue and creates a public space for survivors to share their wartime memories.'],
      cite: 'qiu2014' },
    { d: '8 January 1992', kind: 'history', p: ['The first Wednesday demonstration takes place outside the Japanese Embassy in Seoul. Survivors and activists demand justice, acknowledgement and reparations.'],
      cite: 'kt2011' },
    { d: 'December 2011', kind: 'history', p: ['The 1,000th Wednesday demonstration takes place in Seoul. A memorial statue is installed facing the Japanese Embassy, bringing the survivors’ stories into public space.'],
      cite: 'kt2011;jt2011' },
    { d: 'December 2015', kind: 'history', p: ['Japan and South Korea announce an agreement involving an apology and financial compensation. The apology is criticised as mere words and a strategic geopolitical deal lacking acknowledgement of the facts and acceptance of responsibility.'],
      cite: 'tolbert2016;un2005' },
  ];
  /* Set aside on 13 December 2026: the film and research entries, taken out of the timeline
     so it covers only the survivors' history. Kept here, unused, to be placed elsewhere later. */
  const T_FILM_RESEARCH = [
    { d: '2016', kind: 'history', p: ['After seven years of production, Canadian filmmaker Tiffany Hsiung releases <i>The Apology</i>, documenting the lives and stories of three survivors from South Korea, China and the Philippines. Grandma Adela passes away during filming.',
        'The film brings the grandmas’ stories and their pursuit of justice to a wider audience.'],
      cite: 'hsiung2016' },
    { d: '31 March 2023', kind: 'research', p: ['My master’s thesis, <i>Documentary as a Medium to Advance a Public Apology to Comfort Women in a Transitional Justice Context</i>, examines how documentary and carrier groups can contribute to victim-centred justice and reparations.',
        'As part of this research, I interviewed Tiffany Hsiung to explore how the grandmas and she understand justice, and how documentary can contribute to transitional justice and social change.'],
      cite: 'hsiung2023pc' },
    { d: '2023', label: 'Three decades on', kind: 'research', p: ['More than three decades have passed since the first Wednesday demonstration. In the interview, Tiffany Hsiung estimates that around 86 commemorative statues exist worldwide, creating public spaces for remembrance, education and participation.'],
      cite: 'hsiung2023pc' },
    { d: '2023', label: 'What the research finds', kind: 'research', p: ['The research finds that survivors have had little part in designing the justice and reparations meant for them. <i>The Apology</i> creates new narratives in which the grandmas move from passive receivers to active seekers of justice.',
        'A public apology must be victim-centred and truthful, or it remains a political gesture. Documentary makers, audiences and all of us can become carrier groups: by listening, remembering and sharing, we help push for justice and social change.'],
      cite: '' }
  ];
  const KIND = { history: '', research: 'The research', beyond: 'Beyond the research' };
  const tlList = $('#tlList'), tlTrack = $('#tlTrack'), tl = $('#tl');
  tlList.innerHTML = T.map(e => {
    const ids = e.cite ? e.cite.split(';') : [], kick = e.label || KIND[e.kind];
    return `<li class="tl--${e.kind}${e.approx ? ' approx' : ''}${e.finale ? ' tl--finale' : ''}"><p class="tl__k"${kick ? '' : ' aria-hidden="true"'}>${kick || '&nbsp;'}</p><p class="tl__d${e.d.length > 18 ? ' tl__d--long' : ''}">${e.d}${e.approx ? '<span class="sr-only"> (approximate period)</span>' : ''}</p>`
      + (e.finale ? `<div class="tl__t fin"><p class="fin__over">${e.over}</p><p class="fin__num">${e.num}</p><p class="fin__lead">${e.lead}</p>`
        + `<ul class="fin__rows">${e.rows.map(([c, n]) => `<li><span class="fin__n">${n}</span><span class="fin__c">${c}</span></li>`).join('')}</ul><p class="fin__note">${e.note}</p>`
        + `<button type="button" class="cite" data-cite="${e.cite}">Source</button><p class="fin__close">${e.close}</p></div></li>` : '')
      + (e.finale ? '' : `<div class="tl__t">${e.p.map(x => `<p>${x}</p>`).join('')}${ids.length ? `<button type="button" class="cite" data-cite="${ids.join(';')}">${ids.length > 1 ? 'Sources' : 'Source'}</button>` : ''}</div></li>`);
  }).join('');
  tl.style.setProperty('--tl-h', (T.length * 22 + 40) + 'vh');
  const tlItems = $$(':scope > li', tlList);
  function updateTimeline() {
    const r = tl.getBoundingClientRect(), stage = innerHeight;
    const p = clamp(-r.top / (r.height - stage), 0, 1);
    const f = p * (T.length - 1);
    const i = Math.floor(f), t = f - i;
    const a = tlItems[i].offsetLeft, b = (tlItems[i + 1] || tlItems[i]).offsetLeft;
    const base = innerWidth * (innerWidth < 761 ? 0.12 : 0.36);
    // the closing figure slides to the centre of the screen as it arrives
    const last = tlItems[tlItems.length - 1], centred = (innerWidth - last.offsetWidth) / 2;
    const k = clamp(f - (T.length - 2), 0, 1), anchor = base + (Math.max(centred, innerWidth * 0.06) - base) * k * k * (3 - 2 * k);
    tlTrack.style.transform = `translate3d(${(anchor - (a + (b - a) * t)).toFixed(1)}px,0,0)`;
    tlItems.forEach((li, k) => li.classList.toggle('lit', k <= f + 0.35));
  }

  /* ---------------- scrollytelling steps ---------------- */
  const stepUpdaters = [];
  function steps(id, draw) {
    const box = $('#' + id), ss = $$('.step', box);
    let cur = -1;
    const set = k => { if (k === cur) return; cur = k; ss.forEach((s, j) => s.classList.toggle('on', j === k)); draw(k); };
    // the active step is the last one whose top has passed 55% of the screen, read on every frame
    stepUpdaters.push(() => { const line = innerHeight * 0.55; let k = 0; ss.forEach((s, j) => { if (s.getBoundingClientRect().top < line) k = j; }); set(k); });
    set(0);
  }

  /* III: rings of silence (an original visualisation adapted from the thesis findings) */
  const ringSvg = $('#ringSvg');
  const RN = [[], ['Her closest', 'relationships'], ['Her family'], ['Community'], ['Institutions and law']];
  ringSvg.innerHTML = [4, 3, 2, 1, 0].map(i => `<circle data-r="${i}" cx="300" cy="300" r="${56 + i * 58}" fill="none"/>`).join('') +
    [1, 2, 3, 4].map(i => `<text data-t="${i}" x="300" y="${300 - (56 + i * 58) + 22}" text-anchor="middle">${RN[i].map((w, n) => `<tspan x="300" dy="${n ? 14 : 0}">${w}</tspan>`).join('')}</text>`).join('') +
    `<circle class="rings__me" cx="300" cy="300" r="7" fill="var(--act)"/><text x="300" y="340" text-anchor="middle" data-t="0">Herself</text>`;
  steps('rings', k => {
    const rest = k >= 5; // all five revealed: labels and text fade, the circles stay as a quiet trace
    ringSvg.classList.toggle('rings--rest', rest);
    $('#rings').classList.toggle('is-rest', rest);
    $$('circle[data-r]', ringSvg).forEach(c => {
      const i = +c.dataset.r, on = i <= k, cur = i === k && !rest;
      c.setAttribute('stroke', cur ? 'rgba(217,183,132,.9)' : on ? 'rgba(242,235,221,' + (rest ? .22 : .42) + ')' : 'rgba(242,235,221,.14)');
      c.setAttribute('stroke-width', cur ? 2.2 : 1);
      c.setAttribute('stroke-dasharray', on ? 'none' : '3 6');
      c.setAttribute('fill', cur ? 'rgba(217,183,132,.06)' : on && !rest ? 'rgba(242,235,221,.02)' : 'none');
    });
    $$('text[data-t]', ringSvg).forEach(t => { const i = +t.dataset.t; t.setAttribute('fill', i === k ? 'rgba(217,183,132,.95)' : i < k ? 'rgba(242,235,221,.6)' : 'rgba(242,235,221,.22)'); });
  });

  // after the fifth layer: the circles, their note and the fifth text fade together, driven by the same scroll position
  {
    const box = $('#rings'), fig = $('.scrolly__fig', box), last = $('.step[data-step="4"]', box);
    const ps = $$('p', last), lastP = ps[ps.length - 1];
    stepUpdaters.push(() => {
      const h = innerHeight, top = last.getBoundingClientRect().top, pb = lastP.getBoundingClientRect().bottom;
      // full while the last line sits below 62% of the window; gone once it has risen to 30%
      const t = top < h ? Math.max(0, Math.min(1, (pb - h * 0.30) / (h * 0.32))) : 1;
      const v = (t * t * (3 - 2 * t)).toFixed(3);
      fig.style.opacity = v; last.style.setProperty('--fade', v);
    });
  }

  /* VII: one seed's journey */
  const js = $('#journeySvg');
  const NODES = [[90, 470], [200, 330], [330, 380], [430, 220], [520, 100]];
  const NN = ['The event', 'A claim', 'Carriers', 'A new narrative', 'Shared memory'];
  const pathD = 'M90 470 C 140 380, 160 330, 200 330 S 290 400, 330 380 S 400 250, 430 220 S 490 130, 520 100';
  let sd = 3; const rr = () => (sd = sd * 16807 % 2147483647) / 2147483647;
  const many = Array.from({ length: 34 }, () => [520 + (rr() - 0.5) * 300, 100 + (rr() - 0.3) * 260, rr() * 360]);
  js.innerHTML = `<path id="jp" d="${pathD}" fill="none" stroke="rgba(242,235,221,.22)" stroke-width="1.2" stroke-dasharray="2 7"/>
    <path id="jpOn" d="${pathD}" fill="none" stroke="rgba(242,235,221,.75)" stroke-width="1.4"/>` +
    NODES.map(([x, y], i) => `<circle class="stage-dot" data-n="${i}" cx="${x}" cy="${y}" r="5"/><text data-n="${i}" x="${x + (i === 4 ? -12 : 14)}" y="${y + (i % 2 ? -14 : 24)}" text-anchor="${i === 4 ? 'end' : 'start'}">${NN[i]}</text>`).join('') +
    `<g id="many">${many.map(([x, y, r]) => `<image href="assets/images/seed-01.png" x="${(x - 9).toFixed(0)}" y="${(y - 13).toFixed(0)}" width="18" height="26" transform="rotate(${r.toFixed(0) % 50 - 25} ${x.toFixed(0)} ${y.toFixed(0)})" opacity="0"/>`).join('')}</g>
    <image id="jSeed" href="assets/images/seed-02.png" width="40" height="56" x="-20" y="-48"/>`;
  const jp = $('#jp', js), jOn = $('#jpOn', js), jSeed = $('#jSeed', js), L = jp.getTotalLength();
  const nodeLen = NODES.map(([x, y]) => { let best = 0, bd = 1e9; for (let l = 0; l <= L; l += 2) { const p = jp.getPointAtLength(l), d = (p.x - x) ** 2 + (p.y - y) ** 2; if (d < bd) { bd = d; best = l; } } return best; });
  jOn.style.strokeDasharray = L; let jCur = 0, jAnim = 0;
  const placeSeed = l => { const p = jp.getPointAtLength(l); jSeed.setAttribute('transform', `translate(${p.x.toFixed(1)} ${p.y.toFixed(1)}) rotate(${(Math.sin(l / 40) * 10).toFixed(1)})`); jOn.style.strokeDashoffset = (L - l).toFixed(1); };
  placeSeed(0);
  steps('journey', k => {
    const to = nodeLen[k], from = jCur; cancelAnimationFrame(jAnim);
    const t0 = performance.now(), dur = reduce ? 1 : 1100;
    const run = now => { const t = clamp((now - t0) / dur, 0, 1), e = 1 - Math.pow(1 - t, 3); jCur = from + (to - from) * e; placeSeed(jCur); if (t < 1) jAnim = requestAnimationFrame(run); };
    jAnim = requestAnimationFrame(run);
    $$('.stage-dot', js).forEach(c => { const i = +c.dataset.n; c.setAttribute('fill', i <= k ? (i === 4 && k === 4 ? 'var(--act)' : 'rgba(242,235,221,.9)') : 'rgba(242,235,221,.2)'); c.setAttribute('r', i === k ? 7 : 5); });
    $$('text[data-n]', js).forEach(t => t.setAttribute('fill', +t.dataset.n <= k ? 'rgba(242,235,221,.88)' : 'rgba(242,235,221,.3)'));
    $$('#many image', js).forEach((im, i) => { im.style.transition = `opacity .8s ${reduce ? 0 : (i * 0.03).toFixed(2)}s`; im.setAttribute('opacity', k === 4 ? 0.75 : 0); });
  });

  /* IX: the survivors still living, country by country (September 2026) */
  const WORLD = [['China', 6, ''], ['South Korea', 5, ''], ['The Philippines', 5, ''], ['Indonesia', 20, '~'], ['Timor-Leste', 1, '']];
  const dots = $('#dots'), dotsN = $('#dotsN');
  dots.innerHTML = WORLD.map(([c, n, pre], g) => `<div class="world__row" data-g="${g}"><p class="world__c">${c}<span>${pre}${n}</span></p><div class="world__dots">${'<i></i>'.repeat(n)}</div></div>`).join('');
  const rows = $$('.world__row', dots);
  let shown = 0, nAnim = 0;
  const countTo = (v, pre = '') => { cancelAnimationFrame(nAnim); const from = shown, t0 = performance.now(), dur = reduce ? 1 : 1100;
    const run = now => { const t = clamp((now - t0) / dur, 0, 1); shown = Math.round(from + (v - from) * (1 - Math.pow(1 - t, 3))); dotsN.textContent = (t === 1 ? pre : '') + shown; if (t < 1) nAnim = requestAnimationFrame(run); }; nAnim = requestAnimationFrame(run); };
  steps('count', k => {
    // three steps: Grandma Gil's death (the lights wait, dimmed), the 37 still living, then the number no one knows
    rows.forEach(r => r.classList.remove('on'));
    rows.forEach(r => r.classList.toggle('dim', k === 0));
    dots.classList.toggle('unknown', k === 2);
    if (k === 0) { cancelAnimationFrame(nAnim); shown = 0; dotsN.textContent = ''; }
    else if (k === 2) { cancelAnimationFrame(nAnim); shown = 37; dotsN.textContent = '37 + ?'; }
    else countTo(37);
    // on phones the active text is shown in a caption under the lights, so it never scrolls across them
    const cap = $('#countCap'), src = $$('#count .step')[k];
    if (cap && src) { cap.classList.add('swap'); clearTimeout(cap._t); cap._t = setTimeout(() => { cap.innerHTML = src.innerHTML; cap.classList.remove('swap'); }, cap.innerHTML ? 220 : 0); }
  });
  // after the last step: the dots, the number and the last text fade together, driven by the same scroll position
  {
    const box = $('#count'), fig = $('.scrolly__fig', box), last = $('.step[data-step="2"]', box);
    const ps = $$('p', last), lastP = ps[ps.length - 1];
    stepUpdaters.push(() => {
      const h = innerHeight, top = last.getBoundingClientRect().top, pb = lastP.getBoundingClientRect().bottom;
      const t = top < h ? Math.max(0, Math.min(1, (pb - h * 0.30) / (h * 0.32))) : 1;
      const v = (t * t * (3 - 2 * t)).toFixed(3);
      fig.style.opacity = v; last.style.setProperty('--fade', v);
    });
  }

  /* ---------------- IV: guess ---------------- */
  const G = {
    money: 'Many people assume so. But in the film the grandmas almost never mention money. Above everything else, they asked for an official, sincere apology.',
    apology: 'Yes. Above everything else, the grandmas asked for an official, sincere apology from the Japanese government.',
    trial: 'Accountability matters to them, but it is not first. Above everything else, the grandmas asked for an official, sincere apology.',
    forget: 'The opposite. They spent their last decades making sure no one forgets. Above everything else, they asked for an official, sincere apology.'
  };
  $('#guess').addEventListener('click', e => {
    const b = e.target.closest('button[data-g]'); if (!b) return;
    $$('#guess button').forEach(x => { x.setAttribute('aria-pressed', x === b); x.classList.toggle('right', x.dataset.g === 'apology'); });
    $('#guessOut').textContent = G[b.dataset.g];
    $('#guessSkip').hidden = true;
  });
  $('#guessSkip').addEventListener('click', () => {
    $$('#guess button[data-g]').forEach(x => x.classList.toggle('right', x.dataset.g === 'apology'));
    $('#guessOut').textContent = 'Above everything else, the grandmas asked for an official, sincere apology from the Japanese government.';
    $('#guessSkip').hidden = true;
  });

  /* ---------------- V: continuum ---------------- */
  const LV = [
    ['Reparative justice', 'Victims are passive receivers.', 'An administrative package, often a lump sum or existing services, the same for everyone. The 2015 agreement looked like this.'],
    ['Restorative justice', 'Victims define what reparation should be.', 'All stakeholders take part, and the victims set the terms. The grandmas have done this: they have said clearly what they want, how, and from whom.'],
    ['Civic justice', 'Victims design and carry out the programme with the government.', 'Reparation is not only about addressing past harm, but also about rebuilding society through dialogue between survivors and the state.</p><p>Yet one question remains unanswered in my research: to what extent have the grandmas been involved in shaping their own reparation processes?'],
    ['Socioeconomic justice', 'Victims negotiate the inequalities behind the harm.', 'It remedies the deep gender and economic inequality that made the abuse possible. This is the furthest point on the continuum.']
  ];
  const cont = $('#cont'), range = $('#contRange'), ctext = $('#contText');
  function setCont(v, where) {
    cont.style.setProperty('--v', (v / 3 * 100).toFixed(2) + '%');
    if (where) {
      ctext.innerHTML = `<h3>Where the grandmas stand</h3><p class="who">Between reparative and restorative</p><p>They have defined what justice should be, but no one has asked them to help shape it. A victim-centred apology needs them further along.</p>`;
      range.setAttribute('aria-valuetext', 'Where the grandmas stand: between reparative and restorative justice');
    } else {
      const k = Math.round(v), l = LV[k];
      ctext.innerHTML = `<h3>${l[0]}</h3><p class="who">${l[1]}</p><p>${l[2]}</p>`;
      range.setAttribute('aria-valuetext', l[0]);
    }
  }
  range.addEventListener('input', () => { cont.classList.remove('animating'); setCont(+range.value); });
  $('#contWhere').addEventListener('click', () => { cont.classList.add('animating'); range.value = 0.55; setCont(0.55, true); });
  setCont(0);

  /* ---------------- VI: the letter ---------------- */
  const C = [
    ['A', 'What an apology must include', 'The four elements the apology itself has to contain.'],
    ['It names the wrong that was done', 'no', 'It stayed vague about what was done and the truth of what happened (Tolbert).'],
    ['It truthfully admits responsibility', 'no', 'It lacked “acknowledgement of the facts and acceptance of responsibility”, the UN’s own criterion.'],
    ['It expresses remorse with respect and dignity', 'part', 'Words of apology were said, but survivors and the public experienced them as “mere words” and a geopolitical deal.'],
    ['It guarantees it will not happen again', 'na', 'Not assessed in the thesis.'],
    ['B', 'What makes an apology work', 'How the apology is made, delivered and shared with the victims.'],
    ['It comes as soon as possible', 'part', 'The thesis argues that timing is no longer critical; what matters now is careful, sincere consideration.'],
    ['It shows careful, sincere consideration', 'no', 'It was seen as a strategic deal rather than a considered act.'],
    ['It is delivered by the right person, with authority', 'na', 'Not assessed in the thesis.'],
    ['Its content and form are negotiated with the victims', 'no', 'No dialogue with survivors about its design is shown in the film or the interview.'],
    ['Victims take part in planning and delivering it', 'no', 'The grandmas were never invited into the process.']
  ];
  const STW = { no: 'Not met', part: 'Partly met', na: 'Not assessed' };
  const ICON = { no: '✕', part: '<svg viewBox="0 0 12 12" width="11" height="11"><circle cx="6" cy="6" r="5" fill="none" stroke="currentColor" stroke-width="1.4"/><path d="M6 1a5 5 0 0 0 0 10z" fill="currentColor"/></svg>', na: '–' };
  const tally = { no: 0, part: 0, na: 0 }; C.forEach(r => { if (STW[r[1]]) tally[r[1]]++; });
  const total = tally.no + tally.part + tally.na;
  let row = 0;
  $('#letterList').innerHTML = C.map(r => STW[r[1]]
    ? `<li style="--dl:${(row++ * 0.12).toFixed(2)}s"><span class="letter__c">${r[0]}</span><span class="letter__st ${r[1]}"><i aria-hidden="true">${ICON[r[1]]}</i>${STW[r[1]]}</span><span class="letter__why">${r[2]}</span></li>`
    : `<li class="grp"><span class="grp__k">${r[0]}</span><span class="grp__t">${r[1]}</span><span class="grp__d">${r[2]}</span></li>`).join('');
  $('#letterSum').innerHTML = `<span class="sum__lead">Of ${total} criteria, none is fully met.</span>` +
    `<span class="sum__n no"><i aria-hidden="true">✕</i>${tally.no} not met</span><span class="sum__n part"><i aria-hidden="true">${ICON.part}</i>${tally.part} partly met</span><span class="sum__n na"><i aria-hidden="true">–</i>${tally.na} not assessed</span>`;
  const hold = $('#hold2015'), letter = $('#letter');
  hold.addEventListener('click', () => { const on = !letter.classList.contains('held'); letter.classList.toggle('held', on); hold.setAttribute('aria-pressed', on); hold.textContent = on ? 'Put the agreement away' : 'Hold up the 2015 agreement';
    if (on) { const first = $('.letter__list li:not(.grp)'); const r = first.getBoundingClientRect(); if (r.top < 120 || r.top > innerHeight * 0.7) scrollTo({ top: scrollY + r.top - 160, behavior: reduce ? 'auto' : 'smooth' }); } });

  /* ---------------- IX: since 2023 ---------------- */
  // the dated news list was removed at the author's request

  /* ---------------- X: carry ---------------- */
  const A = [
    ['watch', 'Watch <i>The Apology</i>, and listen to the grandmas'],
    ['talk', 'Tell one person about this history'],
    ['visit', 'Visit a memorial or museum near me'],
    ['read', 'Read a collection of survivors’ testimonies'],
    ['support', 'Support an organisation working for survivors'],
    ['speak', 'Speak up when someone denies or mocks this history']
  ];
  const acts = $('#acts'), actForm = $('#actForm'), actMsg = $('#actMsg'), actSeeds = $('#actSeeds'), actBox = $('#act');
  acts.insertAdjacentHTML('beforeend', A.map(([id, t]) => `<label><input type="checkbox" name="act" value="${id}"><span>${t}</span></label>`).join(''));
  let mine = [], released = false, db = null, uid = null, pledges = null, myT = 0;
  try { const v = localStorage.getItem('ua-acts'); if (v) mine = JSON.parse(v).filter(a => A.some(x => x[0] === a)); } catch (e) { }
  const syncChecks = () => { $$('input', acts).forEach(i => { i.checked = mine.includes(i.value); }); actBox.classList.toggle('ready', $$('input:checked', acts).length > 0); };
  acts.addEventListener('change', () => actBox.classList.toggle('ready', $$('input:checked', acts).length > 0));
  if (mine.length) { syncChecks(); released = true; }

  // the shared count was removed at the author's request: only your own seed is drawn
  function drawSky() { if (mine.length && !$('img.mine', actSeeds) && released) placeMine(false); }
  function placeMine(fly) {
    let im = $('img.mine', actSeeds);
    if (!im) { im = new Image(); im.src = 'assets/images/seed-02.png'; im.alt = ''; im.className = 'mine'; actSeeds.appendChild(im); }
    const scene = $('.act__scene').getBoundingClientRect(), head = $('.act__flower').getBoundingClientRect();
    const sx = (head.left + head.width * 0.45 - scene.left) / scene.width * 100, sy = (head.top + head.height * 0.18 - scene.top) / scene.height * 100;
    const ex = 70, ey = 14;
    im.style.left = ex + '%'; im.style.top = ey + '%';
    if (fly && !reduce && im.animate) {
      const dx = (sx - ex) * scene.width / 100, dy = (sy - ey) * scene.height / 100;
      im.animate([
        { transform: `translate(${dx}px,${dy}px) rotate(0deg)`, opacity: 0 },
        { transform: `translate(${dx * 0.6}px,${dy * 0.55 - 30}px) rotate(-18deg)`, opacity: 1, offset: 0.35 },
        { transform: `translate(${dx * 0.25}px,${dy * 0.2 + 10}px) rotate(12deg)`, offset: 0.7 },
        { transform: 'translate(0,0) rotate(-6deg)', opacity: 1 }
      ], { duration: 3200, easing: 'cubic-bezier(.3,.6,.3,1)' });
    }
  }
  // on phones the dandelion scene sits above the form, out of view: seeds rise from the button itself
  function seedBurst(btn) {
    if (!btn || innerWidth > 760) return;
    const r = btn.getBoundingClientRect(), layer = document.createElement('div');
    layer.className = 'seed-burst'; layer.setAttribute('aria-hidden', 'true'); document.body.appendChild(layer);
    const n = reduce ? 3 : 9;
    for (let i = 0; i < n; i++) {
      const im = new Image(); im.src = 'assets/images/seed-0' + (1 + i % 3) + '.png'; im.alt = '';
      const x0 = r.left + r.width * (0.25 + 0.5 * Math.random()), y0 = r.top + r.height * 0.3;
      im.style.left = x0 + 'px'; im.style.top = y0 + 'px'; if (i === 0) im.className = 'mine';
      layer.appendChild(im);
      const dx = (Math.random() - 0.35) * innerWidth * 0.8, dy = -(r.top + 120 + Math.random() * innerHeight * 0.3);
      const rot = (Math.random() - 0.5) * 70, dur = reduce ? 1200 : 3600 + Math.random() * 1800, delay = reduce ? 0 : i * 140;
      if (im.animate) im.animate([
        { transform: 'translate(-50%,-50%) translate(0,0) rotate(0deg) scale(.6)', opacity: 0 },
        { transform: `translate(-50%,-50%) translate(${dx * 0.25}px,${dy * 0.2}px) rotate(${-rot * 0.5}deg) scale(1)`, opacity: 1, offset: 0.18 },
        { transform: `translate(-50%,-50%) translate(${dx * 0.7}px,${dy * 0.6}px) rotate(${rot}deg) scale(1)`, opacity: 0.95, offset: 0.65 },
        { transform: `translate(-50%,-50%) translate(${dx}px,${dy}px) rotate(${rot * 1.4}deg) scale(.9)`, opacity: 0 }
      ], { duration: dur, delay, easing: 'cubic-bezier(.25,.6,.35,1)', fill: 'both' });
    }
    setTimeout(() => layer.remove(), reduce ? 1600 : 6500);
  }
  actForm.addEventListener('submit', async e => {
    e.preventDefault();
    const v = $$('input:checked', acts).map(i => i.value);
    if (!v.length) { actMsg.textContent = 'Choose at least one thing you will carry first.'; return; }
    const first = !mine.length; mine = v; released = true;
    try { localStorage.setItem('ua-acts', JSON.stringify(v)); } catch (er) { }
    placeMine(true);
    seedBurst(e.submitter || $('button[type=submit]', actForm));
    document.dispatchEvent(new Event('seed-release'));
    actMsg.textContent = first ? 'Your seed is on the wind. Thank you for carrying this story.' : 'Your choices are updated. Thank you.';
    drawSky();
    // the shared tally is used only to tell you your place; no count or name is shown
    if (db && uid) {
      try {
        if (!myT) myT = Date.now();
        await db.doc('pledges/' + uid).set({ as: v, t: myT });
        if (first && pledges) {
          const n = 1 + pledges.filter(p => p.id !== uid && p.t < myT).length;
          actMsg.textContent = `Your seed is on the wind. You are the ${ordinal(n)} person to have chosen to share this story.`;
        }
      } catch (er) { }
    }
  });
  const ordinal = n => n + ((n % 100 >= 11 && n % 100 <= 13) ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' }[n % 10] || 'th'));
  drawSky();
  (async () => {
    try {
      if (!window.claude || !window.claude.use) return;
      const [dd, u] = await Promise.all([window.claude.use('db'), window.claude.use('user')]);
      if (!dd || !u) return;
      uid = await u.id(); if (!uid) return; db = dd;
      db.collection('pledges').onSnapshot(snap => {
        pledges = [];
        snap.docs.forEach(x => { const dt = x.data() || {}; const as = (dt.as || []).filter(a => A.some(y => y[0] === a)); if (!as.length) return;
          const t = +dt.t || 0; pledges.push({ id: x.id, t });
          if (x.id === uid) { if (!myT) myT = t; if (!mine.length) { mine = as; released = true; syncChecks(); } } });
      }, () => { });
    } catch (e) { db = null; }
  })();

  /* ---------------- loop ---------------- */
  let ticking = false, lastY = scrollY;
  function frame() {
    ticking = false; setStage(chapterF()); if (reduce) requestAnimationFrame(life); updateGuide(); updateTimeline(); updateGmFocus(); stepUpdaters.forEach(f => f());
    const y = scrollY; if (Math.abs(y - lastY) > 6) { root.classList.toggle('scroll-down', y > lastY); lastY = y; }
    const ar = actBox.getBoundingClientRect(); root.classList.toggle('in-act', ar.top < innerHeight * 0.6 && ar.bottom > innerHeight * 0.3);
  }
  addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(frame); } }, { passive: true });
  addEventListener('resize', () => { sizeLife(); frame(); });
  frame();
})();
