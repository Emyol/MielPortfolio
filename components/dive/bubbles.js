// About: the tools rise through the water as bubbles, each carrying its logo.
// Hovering (mouse) stops a bubble and names it. A tap or click pops it: it bursts into droplets and disappears,
// its name floats up and fades, the water ripples, and a fresh bubble rises from the bottom.
// Runs only while the band is on screen and the tab is visible. Under reduced motion the bubbles hold still
// and a hover or tap only names them.
/* eslint-disable */
const TAU = Math.PI * 2;
// Each bubble is drawn in the ocean's characters, like the medals: a rim lit from the top left, a glint,
// and the logo read off a mask into the same ramp. Columns are twice the rows because a cell is about
// twice as tall as wide, so the bubble comes out round. RAMP runs dim to bright.
const RAMP = ' .:-=+*#%@', MASK = 96;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

// cv: the band's canvas. tools: [{ name, d }] (d: one Simple Icons path on a 24 x 24 box).
// o: { on(target, type, fn), ripple(clientX, clientY), reduced: () => boolean }. Returns { resize, motion, stop }.
export function createBubbles(cv, tools, o) {
  const ctx = cv.getContext('2d');
  let w = 0, h = 0, dpr = 1, ink = '#ececec', accent = '#2997ff', mono = 'monospace';
  let bubbles = [], queue = [], drops = [], labels = [], sprites = new Map();
  let raf = 0, last = 0, visible = false, hover = null, down = null, stopped = false, rMax = 40;

  function readColors() {
    const cs = getComputedStyle(cv);
    ink = cs.getPropertyValue('--ink').trim() || ink;
    accent = cs.getPropertyValue('--accent').trim() || accent;
    mono = cs.getPropertyValue('--mono').trim() || mono;
  }
  // The logo as a one-byte-per-pixel alpha mask, white on black, built once per tool.
  const masks = new Map();
  function maskOf(t) {
    let m = masks.get(t.name);
    if (m) return m;
    const c = document.createElement('canvas'); c.width = c.height = MASK;
    const g = c.getContext('2d', { willReadFrequently: true });
    g.fillStyle = '#000'; g.fillRect(0, 0, MASK, MASK); g.scale(MASK / 24, MASK / 24); g.fillStyle = '#fff';
    try { g.fill(new Path2D(t.d)); } catch (err) { /* a path the browser cannot parse leaves an empty bubble */ }
    const d = g.getImageData(0, 0, MASK, MASK).data;
    m = new Uint8ClampedArray(MASK * MASK);
    for (let i = 0; i < m.length; i++) m[i] = d[i * 4];
    masks.set(t.name, m);
    return m;
  }
  // Mask coverage around u, v (each -1..1 across the logo): four samples a quarter cell apart soften the edges.
  function cover(m, u, v, du, dv) {
    let sum = 0;
    for (const [a, b] of [[-du, -dv], [du, -dv], [-du, dv], [du, dv]]) {
      const x = ((u + a) * 0.5 + 0.5) * MASK | 0, y = ((v + b) * 0.5 + 0.5) * MASK | 0;
      if (x >= 0 && y >= 0 && x < MASK && y < MASK) sum += m[y * MASK + x];
    }
    return sum / 1020;
  }
  // Each bubble is drawn once (per tool, size and hover state) into its own small canvas, so a frame only copies images.
  function sprite(t, r, hot) {
    const key = t.name + '|' + Math.round(r) + '|' + (hot ? 1 : 0);
    let s = sprites.get(key);
    if (s) return s;
    const D = r * 2, rows = clamp(Math.round(D / 6.4), 10, 24), cols = rows * 2, cw = D / cols, chh = D / rows, m = maskOf(t);
    s = document.createElement('canvas'); s.width = s.height = Math.ceil(D * dpr);
    const g = s.getContext('2d');
    g.scale(dpr, dpr);
    // A dark disc first, so the water's own characters do not run through the bubble's.
    g.beginPath(); g.arc(r, r, r * 0.96, 0, TAU); g.fillStyle = 'rgba(7,7,7,0.84)'; g.fill();
    g.font = '500 ' + (chh * 0.92).toFixed(2) + 'px ' + mono; g.textBaseline = 'top';
    for (let row = 0; row < rows; row++) {
      const v = (row + 0.5) / rows * 2 - 1;
      for (let k = 0; k < cols; k++) {
        const u = (k + 0.5) / cols * 2 - 1, rr = Math.hypot(u, v);
        if (rr > 1) continue;
        let b = 0, col = ink;
        if (rr > 0.86) {
          // The rim, brightest where it faces the light at the top left.
          const lit = Math.max(0, -(u / rr * 0.6 + v / rr * 0.78));
          b = 0.32 + 0.68 * lit; if (hot) col = accent;
        } else if (rr > 0.66 && rr < 0.78) {
          const a = Math.atan2(v, u);
          if (a > -2.55 && a < -1.95) b = 0.75;
        } else if (Math.abs(u) < 0.6 && Math.abs(v) < 0.6) {
          // Solid parts of the logo read as '#', its edges as lighter marks.
          const c = cover(m, u / 0.6, v / 0.6, 0.25 / cols * 2 / 0.6, 0.25 / rows * 2 / 0.6);
          if (c > 0.22) b = 0.3 + 0.5 * c;
        }
        if (b <= 0) continue;
        const gl = RAMP[clamp(Math.round(b * 9), 1, 9)];
        g.globalAlpha = 0.3 + 0.7 * b; g.fillStyle = col;
        g.fillText(gl, k * cw, row * chh);
      }
    }
    sprites.set(key, s);
    return s;
  }
  function size() {
    const cw = cv.clientWidth, ch = cv.clientHeight;
    if (!cw || !ch) return false;
    const nd = Math.min(2, window.devicePixelRatio || 1);
    if (cw === w && ch === h && nd === dpr) return true;
    const oldW = w || cw;
    w = cw; h = ch; dpr = nd; rMax = clamp(w / 16, 34, 72);
    cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
    sprites = new Map();
    bubbles.forEach((b) => { b.bx = b.bx * w / oldW; b.r = rMax * b.s; });
    return true;
  }
  // On narrow screens fewer bubbles are in the water at once; the others wait their turn, so every tool comes by.
  const capacity = () => (w < 560 ? 9 : w < 960 ? 12 : tools.length);
  function spawn(t, first, i, n) {
    const s = 0.72 + Math.random() * 0.28, r = rMax * s;
    const lane = first ? (i + 0.5) / n : Math.random();
    return {
      t, s, r, k: 1, a: first ? 1 : 0,
      bx: clamp(lane * w + (Math.random() - 0.5) * w / n, r + 8, w - r - 8),
      y: first ? h * (0.15 + ((i * 0.618) % 1) * 0.95) : h + r + Math.random() * h * 0.3,
      sp: (18 + Math.random() * 16) * (w < 560 ? 0.8 : 1), ph: Math.random() * TAU, amp: 6 + Math.random() * 12, x: 0, still: 0,
    };
  }
  function populate() {
    const n = Math.min(capacity(), tools.length), order = tools.slice().sort(() => Math.random() - 0.5);
    bubbles = order.slice(0, n).map((t, i) => spawn(t, true, i, n));
    queue = order.slice(n); drops = []; labels = []; hover = null;
    if (o.reduced()) bubbles.forEach((b, i) => { b.y = h * (0.22 + 0.56 * ((i * 0.618 + 0.3) % 1)); b.x = b.bx; });
    else bubbles.forEach((b) => { b.x = b.bx + Math.sin(b.ph) * b.amp; });
  }
  // The bubble that leaves (off the top, or popped) hands its place to the next tool waiting, or comes back itself.
  function replace(b) {
    let t = b.t;
    if (queue.length) { queue.push(t); t = queue.shift(); }
    const nb = spawn(t, false, 0, 1);
    bubbles[bubbles.indexOf(b)] = nb;
    if (hover === b) hover = null;
  }

  function hit(x, y) {
    for (let i = bubbles.length - 1; i >= 0; i--) { const b = bubbles[i]; if (b.a > 0.3 && Math.hypot(b.x - x, b.y - y) < b.r * b.k + 4) return b; }
    return null;
  }
  function local(e) { const r = cv.getBoundingClientRect(); return { x: (e.clientX - r.left) * w / r.width, y: (e.clientY - r.top) * h / r.height, cx: e.clientX, cy: e.clientY }; }
  function pop(b, p) {
    if (o.reduced()) { labels.push({ text: b.t.name, x: b.x, y: b.y - b.r - 18, life: 1, rise: 0 }); wake(); return; }
    for (let i = 0; i < 12; i++) { const a = i / 12 * TAU + Math.random() * 0.3, v = 60 + Math.random() * 70; drops.push({ x: b.x + Math.cos(a) * b.r, y: b.y + Math.sin(a) * b.r, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 1 }); }
    labels.push({ text: b.t.name, x: b.x, y: b.y - 6, life: 1, rise: 1 });
    o.ripple(p.cx, p.cy);
    replace(b);
    wake();
  }

  // Names are set in brackets, in the same monospace as the water.
  function label(text, x, y, alpha, hot) {
    ctx.save(); ctx.globalAlpha = alpha; ctx.font = '500 13px ' + mono;
    const tx = '[ ' + text + ' ]', tw = ctx.measureText(tx).width + 8, lx = clamp(x, tw / 2 + 4, w - tw / 2 - 4), ly = clamp(y, 14, h - 14);
    ctx.fillStyle = 'rgba(7,7,7,0.86)'; ctx.fillRect(lx - tw / 2, ly - 11, tw, 22);
    ctx.fillStyle = hot ? accent : ink; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(tx, lx, ly + 1);
    ctx.restore();
  }
  function bubble(b) {
    const r = b.r * b.k, hot = b === hover;
    // Fades in on the way up from the bottom edge and out near the top, so no bubble is cut by the band's edges.
    const edge = clamp((b.y + r) / (h * 0.22), 0, 1) * clamp((h + r - b.y) / (r * 1.5), 0, 1);
    const a = b.a * edge;
    if (a <= 0.01) return;
    ctx.globalAlpha = a; ctx.drawImage(sprite(b.t, b.r, hot), b.x - r, b.y - r, r * 2, r * 2); ctx.globalAlpha = 1;
  }
  function draw() {
    if (!size()) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, w, h);
    bubbles.forEach(bubble);
    ctx.font = '500 12px ' + mono; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = ink;
    drops.forEach((p) => { ctx.globalAlpha = p.life * 0.85; ctx.fillText(p.life > 0.6 ? 'o' : p.life > 0.3 ? '°' : '.', p.x, p.y); });
    ctx.globalAlpha = 1;
    labels.forEach((l) => label(l.text, l.x, l.y, clamp(l.life * 1.6, 0, 1), false));
    if (hover) label(hover.t.name, hover.x, hover.y - hover.r * hover.k - 22, 1, true);
  }
  function step(dt, t) {
    for (const b of bubbles.slice()) {
      const hot = b === hover;
      b.k += ((hot ? 1.14 : 1) - b.k) * Math.min(1, dt * 10);
      b.still += ((hot ? 1 : 0) - b.still) * Math.min(1, dt * 8);
      b.a = Math.min(1, b.a + dt * 2);
      b.y -= b.sp * dt * (1 - b.still);
      b.x = b.bx + Math.sin(t / 1000 * (0.5 + b.sp / 60) + b.ph) * b.amp;
      if (b.y < -b.r * 1.4) replace(b);
    }
    drops = drops.filter((p) => (p.life -= dt * 2) > 0);
    drops.forEach((p) => { p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 0.92; p.vy = p.vy * 0.92 - 20 * dt; });
    labels = labels.filter((l) => (l.life -= dt * 1.1) > 0);
    labels.forEach((l) => { l.y -= 26 * dt * l.rise; });
  }
  function tick(t) {
    raf = 0;
    if (stopped || !running()) { last = 0; return; }
    const dt = last ? Math.min(0.05, (t - last) / 1000) : 0;
    last = t; step(dt, t); draw();
    raf = requestAnimationFrame(tick);
  }
  const running = () => visible && !document.hidden && !o.reduced();
  function wake() {
    if (stopped) return;
    if (running()) { if (!raf) raf = requestAnimationFrame(tick); }
    else if (o.reduced() && visible) {
      // Still water: only the labels change, and they fade out on a timer instead of every frame.
      labels = labels.filter((l) => l.life >= 1);
      draw();
      if (labels.length) setTimeout(() => { if (stopped) return; labels = []; draw(); }, 1500);
    }
  }

  o.on(cv, 'pointermove', (e) => {
    if (e.pointerType !== 'mouse') return;
    const p = local(e), b = hit(p.x, p.y);
    if (b !== hover) { hover = b; cv.style.cursor = b ? 'pointer' : ''; if (o.reduced()) draw(); }
  });
  o.on(cv, 'pointerleave', () => { if (hover) { hover = null; cv.style.cursor = ''; if (o.reduced()) draw(); } });
  o.on(cv, 'pointerdown', (e) => { down = local(e); });
  o.on(cv, 'pointerup', (e) => {
    const p = local(e), d0 = down; down = null;
    if (!d0 || Math.hypot(p.x - d0.x, p.y - d0.y) > 10) return;
    const b = hit(p.x, p.y);
    if (b) pop(b, p);
  });
  o.on(cv, 'pointercancel', () => { down = null; });
  o.on(document, 'visibilitychange', wake);

  let io = null;
  if ('IntersectionObserver' in window) {
    io = new IntersectionObserver((ents) => { visible = ents.some((en) => en.isIntersecting); wake(); });
    io.observe(cv);
  } else visible = true;

  readColors();
  if (size()) populate();
  // Nothing is drawn (and no logo is turned into characters) until the band comes into view.
  wake();
  // A bubble drawn before the monospace font arrived would keep the fallback's glyphs; draw them again once it has.
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { if (stopped) return; readColors(); sprites = new Map(); if (visible) draw(); });

  return {
    resize() { const hadSize = w > 0; if (!size()) return; if (!hadSize) populate(); draw(); },
    motion() { populate(); draw(); wake(); },
    stop() { stopped = true; if (raf) cancelAnimationFrame(raf); raf = 0; if (io) io.disconnect(); },
  };
}
