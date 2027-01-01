/* Prepoznavanje rukom pisanih simbola Šifre 30. Sve se računa na uređaju. */
(function (root) {
  'use strict';
  const G = 24, WIN = 1.7;            // mreža 24x24 pokriva 1.7 visina osnovnog oblika
  const NC = 12, JUNK = 11;           // 0-4 oblici, 5-10 oznake, 11 ostalo

  // pts: [x,y,x,y...] tačke mastila; isecak centriran na (cx,cy), zarotiran za -ang
  function raster(pts, H, ang) {
    const c = Math.cos(ang), s = Math.sin(ang), n = pts.length / 2;
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    const R = new Float32Array(pts.length);
    for (let i = 0; i < n; i++) {
      const x = pts[2 * i] * c + pts[2 * i + 1] * s, y = -pts[2 * i] * s + pts[2 * i + 1] * c;
      R[2 * i] = x; R[2 * i + 1] = y;
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
    }
    const cell = WIN * H / G, ox = (x0 + x1) / 2 - WIN * H / 2, oy = (y0 + y1) / 2 - WIN * H / 2;
    const g = new Float32Array(G * G), w = 1 / (cell * cell);
    for (let i = 0; i < n; i++) {
      const fx = (R[2 * i] - ox) / cell - .5, fy = (R[2 * i + 1] - oy) / cell - .5;
      const ix = Math.floor(fx), iy = Math.floor(fy), ax = fx - ix, ay = fy - iy;
      for (let k = 0; k < 4; k++) {
        const X = ix + (k & 1), Y = iy + (k >> 1);
        if (X >= 0 && Y >= 0 && X < G && Y < G) g[Y * G + X] += w * (k & 1 ? ax : 1 - ax) * (k >> 1 ? ay : 1 - ay);
      }
    }
    for (let i = 0; i < g.length; i++) if (g[i] > 1) g[i] = 1;
    return g;
  }

  // Prosek više malih mreža
  function forward(nets, g) {
    if (!Array.isArray(nets)) return forward1(nets, g);
    const NC = nets[0].b2.length, o = new Float32Array(NC);
    for (const n of nets) { const r = forward1(n, g); for (let c = 0; c < NC; c++) o[c] += r[c] / nets.length; }
    return o;
  }
  function forward1(net, g) {
    const { nh, W1, b1, W2, b2 } = net, NC = b2.length, h = new Float32Array(nh), o = new Float32Array(NC);
    for (let j = 0; j < nh; j++) h[j] = b1[j];
    for (let i = 0; i < G * G; i++) { const v = g[i]; if (v) { const k = i * nh; for (let j = 0; j < nh; j++) h[j] += v * W1[k + j]; } }
    let m = -1e9;
    for (let c = 0; c < NC; c++) { let t = b2[c]; for (let j = 0; j < nh; j++) if (h[j] > 0) t += h[j] * W2[c * nh + j]; o[c] = t; if (t > m) m = t; }
    let z = 0; for (let c = 0; c < NC; c++) z += o[c] = Math.exp(o[c] - m);
    for (let c = 0; c < NC; c++) o[c] /= z;
    return o;
  }

  function loadNet(j) {
    if (Array.isArray(j)) return j.map(loadNet);
    const dec = (b64, scale) => { const s = atob(b64), a = new Float32Array(s.length); for (let i = 0; i < a.length; i++) a[i] = ((s.charCodeAt(i) << 24) >> 24) * scale; return a; };
    return { nh: j.nh, W1: dec(j.W1, j.s1), b1: Float32Array.from(j.b1), W2: dec(j.W2, j.s2), b2: Float32Array.from(j.b2) };
  }

  function toGray(rgba, w, h) {
    const g = new Float32Array(w * h);
    for (let i = 0; i < g.length; i++) g[i] = .3 * rgba[4 * i] + .59 * rgba[4 * i + 1] + .11 * rgba[4 * i + 2];
    return g;
  }

  // Lokalni prag sa histerezom: slab trag ostaje samo ako je vezan za jači.
  function binarize(g, w, h) {
    const I = new Float64Array((w + 1) * (h + 1));
    for (let y = 0; y < h; y++) { let r = 0; for (let x = 0; x < w; x++) { r += g[y * w + x]; I[(y + 1) * (w + 1) + x + 1] = I[y * (w + 1) + x + 1] + r; } }
    const rad = Math.max(12, Math.round(Math.max(w, h) / 45)), m = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const a = Math.max(0, x - rad), b = Math.min(w, x + rad + 1), c = Math.max(0, y - rad), d = Math.min(h, y + rad + 1);
      const mean = (I[d * (w + 1) + b] - I[c * (w + 1) + b] - I[d * (w + 1) + a] + I[c * (w + 1) + a]) / ((b - a) * (d - c));
      const r = g[y * w + x] / (mean + 1);
      m[y * w + x] = r < .80 ? 2 : r < .89 ? 1 : 0;
    }
    return m;
  }

  function components(m, w, h) {
    const seen = new Uint8Array(w * h), st = [], out = [];
    for (let i = 0; i < m.length; i++) {
      if (!m[i] || seen[i]) continue;
      seen[i] = 1; st.push(i);
      const p = []; let strong = 0, x0 = w, x1 = 0, y0 = h, y1 = 0;
      while (st.length) {
        const q = st.pop(), x = q % w, y = (q - x) / w;
        p.push(x, y); if (m[q] === 2) strong++;
        if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= w || Y >= h) continue;
          const r = Y * w + X; if (m[r] && !seen[r]) { seen[r] = 1; st.push(r); }
        }
      }
      if (strong < 3 || p.length < 12) continue;
      out.push({ p, x0, x1, y0, y1, edge: x0 <= 1 || y0 <= 1 || x1 >= w - 2 || y1 >= h - 2 });
    }
    return out;
  }

  const join = a => a.length === 1 ? a[0].p : [].concat(...a.map(q => q.p));
  const bbox = a => ({ x0: Math.min(...a.map(q => q.x0)), x1: Math.max(...a.map(q => q.x1)), y0: Math.min(...a.map(q => q.y0)), y1: Math.max(...a.map(q => q.y1)) });
  function bboxPts(p) { let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (let i = 0; i < p.length; i += 2) { x0 = Math.min(x0, p[i]); x1 = Math.max(x1, p[i]); y0 = Math.min(y0, p[i + 1]); y1 = Math.max(y1, p[i + 1]); } return { x0, x1, y0, y1 }; }
  const median = a => a.slice().sort((x, y) => x - y)[a.length >> 1];

  function skew(big, H) {
    if (big.length < 6) return 0;
    let best = 0, bs = -1;
    for (let d = -15; d <= 15; d += .5) {
      const a = d * Math.PI / 180, bins = {};
      for (const q of big) { const y = (-(q.x0 + q.x1) / 2 * Math.sin(a) + (q.y0 + q.y1) / 2 * Math.cos(a)) / (H * .35), i = Math.floor(y), f = y - i; bins[i] = (bins[i] || 0) + 1 - f; bins[i + 1] = (bins[i + 1] || 0) + f; }
      let s = 0; for (const k in bins) s += bins[k] * bins[k];
      s *= 1 - Math.abs(d) * .004;
      if (s > bs) { bs = s; best = a; }
    }
    return best;
  }

  function makeLines(comps, H, ang, letters) {
    const c = Math.cos(ang), s = Math.sin(ang), lines = [];
    const it = comps.map(q => { const X = (q.x0 + q.x1) / 2, Y = (q.y0 + q.y1) / 2; return { ...q, X: X * c + Y * s, Y: -X * s + Y * c, hh: q.y1 - q.y0 + 1, ww: q.x1 - q.x0 + 1 }; }).sort((a, b) => a.X - b.X);
    const big = it.filter(q => q.hh > .55 * H && q.ww > .3 * H || q.hh > .8 * H);
    for (const q of big) {
      let b = null, bd = .75 * H;
      for (const l of lines) { const d = Math.abs(l.y - q.Y) + Math.max(0, q.X - l.x - 6 * H) * .03; if (d < bd) { bd = d; b = l; } }
      if (!b) lines.push({ y: q.Y, x: q.X, a: [q], at: [[q.X, q.Y]] });
      else { b.y = b.y * .6 + q.Y * .4; b.x = q.X; b.a.push(q); b.at.push([q.X, q.Y]); }
    }
    for (const q of it) {
      if (big.includes(q)) continue;
      let b = null, bd = .85 * H;
      // Kvačica pripada slovu tačno ispod nje, a ne redu iznad.
      if (letters) {
        let g = .7 * H;
        for (const l of lines) for (const p of l.a) { const d = p.y0 - q.y1; if (big.includes(p) && q.X > p.X - .5 * p.ww - .1 * H && q.X < p.X + .5 * p.ww + .1 * H && d > -.25 * H && d < g && q.Y < p.Y - .3 * p.hh) { g = d; b = l; } }
        if (b) { b.a.push(q); continue; }
      }
      for (const l of lines) {
        const near = l.at.slice().sort((u, v) => Math.abs(u[0] - q.X) - Math.abs(v[0] - q.X)).slice(0, 3);
        if (Math.abs(near[0][0] - q.X) > 3 * H) continue;
        const d = Math.abs(median(near.map(n => n[1])) - q.Y); if (d < bd) { bd = d; b = l; }
      }
      if (b) b.a.push(q);
    }
    for (const l of lines) { l.a.sort((a, b) => a.X - b.X); l.y = median(l.at.map(a => a[1])); }
    return lines.sort((a, b) => a.y - b.y);
  }

  function decodeLine(atoms, H, ang, net) {
    const n = atoms.length, cache = new Map();
    const cls = p => forward(net, raster(p, H, ang));
    const pick = (o, B) => { let b = B ? 0 : 5; for (let c = B ? 0 : 5; c < (B ? 5 : 11); c++) if (o[c] > o[b]) b = c; return { c: b, p: o[b], o }; };
    const seg = (i, k) => {
      const key = i * 4 + k; if (cache.has(key)) return cache.get(key);
      const a = atoms.slice(i, i + k), b = bbox(a);
      const r = (b.x1 - b.x0 > 1.75 * H || b.y1 - b.y0 > 2.3 * H) ? null : { o: cls(join(a)), b };
      cache.set(key, r); return r;
    };
    // Spojen oblik i oznaka: probaj nekoliko rezova, i uspravnih i kosih.
    const splits = i => {
      const q = atoms[i]; if (q.x1 - q.x0 < 1.1 * H || q.x1 - q.x0 > 2.7 * H) return [];
      const out = [], cy = (q.y0 + q.y1) / 2;
      for (const sl of [0, .35]) {
        const cand = [];
        for (let x = q.x0 + .15 * H; x < q.x1 - .1 * H; x += Math.max(1, H / 24)) {
          let ink = 0; for (let t = 0; t < q.p.length; t += 2) if (Math.abs(q.p[t] + sl * (q.p[t + 1] - cy) - x) < H / 24) ink++;
          cand.push([ink, x]);
        }
        cand.sort((a, b) => a[0] - b[0]);
        for (const [, x] of cand.slice(0, 9)) {
          const L = [], R = [];
          for (let t = 0; t < q.p.length; t += 2) (q.p[t] + sl * (q.p[t + 1] - cy) < x ? L : R).push(q.p[t], q.p[t + 1]);
          if (L.length > 10 && R.length > 10) out.push([{ o: cls(L), b: bboxPts(L) }, { o: cls(R), b: bboxPts(R) }]);
        }
      }
      return out;
    };
    const lg = p => Math.log(p + 1e-4), D = Array.from({ length: n + 1 }, () => [null, null]);
    const relax = (i, st, s, from, add) => { if (!D[i][st] || s > D[i][st].s) D[i][st] = { s, from, add }; };
    D[0][0] = { s: 0, from: null, add: [] };
    for (let i = 0; i <= n; i++) {
      // nedostaje oblik ili oznaka -> ostaje prazno mesto da se niz ne pomeri
      for (const st of [0, 1, 0]) if (D[i][st]) relax(i, 1 - st, D[i][st].s - 7, D[i][st], [{ c: -1, p: 0, st }]);
      if (i === n) break;
      const sp = splits(i);
      for (const st of [0, 1]) {
        const d = D[i][st]; if (!d) continue;
        for (let k = 1; k <= 3 && i + k <= n; k++) {
          const r = seg(i, k); if (!r) continue;
          const t = pick(r.o, !st); relax(i + k, 1 - st, d.s + lg(t.p) - (k - 1) * .15, d, [{ ...t, b: r.b, st }]);
        }
        for (const [a, b] of sp) { const u = pick(a.o, !st), v = pick(b.o, !!st); relax(i + 1, st, d.s + lg(u.p) + lg(v.p) - 1, d, [{ ...u, b: a.b, st }, { ...v, b: b.b, st: 1 - st }]); }
        const q = atoms[i], sz = Math.max(q.x1 - q.x0, q.y1 - q.y0) / H, j = seg(i, 1);
        // jasan oblik ili oznaka se ne sme tiho izbaciti: bolje prazno (crveno) polje
        const solid = j && sz > .3 && Math.max(...j.o.slice(0, 11)) > .6 ? 8 : 0;
        relax(i + 1, st, d.s - 3 - solid - 4 * Math.min(1, sz), d, []);
      }
    }
    const e = D[n][0]; if (!e) return { s: -99, sym: [] };
    const parts = []; for (let d = e; d; d = d.from) parts.unshift(...d.add);
    const sym = [];
    for (let i = 0; i + 1 < parts.length; i += 2) {
      const a = parts[i], m = parts[i + 1], bs = [a.b, m.b].filter(Boolean);
      if (!bs.length) continue;
      sym.push({ base: a.c, mark: m.c < 0 ? -1 : m.c - 5, conf: Math.min(a.p, m.p), box: bbox(bs) });
    }
    return { s: e.s, sym };
  }

  // Red slova: svako slovo je 1-4 traga (npr. slovo i kvačica), ili pola spojenog traga.
  function decodeLetters(atoms, H, ang, net) {
    const n = atoms.length, cls = p => forward(net, raster(p, H, ang));
    const pick = o => { const J = o.length - 1; let b = 0; for (let c = 1; c < J; c++) if (o[c] > o[b]) b = c; return { c: b, p: o[b], junk: o[J] }; };
    const lg = p => Math.log(p + 1e-4), D = Array(n + 1).fill(null), relax = (i, s, from, add) => { if (!D[i] || s > D[i].s) D[i] = { s, from, add }; };
    D[0] = { s: 0, from: null, add: [] };
    for (let i = 0; i < n; i++) {
      const d = D[i], q = atoms[i]; if (!d) continue;
      let pen = 0, one = null;
      for (let k = 1; k <= 4 && i + k <= n; k++) {
        const a = atoms.slice(i, i + k), b = bbox(a);
        if (k > 1) { const u = bbox(a.slice(0, -1)), v = a[k - 1]; pen += .15 + 12 * Math.max(0, Math.max(v.x0 - u.x1, u.x0 - v.x1) / H - .06); }
        if (b.x1 - b.x0 > 1.7 * H || b.y1 - b.y0 > 2.2 * H || pen > 12) break;
        const t = pick(cls(join(a))); if (k === 1) one = t;
        relax(i + k, d.s + lg(t.p) - pen, d, [{ c: t.c, conf: t.p, box: b }]);
      }
      if (q.x1 - q.x0 > 1.1 * H && q.x1 - q.x0 < 2.8 * H) {
        const cand = [];
        for (let x = q.x0 + .2 * H; x < q.x1 - .2 * H; x += Math.max(1, H / 24)) { let ink = 0; for (let t = 0; t < q.p.length; t += 2) if (Math.abs(q.p[t] - x) < H / 24) ink++; cand.push([ink, x]); }
        for (const [, x] of cand.sort((a, b) => a[0] - b[0]).slice(0, 10)) {
          const L = [], R = []; for (let t = 0; t < q.p.length; t += 2) (q.p[t] < x ? L : R).push(q.p[t], q.p[t + 1]);
          if (L.length < 12 || R.length < 12) continue;
          const u = pick(cls(L)), v = pick(cls(R)); relax(i + 1, d.s + lg(u.p) + lg(v.p) - 1, d, [{ c: u.c, conf: u.p, box: bboxPts(L) }, { c: v.c, conf: v.p, box: bboxPts(R) }]);
        }
      }
      const sz = Math.max(q.x1 - q.x0, q.y1 - q.y0) / H;
      relax(i + 1, d.s - 3 - 4 * Math.min(1, sz) - (sz > .5 && one && one.p > .6 ? 8 : 0), d, []);
    }
    const e = D[n]; if (!e) return { s: -99, sym: [] };
    const sym = []; for (let d = e; d; d = d.from) sym.unshift(...d.add);
    return { s: e.s, sym };
  }

  function recognize(gray, w, h, net, letters) {
    const raw = components(binarize(gray, w, h), w, h), all = raw.filter(q => !q.edge);
    const mx = Math.max(w, h);
    const sh = all.filter(q => { const a = q.x1 - q.x0 + 1, b = q.y1 - q.y0 + 1; return a > mx / 120 && b > mx / 120 && a < mx / 3 && b < mx / 3 && a / b > .55 && a / b < 1.8; });
    if (!sh.length) return { symbols: [], H: 0 };
    const hs = sh.map(q => Math.max(q.y1 - q.y0, q.x1 - q.x0) + 1).sort((a, b) => a - b);
    let best = null;
    const tried = [];
    for (const q of [.5, .7, .85]) {
      const H = hs[Math.min(hs.length - 1, Math.floor(hs.length * q))];
      if (tried.some(t => Math.abs(t / H - 1) < .05)) continue; tried.push(H);
      const ok = all.filter(c => c.x1 - c.x0 < 3 * H && c.y1 - c.y0 < 2.4 * H && Math.max(c.x1 - c.x0, c.y1 - c.y0) >= .07 * H);
      const ang = skew(ok.filter(c => c.y1 - c.y0 > .55 * H), H);
      let s = 0, symbols = [], ln = 0;
      for (const l of makeLines(ok, H, ang, letters)) {
        const r = (letters ? decodeLetters : decodeLine)(l.a, H, ang, net);
        const good = r.sym.filter(t => t.conf > .5).length;
        if (!r.sym.length || (good < r.sym.length * .35 && r.s < -5 * r.sym.length)) { s -= 2; continue; }   // mrlja, ivica papira...
        for (const t of r.sym) symbols.push({ ...t, line: ln });
        s += r.s + 3 * r.sym.length; ln++;
      }
      if (!best || s > best.s) best = { s, symbols, H, ang };
    }
    // Trag koji dodiruje ivicu okvira u visini nekog reda: verovatno odsečen simbol.
    best.cut = raw.some(q => q.edge && q.x1 - q.x0 < 1.6 * best.H && q.y1 - q.y0 < 1.6 * best.H && Math.max(q.x1 - q.x0, q.y1 - q.y0) > .2 * best.H &&
      best.symbols.some(s => s.box.y0 < q.y1 && s.box.y1 > q.y0 && Math.max(s.box.x0 - q.x1, q.x0 - s.box.x1) < 2.5 * best.H));
    return best;
  }

  const api = { G, WIN, NC, JUNK, raster, forward, loadNet, toGray, recognize, binarize, components };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.Recognizer = api;
})(typeof self !== 'undefined' ? self : globalThis);
