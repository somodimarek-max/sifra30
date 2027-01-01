/* Animacija: tajni znakovi se raspadnu u tačkice, zavrtlože i sklope u tekst. */
(function (root) {
  'use strict';
  const INK = [31, 42, 55], RED = [196, 62, 36], FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
  const TONE = Array.from({ length: 17 }, (_, i) => `rgb(${INK.map((c, k) => Math.round(c + (RED[k] - c) * i / 16)).join()})`);
  let run = 0;
  const ease = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

  // Najveći font pri kom tekst staje; dugačak tekst dobija viši prostor umesto sitnih slova.
  function layout(text, W, low) {   // low: najmanja visina
    const g = document.createElement('canvas').getContext('2d'), pad = 14, max = W - 2 * pad;
    g.font = `600 20px ${FONT}`; const long = text.split(/\s+/).some(w => g.measureText(w).width > max);   // tekst bez razmaka mora da se prelomi
    for (let fs = long ? 34 : 54; ; fs -= 2) {
      g.font = `600 ${fs}px ${FONT}`; const out = []; let broke = false;
      for (const par of text.split('\n')) {
        let line = '';
        for (let w of par.split(/\s+/)) {
          while (g.measureText(w).width > max) { broke = true; let k = w.length - 1; while (k > 1 && g.measureText(w.slice(0, k)).width > max) k--; if (line) { out.push(line); line = ''; } out.push(w.slice(0, k)); w = w.slice(k); }
          const t = line ? line + ' ' + w : w; if (g.measureText(t).width > max) { out.push(line); line = w; } else line = t;
        }
        out.push(line);
      }
      const lh = Math.round(fs * 1.35), th = out.length * lh;
      if (fs <= 20 || ((long || !broke) && th <= low - 2 * pad)) { const H = Math.max(low, th + 2 * pad); return { fs, lh, lines: out, H, top: (H - th) / 2 }; }
    }
  }
  // Tajni znakovi, po 10 u redu (dugačak cilj po 15); L.signs umesto L.lines
  function signs(codes, W, low) {
    const per = codes.length > 50 ? 15 : Math.min(10, Math.max(5, codes.length)), cw = (W - 20) / per, k = Math.min(cw / 27, 2), lh = 29 * k, n = Math.ceil(codes.length / per), H = Math.max(low, n * lh + 20);
    return { signs: codes, per, cw, k, lh, H, top: (H - n * lh) / 2 };
  }
  function writeSigns(g, L, W) {
    g.lineWidth = 2.4 * L.k; g.lineCap = g.lineJoin = 'round'; g.beginPath();
    L.signs.forEach((c, i) => { const r = Math.floor(i / L.per), inRow = Math.min(L.per, L.signs.length - r * L.per), x = (W - inRow * L.cw) / 2 + (i % L.per + .5) * L.cw - 8 * L.k, y = L.top + (r + .5) * L.lh - 10 * L.k; for (const s of root.Glyphs.S[c].g) s.forEach(([a, b], j) => j ? g.lineTo(x + a * L.k, y + b * L.k) : g.moveTo(x + a * L.k, y + b * L.k)); });
    g.stroke();
  }
  function writeText(g, L, W) {
    if (L.signs) return writeSigns(g, L, W);
    g.font = `600 ${L.fs}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; L.lines.forEach((l, i) => g.fillText(l, W / 2, L.top + (i + .5) * L.lh)); }

  function targets(L, W, limit) {
    const k = 2, c = document.createElement('canvas'); c.width = W * k; c.height = L.H * k; const g = c.getContext('2d', { willReadFrequently: true }); g.scale(k, k); writeText(g, L, W);
    const d = g.getImageData(0, 0, c.width, c.height).data;
    for (let st = 1.5; ; st += .25) { const p = []; for (let y = st / 2; y < L.H; y += st) for (let x = st / 2; x < W; x += st) if (d[(Math.floor(y * k) * c.width + Math.floor(x * k)) * 4 + 3] > 110) p.push([x, y]); if (p.length <= limit) return { p, st }; }
  }

  function play(cv, q, text, quick, low) {
    const me = ++run, W = Math.round(cv.parentElement.clientWidth), dpr = Math.min(2, root.devicePixelRatio || 1), B0 = low || W, L = layout(text, W, B0), A = signs(q, W, B0), H = Math.max(L.H, A.H);
    for (const l of [L, A]) if (l.H < H) { l.top += (H - l.H) / 2; l.H = H; }
    cv.width = W * dpr; cv.height = H * dpr; cv.style.height = H + 'px'; cv.setAttribute('aria-label', text);
    const g = cv.getContext('2d'); g.scale(dpr, dpr);
    const final = a => { g.globalAlpha = a; g.fillStyle = TONE[0]; writeText(g, L, W); g.globalAlpha = 1; };
    if (quick) { g.clearRect(0, 0, W, H); final(1); return Promise.resolve(); }
    const src = targets(A, W, 6000), s = src.st, mod = src.p;
    for (let i = mod.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [mod[i], mod[j]] = [mod[j], mod[i]]; }
    const T = targets(L, W, 6000), n = Math.max(T.p.length, mod.length), P = [];
    for (let i = 0; i < n; i++) {
      const [x, y] = mod[i % mod.length], [X, Y] = T.p[T.p.length >= mod.length ? i : Math.floor(i * T.p.length / n)], r = Math.hypot(x - W / 2, y - H / 2) / W;
      const go = 650 + r * 500 + Math.random() * 350, end = 2300 + (Y / H * .55 + X / W * .45) * 1100 + Math.random() * 250, an = Math.random() * 6.28, am = W * (.1 + Math.random() * .22);
      P.push({ x, y, X, Y, go, len: end - go, ax: Math.cos(an) * am, ay: Math.sin(an) * am, tw: (Math.random() < .5 ? -1 : 1) * (1 + Math.random()) });
    }
    const END = 3750, FADE = 450;
    return new Promise(done => {
      let t0 = null;
      const frame = now => {
        if (me !== run) return done(); if (t0 === null) t0 = now; const t = now - t0;
        g.clearRect(0, 0, W, H);
        if (t < END + FADE) {
          const B = TONE.map(() => []), wob = t < 650 ? Math.sin(t / 28) * 1.6 * Math.min(1, t / 400) : 0;
          for (const p of P) {
            const u = Math.max(0, Math.min(1, (t - p.go) / p.len)), e = ease(u), b = Math.sin(Math.PI * u), c = Math.cos(p.tw * u * 3), z = Math.sin(p.tw * u * 3), d = s + (T.st - s) * e + b * .6;
            B[Math.round(b * 16)].push(p.x + (p.X - p.x) * e + b * (p.ax * c - p.ay * z) + wob - d / 2, p.y + (p.Y - p.y) * e + b * (p.ax * z + p.ay * c) - d / 2, d, u);
          }
          const a = Math.min(1, Math.max(0, (END + FADE - t) / FADE)); g.globalAlpha = a;
          B.forEach((l, k) => { if (!l.length) return; g.fillStyle = TONE[k]; g.beginPath(); for (let i = 0; i < l.length; i += 4) { if (l[i + 3] > 0 && l[i + 3] < 1 && l[i + 2] > 2.5) { const r = l[i + 2] / 2; g.moveTo(l[i] + 2 * r, l[i + 1] + r); g.arc(l[i] + r, l[i + 1] + r, r, 0, 6.3); } else g.rect(l[i], l[i + 1], l[i + 2] + .15, l[i + 2] + .15); } g.fill(); });
          g.globalAlpha = 1; if (t > END) final(Math.min(1, (t - END) / FADE * 1.3)); requestAnimationFrame(frame);
        } else { final(1); done(); }
      };
      requestAnimationFrame(frame);
    });
  }
  root.Reveal = { play, stop: () => { run++; } };
})(self);
