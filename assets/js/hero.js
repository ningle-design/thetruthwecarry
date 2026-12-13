/* An Unfinished Apology — hero interaction
   A dandelion releases a few seeds when the visitor hovers, taps or presses the button over its head. */
(() => {
  const SEED_IMAGES = ['assets/images/seed-01.png', 'assets/images/seed-02.png', 'assets/images/seed-03.png'];
  const SEED_WIDTHS = [184, 170, 129];          // natural widths, at the same scale as dandelion.png (547px wide)
  const MAX_SEEDS = 20;                         // limit on seeds in the air at once
  const COOLDOWN = 1400;                        // ms between releases
  const AMBIENT = 3;                            // seeds already in the air when the page opens

  const root = document.documentElement;
  root.classList.replace('no-js', 'js');
  const hero = document.getElementById('top');
  const stage = document.getElementById('stage');
  const statement = document.getElementById('statement');
  const layer = document.getElementById('seeds');
  const flower = document.getElementById('dandelion');
  const trigger = document.getElementById('dandelionTrigger');
  const line = document.getElementById('carryLine');
  if (!hero || !stage || !layer || !flower || !trigger) return;
  const small = matchMedia('(max-width: 760px)');

  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const canHover = matchMedia('(hover: hover)').matches;
  let last = 0, lineTimer = 0, visible = true;

  // preload seed images so a seed never appears as a broken box
  SEED_IMAGES.forEach(src => { const i = new Image(); i.src = src; });

  const rand = (a, b) => a + Math.random() * (b - a);
  const bez = (p0, p1, p2, p3, t) => {
    const u = 1 - t;
    return u * u * u * p0 + 3 * u * u * t * p1 + 3 * u * t * t * p2 + t * t * t * p3;
  };

  // geometry of the flower head, relative to the hero
  function head() {
    const h = stage.getBoundingClientRect(), f = flower.querySelector('.dandelion__plant').getBoundingClientRect();
    const scale = f.width / 547;
    return { x: f.left - h.left + f.width * 0.512, y: f.top - h.top + f.width * 0.464, r: f.width * 0.45, scale, w: h.width, h: h.height };
  }

  function spawn({ progress = 0, slow = false } = {}) {
    if (layer.childElementCount >= MAX_SEEDS) return;
    const g = head();
    const k = Math.floor(Math.random() * SEED_IMAGES.length);
    const size = SEED_WIDTHS[k] * g.scale * rand(0.62, 0.95);
    const img = document.createElement('img');
    img.className = 'seed';
    img.src = SEED_IMAGES[k];
    img.alt = '';
    img.width = Math.round(size);
    img.style.width = size + 'px';
    layer.appendChild(img);

    // start on the right and upper edge of the head, where the wind would lift a seed
    const a = rand(-1.25, 0.35);
    const sx = g.x + Math.cos(a) * g.r * rand(0.55, 0.95) - size / 2;
    const sy = g.y + Math.sin(a) * g.r * rand(0.55, 0.95) - size * 0.4;

    if (reduce) {
      // no travel: the seed appears a little way from the head and fades
      const x = sx + rand(40, 120) * g.scale * 2, y = sy - rand(30, 90) * g.scale * 2;
      img.style.transform = `translate(${x}px,${y}px) rotate(${rand(-10, 25)}deg)`;
      const an = img.animate([{ opacity: 0 }, { opacity: 0.9, offset: 0.25 }, { opacity: 0.9, offset: 0.6 }, { opacity: 0 }], { duration: 5200, easing: 'ease', fill: 'both' });
      an.onfinish = () => img.remove();
      return;
    }

    // an organic path up and to the right, out into the distant sky
    const ex = g.w * rand(0.72, 1.12) + rand(0, 120), ey = -g.h * rand(0.08, 0.35);
    const c1x = sx + rand(60, 220), c1y = sy - rand(-30, 90);
    const c2x = sx + (ex - sx) * rand(0.35, 0.65), c2y = sy + (ey - sy) * rand(0.25, 0.55) + rand(-80, 80);
    const spin = rand(-40, 55), wob = rand(10, 26), ph = rand(0, 6.28);
    const s0 = 1, s1 = rand(0.45, 0.7);          // shrink as it travels into the distance
    const frames = [], N = 14;
    for (let i = 0; i <= N; i++) {
      const t = i / N, tt = Math.pow(t, 0.92);
      const x = bez(sx, c1x, c2x, ex, tt) + Math.sin(t * 6 + ph) * wob;
      const y = bez(sy, c1y, c2y, ey, tt) + Math.cos(t * 5 + ph) * wob * 0.6;
      const r = Math.sin(t * 4 + ph) * 14 + spin * t + rand(-2, 2);
      const sc = s0 + (s1 - s0) * t;
      const op = t < 0.06 ? t / 0.06 : t > 0.62 ? Math.max(0, 1 - (t - 0.62) / 0.38) : 1;
      frames.push({ transform: `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) rotate(${r.toFixed(1)}deg) scale(${sc.toFixed(3)})`, opacity: +(op * 0.95).toFixed(3) });
    }
    const duration = (slow ? rand(17000, 23000) : rand(9500, 14500));
    const an = img.animate(frames, { duration, easing: 'cubic-bezier(.3,.05,.55,1)', fill: 'both' });
    if (progress) an.currentTime = duration * progress;
    an.onfinish = () => img.remove();
  }

  // the line shows while the visitor is on the flower, and fades once they leave
  function showLine(holdMs) {
    if (!line) return;
    clearTimeout(lineTimer);
    if (small.matches) {               // on phones, to the left of the flower head
      const h = stage.getBoundingClientRect(), f = flower.getBoundingClientRect();
      line.style.top = (f.top - h.top + f.width * 0.25) + 'px';
    } else line.style.top = '';
    line.classList.add('is-shown');
    if (holdMs) lineTimer = setTimeout(hideLine, holdMs);
  }
  function hideLine() { clearTimeout(lineTimer); if (line) line.classList.remove('is-shown'); }

  function release() {
    const now = performance.now();
    if (now - last < COOLDOWN) return;
    last = now;
    root.classList.add('has-touched');
    const n = 3 + Math.floor(Math.random() * 3);
    for (let i = 0; i < n; i++) setTimeout(() => spawn(), reduce ? i * 120 : i * rand(140, 320));
  }

  const isMouse = e => e.pointerType === 'mouse' || e.pointerType === 'pen';
  if (canHover) {
    trigger.addEventListener('pointerenter', e => { if (isMouse(e)) { release(); showLine(); } });
    trigger.addEventListener('pointerleave', e => { if (isMouse(e)) hideLine(); });
  }
  let lastType = '';
  trigger.addEventListener('pointerdown', e => { lastType = e.pointerType; });
  trigger.addEventListener('click', e => { release(); if (!(canHover && isMouse({ pointerType: lastType }) && e.detail)) showLine(6000); });   // tap, Enter and Space
  trigger.addEventListener('focus', () => { if (trigger.matches(':focus-visible')) showLine(); });
  trigger.addEventListener('blur', hideLine);

  // a few seeds already in the air, then one now and then
  function ambient() {
    if (!visible || document.hidden) return;
    const loose = layer.childElementCount;
    if (loose < AMBIENT) spawn({ slow: true });
  }

  let started = false;
  function start() {
    if (started) return;
    started = true;
    root.classList.add('is-ready');
    let written = false;
    const done = () => { if (!written) { written = true; root.classList.add('title-done'); } };
    const write = () => {
      root.classList.add('is-writing');
      const t = hero.querySelector('.hero__write text');
      if (reduce || !t) return done();
      t.addEventListener('animationend', e => { if (e.animationName === 'ink') done(); });
      setTimeout(done, 6000);                    // in case the animation never runs
    };
    if (document.fonts && document.fonts.load) {
      Promise.race([document.fonts.load('400 118px "Cormorant Garamond"'), new Promise(r => setTimeout(r, 1500))]).then(write, write);
    } else write();
    onScroll();
    if (reduce) return;
    for (let i = 0; i < AMBIENT; i++) setTimeout(() => spawn({ slow: true, progress: rand(0.08, 0.35) }), 900 + i * 500);
    setInterval(ambient, 7000);
  }

  new IntersectionObserver(es => { visible = es[0].isIntersecting; }).observe(stage);

  // after about half a screen of scrolling the title fades and the author's statement fades in, in its place
  let ticking = false;
  function onScroll() {
    ticking = false;
    let on;
    const y = -hero.getBoundingClientRect().top;
    const hold = Math.max(1, hero.offsetHeight - stage.offsetHeight);
    let p = Math.min(1, Math.max(0, y / hold));
    if (reduce) p = p > 0.45 ? 1 : 0;           // no movement: the two texts simply swap
    stage.style.setProperty('--p', p.toFixed(4));
    on = p > 0.45;
    root.classList.toggle('statement-on', on);
  }
  addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(onScroll); } }, { passive: true });
  addEventListener('resize', onScroll);

  const bg = hero.querySelector('.hero__bg');
  if (bg && !bg.complete) { bg.addEventListener('load', start, { once: true }); bg.addEventListener('error', start, { once: true }); setTimeout(start, 2500); }
  else start();
})();
