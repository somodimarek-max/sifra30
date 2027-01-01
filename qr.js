/* QR kod: pravljenje i čitanje, sve na uređaju. Bajt režim, verzije 1-25, nivoi L i M. */
(function (root) {
  'use strict';
  const ECC = { L: [7, 10, 15, 20, 26, 18, 20, 24, 30, 18, 20, 24, 26, 30, 22, 24, 28, 30, 28, 28, 28, 28, 30, 30, 26], M: [10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30, 22, 22, 24, 24, 28, 28, 26, 26, 26, 26, 28, 28, 28, 28] };
  const BLK = { L: [1, 1, 1, 1, 1, 2, 2, 2, 2, 4, 4, 4, 4, 4, 6, 6, 6, 6, 7, 8, 8, 9, 9, 10, 12], M: [1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9, 10, 10, 11, 13, 14, 16, 17, 17, 18, 20, 21] };
  const MAXV = 25, LV = { L: 1, M: 0 };
  const EXP = new Uint8Array(512), LOG = new Uint8Array(256);
  for (let i = 0, x = 1; i < 255; i++) { EXP[i] = EXP[i + 255] = x; LOG[x] = i; x <<= 1; if (x & 256) x ^= 0x11d; }
  const mul = (a, b) => a && b ? EXP[LOG[a] + LOG[b]] : 0;
  const raw = v => { let r = (16 * v + 128) * v + 64; if (v > 1) { const n = Math.floor(v / 7) + 2; r -= (25 * n - 10) * n - 55; if (v > 6) r -= 36; } return r; };
  const dataLen = (v, l) => (raw(v) >> 3) - ECC[l][v - 1] * BLK[l][v - 1];
  function alignPos(v) { if (v === 1) return []; const n = Math.floor(v / 7) + 2, s = Math.ceil((v * 4 + 4) / (n * 2 - 2)) * 2, r = [6]; for (let p = v * 4 + 10; r.length < n; p -= s) r.splice(1, 0, p); return r; }
  const MASK = [(x, y) => (x + y) % 2, (x, y) => y % 2, x => x % 3, (x, y) => (x + y) % 3, (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2, (x, y) => x * y % 2 + x * y % 3, (x, y) => (x * y % 2 + x * y % 3) % 2, (x, y) => ((x + y) % 2 + x * y % 3) % 2];
  const fmt = (l, m) => { const d = LV[l] << 3 | m; let r = d; for (let i = 0; i < 10; i++) r = r << 1 ^ (r >> 9) * 0x537; return (d << 10 | r) ^ 0x5412; };
  const verBits = v => { let r = v; for (let i = 0; i < 12; i++) r = r << 1 ^ (r >> 11) * 0x1f25; return v << 12 | r; };

  // Nepromenljivi delovi: m = vrednost, f = 1 gde nisu podaci
  function skeleton(v) {
    const n = v * 4 + 17, m = new Uint8Array(n * n), f = new Uint8Array(n * n), set = (x, y, b) => { if (x >= 0 && y >= 0 && x < n && y < n) { m[y * n + x] = b ? 1 : 0; f[y * n + x] = 1; } };
    for (let i = 0; i < n; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }
    for (const [cx, cy] of [[3, 3], [n - 4, 3], [3, n - 4]]) for (let y = -4; y <= 4; y++) for (let x = -4; x <= 4; x++) { const d = Math.max(Math.abs(x), Math.abs(y)); set(cx + x, cy + y, d !== 2 && d !== 4); }
    const a = alignPos(v), k = a.length;
    a.forEach((cx, i) => a.forEach((cy, j) => { if ((i === 0 && j === 0) || (i === 0 && j === k - 1) || (i === k - 1 && j === 0)) return; for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) set(cx + x, cy + y, Math.max(Math.abs(x), Math.abs(y)) !== 1); }));
    for (let i = 0; i < 9; i++) { if (!f[8 * n + i]) set(i, 8, 0); if (!f[i * n + 8]) set(8, i, 0); }
    for (let i = 0; i < 8; i++) { set(n - 1 - i, 8, 0); set(8, n - 1 - i, 0); } set(8, n - 8, 1);
    if (v > 6) { const b = verBits(v); for (let i = 0; i < 18; i++) { const x = n - 11 + i % 3, y = Math.floor(i / 3); set(x, y, b >> i & 1); set(y, x, b >> i & 1); } }
    return { n, m, f };
  }
  function fmtCells(n) {
    const a = [], b = []; for (let i = 0; i < 6; i++) a.push([8, i]); a.push([8, 7], [8, 8], [7, 8]); for (let i = 9; i < 15; i++) a.push([14 - i, 8]);
    for (let i = 0; i < 8; i++) b.push([n - 1 - i, 8]); for (let i = 8; i < 15; i++) b.push([8, n - 15 + i]); return [a, b];
  }
  function path(n, f) { const p = []; for (let r = n - 1; r >= 1; r -= 2) { if (r === 6) r = 5; for (let i = 0; i < n; i++) for (let j = 0; j < 2; j++) { const x = r - j, y = (r + 1 & 2) === 0 ? n - 1 - i : i; if (!f[y * n + x]) p.push(y * n + x); } } return p; }
  function rsGen(d) { let g = [1]; for (let i = 0; i < d; i++) { const h = Array(g.length + 1).fill(0); g.forEach((c, j) => { h[j] ^= c; h[j + 1] ^= mul(c, EXP[i]); }); g = h; } return g; }
  function rsRem(d, g) { const r = new Uint8Array(g.length - 1); for (const b of d) { const q = b ^ r[0]; r.copyWithin(0, 1); r[r.length - 1] = 0; for (let i = 0; i < r.length; i++) r[i] ^= mul(g[i + 1], q); } return r; }
  function layout(v, l) { const B = BLK[l][v - 1], E = ECC[l][v - 1], T = raw(v) >> 3, sh = B - T % B, len = Math.floor(T / B) - E; return { B, E, sizes: Array.from({ length: B }, (_, i) => len + (i >= sh ? 1 : 0)) }; }

  function penalty(m, n) {
    let p = 0, dark = 0; const at = (a, b, t) => t ? m[b * n + a] : m[a * n + b];
    for (let t = 0; t < 2; t++) for (let a = 0; a < n; a++) {
      let run = 0, c = -1, h = 0;
      for (let b = 0; b < n; b++) { const q = at(a, b, t); if (q === c) { run++; if (run === 5) p += 3; else if (run > 5) p++; } else { c = q; run = 1; } h = (h << 1 | q) & 2047; if (b >= 10 && (h === 0b10111010000 || h === 0b00001011101)) p += 40; }
    }
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const q = m[y * n + x]; dark += q; if (x && y && q === m[y * n + x - 1] && q === m[(y - 1) * n + x] && q === m[(y - 1) * n + x - 1]) p += 3; }
    return p + Math.floor(Math.abs(dark * 20 - n * n * 10) / (n * n)) * 10;
  }
  const capacity = (v, l) => dataLen(v, l) - (v < 10 ? 2 : 3);

  function encode(text) {
    const d = new TextEncoder().encode(text); let v = 0, l = 'M';
    for (let i = 1; i <= 15 && !v; i++) if (capacity(i, 'M') >= d.length) v = i;   // gušći kodovi koriste nivo L da tačkice ne budu presitne
    if (!v) { l = 'L'; for (let i = 15; i <= MAXV && !v; i++) if (capacity(i, 'L') >= d.length) v = i; }
    if (!v) return null;
    const bits = [], push = (x, k) => { for (let i = k - 1; i >= 0; i--) bits.push(x >> i & 1); }, cap = dataLen(v, l) * 8;
    push(4, 4); push(d.length, v < 10 ? 8 : 16); for (const b of d) push(b, 8);
    push(0, Math.min(4, cap - bits.length)); while (bits.length % 8) bits.push(0); for (let p = 0xec; bits.length < cap; p ^= 0xec ^ 0x11) push(p, 8);
    const cw = []; for (let i = 0; i < bits.length; i += 8) cw.push(parseInt(bits.slice(i, i + 8).join(''), 2));
    const { E, sizes } = layout(v, l), g = rsGen(E), D = [], R = []; let o = 0; for (const s of sizes) { const b = cw.slice(o, o += s); D.push(b); R.push(rsRem(b, g)); }
    const out = []; for (let i = 0; i < Math.max(...sizes); i++) for (const b of D) if (i < b.length) out.push(b[i]); for (let i = 0; i < E; i++) for (const r of R) out.push(r[i]);
    const { n, m, f } = skeleton(v), P = path(n, f); P.forEach((c, i) => m[c] = i >> 3 < out.length ? out[i >> 3] >> (7 - (i & 7)) & 1 : 0);
    let best = null, bp = Infinity;
    for (let k = 0; k < 8; k++) {
      const q = m.slice(); for (const c of P) if (MASK[k](c % n, Math.floor(c / n)) === 0) q[c] ^= 1;
      const F = fmt(l, k); for (const s of fmtCells(n)) s.forEach(([x, y], i) => q[y * n + x] = F >> i & 1);
      const e = penalty(q, n); if (e < bp) { bp = e; best = q; }
    }
    return { n, m: best, version: v, level: l };
  }

  // Ispravljanje grešaka (Berlekamp-Massey, Chien, Forney)
  function rsFix(c, E) {
    const N = c.length, S = []; let bad = 0; for (let i = 0; i < E; i++) { let s = 0; for (const b of c) s = mul(s, EXP[i]) ^ b; S.push(s); bad |= s; } if (!bad) return c;
    let L = 0, m = 1, b = 1, C = [1], B = [1];
    for (let n = 0; n < E; n++) {
      let d = S[n]; for (let i = 1; i <= L; i++) d ^= mul(C[i] || 0, S[n - i]);
      if (!d) { m++; continue; }
      const T = C.slice(), k = mul(d, EXP[255 - LOG[b]]); B.forEach((q, i) => C[i + m] = (C[i + m] || 0) ^ mul(k, q)); for (let i = 0; i < C.length; i++) C[i] = C[i] || 0;
      if (2 * L <= n) { L = n + 1 - L; B = T; b = d; m = 1; } else m++;
    }
    if (2 * L > E) return null;
    const ev = (p, x) => p.reduceRight((a, q) => mul(a, x) ^ q, 0), pos = []; for (let i = 0; i < N; i++) if (!ev(C, EXP[(255 - i) % 255])) pos.push(i);
    if (pos.length !== L) return null;
    const O = Array(E).fill(0); for (let i = 0; i < E; i++) for (let j = 0; j <= i; j++) O[i] ^= mul(S[i - j], C[j] || 0);
    const r = c.slice();
    for (const p of pos) { const X = EXP[(255 - p) % 255]; let d = 0; for (let i = 1; i < C.length; i += 2) d ^= mul(C[i], EXP[LOG[X] * (i - 1) % 255]); if (!d) return null; r[N - 1 - p] ^= mul(EXP[p], mul(ev(O, X), EXP[255 - LOG[d]])); }
    for (let i = 0; i < E; i++) { let s = 0; for (const q of r) s = mul(s, EXP[i]) ^ q; if (s) return null; } return r;
  }

  function decodeMatrix(m, n) {
    const v = (n - 17) / 4; if (v < 1 || v > MAXV || v % 1) return null;
    const bitsAt = s => s.reduce((a, [x, y], i) => a | m[y * n + x] << i, 0), got = fmtCells(n).map(bitsAt); let bd = 4, L, K;
    for (const l of ['L', 'M']) for (let k = 0; k < 8; k++) for (const g of got) { let d = 0; for (let x = g ^ fmt(l, k); x; x &= x - 1) d++; if (d < bd) { bd = d; L = l; K = k; } }
    if (!L) return null;
    const { f } = skeleton(v), P = path(n, f), T = raw(v) >> 3, cw = new Uint8Array(T); P.forEach((c, i) => { if (i >> 3 < T) cw[i >> 3] |= (m[c] ^ (MASK[K](c % n, Math.floor(c / n)) === 0 ? 1 : 0)) << (7 - (i & 7)); });
    const { E, sizes } = layout(v, L), bl = sizes.map(() => []); let o = 0;
    for (let i = 0; i < Math.max(...sizes); i++) sizes.forEach((s, j) => { if (i < s) bl[j].push(cw[o++]); }); for (let i = 0; i < E; i++) bl.forEach(b => b.push(cw[o++]));
    const d = []; for (let j = 0; j < bl.length; j++) { const r = rsFix(bl[j], E); if (!r) return null; d.push(...r.slice(0, sizes[j])); }
    let p = 0; const rd = k => { let x = 0; while (k--) { x = x << 1 | (d[p >> 3] >> (7 - (p & 7)) & 1); p++; } return x; }, out = [];
    while (p + 4 <= d.length * 8) { const t = rd(4); if (!t) break; if (t !== 4) return null; let c = rd(v < 10 ? 8 : 16); if (p + c * 8 > d.length * 8) return null; while (c--) out.push(rd(8)); }
    return new TextDecoder().decode(Uint8Array.from(out));
  }

  /* ---- čitanje sa slike ---- */
  function binarize(g, w, h, div) {
    const I = new Float64Array((w + 1) * (h + 1)), b = new Uint8Array(w * h), rad = Math.round(Math.max(w, h) / div);
    for (let y = 0; y < h; y++) { let r = 0; for (let x = 0; x < w; x++) { r += g[y * w + x]; I[(y + 1) * (w + 1) + x + 1] = I[y * (w + 1) + x + 1] + r; } }
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const x0 = Math.max(0, x - rad), x1 = Math.min(w, x + rad + 1), y0 = Math.max(0, y - rad), y1 = Math.min(h, y + rad + 1), s = (I[y1 * (w + 1) + x1] - I[y0 * (w + 1) + x1] - I[y1 * (w + 1) + x0] + I[y0 * (w + 1) + x0]) / ((x1 - x0) * (y1 - y0)); b[y * w + x] = g[y * w + x] < s * .93 ? 1 : 0; }
    return b;
  }
  const ratio = r => { const t = r[0] + r[1] + r[2] + r[3] + r[4]; if (t < 7) return 0; const u = t / 7, q = u * .6; return Math.abs(r[0] - u) < q && Math.abs(r[1] - u) < q && Math.abs(r[2] - 3 * u) < 3 * q && Math.abs(r[3] - u) < q && Math.abs(r[4] - u) < q ? u : 0; };
  function finders(b, w, h) {
    const F = [];
    const cross = (x, y, dx, dy, lim) => {   // presek kroz centar: [veličina modula, pomeraj centra]
      const at = k => { const X = x + dx * k, Y = y + dy * k; return X >= 0 && Y >= 0 && X < w && Y < h ? b[Y * w + X] : -1; }, r = [0, 0, 0, 0, 0]; if (at(0) !== 1) return null;
      let i = 0; while (at(-i) === 1) i++; const up = i; let j = i; while (at(-j) === 0 && j - i < lim) j++; r[1] = j - i; let k = j; while (at(-k) === 1 && k - j < lim) k++; r[0] = k - j;
      i = 1; while (at(i) === 1) i++; r[2] = up + i - 1; const dn = i - 1; j = i; while (at(j) === 0 && j - i < lim) j++; r[3] = j - i; k = j; while (at(k) === 1 && k - j < lim) k++; r[4] = k - j;
      const u = ratio(r); return u ? [u, (dn - up + 1) / 2] : null;
    };
    for (let y = 0; y < h; y += 2) {
      const r = [0, 0, 0, 0, 0]; let c = 0, run = 0;
      for (let x = 0; x <= w; x++) {
        const q = x < w ? b[y * w + x] : 2; if (q === c) { run++; continue; }
        r.shift(); r.push(run);
        if (c === 1) { const u = ratio(r); if (u) { const X = Math.round(x - r[4] - r[3] - r[2] / 2), V = cross(X, y, 0, 1, w); if (V) { const Y = Math.round(y + V[1]), H = cross(X, Y, 1, 0, w); if (H) { const px = X + H[1], s = (V[0] + H[0]) / 2, e = F.find(o => Math.abs(o.x - px) < 3 * s && Math.abs(o.y - Y) < 3 * s); if (e) { e.x = (e.x * e.n + px) / (e.n + 1); e.y = (e.y * e.n + Y) / (e.n + 1); e.s = (e.s * e.n + s) / (e.n + 1); e.n++; } else F.push({ x: px, y: Y, s, n: 1 }); } } } }
        c = q; run = 1;
      }
    }
    return F.sort((a, c) => c.n - a.n).slice(0, 9);
  }
  function homography(src, dst) {   // 4 para tačaka -> funkcija (x,y)->[X,Y]
    const A = []; src.forEach(([x, y], i) => { const [X, Y] = dst[i]; A.push([x, y, 1, 0, 0, 0, -x * X, -y * X, X], [0, 0, 0, x, y, 1, -x * Y, -y * Y, Y]); });
    for (let i = 0; i < 8; i++) { let p = i; for (let r = i + 1; r < 8; r++) if (Math.abs(A[r][i]) > Math.abs(A[p][i])) p = r; [A[i], A[p]] = [A[p], A[i]]; if (Math.abs(A[i][i]) < 1e-12) return null; for (let r = 0; r < 8; r++) if (r !== i) { const k = A[r][i] / A[i][i]; for (let c = i; c < 9; c++) A[r][c] -= k * A[i][c]; } }
    const q = A.map((r, i) => r[8] / r[i]); return (x, y) => { const d = q[6] * x + q[7] * y + 1; return [(q[0] * x + q[1] * y + q[2]) / d, (q[3] * x + q[4] * y + q[5]) / d]; };
  }
  function tryTriple(b, w, h, a, tr, bl) {
    const at = (x, y) => { x = Math.floor(x); y = Math.floor(y); return x >= 0 && y >= 0 && x < w && y < h ? b[y * w + x] : 0; };
    const half = (p, q, sg) => { const L = Math.hypot(q.x - p.x, q.y - p.y), dx = sg * (q.x - p.x) / L, dy = sg * (q.y - p.y) / L; let st = 0, k = 0; for (; k < L; k += .5) { const c = at(p.x + dx * k + .5, p.y + dy * k + .5); if (st === 0 && !c) st = 1; else if (st === 1 && c) st = 2; else if (st === 2 && !c) break; } return k; };
    const mod = (p, q) => (half(p, q, 1) + half(p, q, -1)) / 7, d1 = Math.hypot(tr.x - a.x, tr.y - a.y), d2 = Math.hypot(bl.x - a.x, bl.y - a.y);
    const e = (d1 * 2 / (mod(a, tr) + mod(tr, a)) + d2 * 2 / (mod(a, bl) + mod(bl, a))) / 2 + 7, v0 = Math.round((e - 17) / 4);
    for (const dv of [0, 1, -1, 2, -2]) {
      const v = v0 + dv, n = v * 4 + 17; if (v < 1 || v > MAXV) continue;
      const k = n - 7, ux = (tr.x - a.x) / k, uy = (tr.y - a.y) / k, vx = (bl.x - a.x) / k, vy = (bl.y - a.y) / k, C = [[a.x + .5, a.y + .5], [tr.x + .5, tr.y + .5], [bl.x + .5, bl.y + .5]], S = [[3.5, 3.5], [n - 3.5, 3.5], [3.5, n - 3.5]];
      const br = [tr.x + bl.x - a.x + .5, tr.y + bl.y - a.y + .5], maps = [];
      if (v > 1) {   // kvadratić za poravnanje dole desno
        const ex = a.x + .5 + (ux + vx) * (k - 3), ey = a.y + .5 + (uy + vy) * (k - 3), R = Math.min(12, 3 + n / 7), c = [];
        for (let i = -R; i <= R; i += .5) for (let j = -R; j <= R; j += .5) { const X = ex + ux * i + vx * j, Y = ey + uy * i + vy * j; if (!at(X, Y)) continue; let s = 0; for (let q = -2; q <= 2; q++) for (let p = -2; p <= 2; p++) s += at(X + ux * p + vx * q, Y + uy * p + vy * q) === (Math.max(Math.abs(p), Math.abs(q)) !== 1 ? 1 : 0) ? 1 : 0; if (s >= 20) c.push([s - .04 * Math.hypot(i, j), X, Y]); }
        c.sort((p, q) => q[0] - p[0]); const used = [];
        for (const [s, X, Y] of c) { if (used.length > 3) break; if (used.some(u => Math.hypot(u[0] - X, u[1] - Y) < 1.5 * Math.hypot(ux, uy))) continue; used.push([X, Y]); const near = c.filter(q => q[0] > s - 1.2 && Math.hypot(q[1] - X, q[2] - Y) < 1.2 * Math.hypot(ux, uy)); maps.push(homography([...S, [n - 6.5, n - 6.5]], [...C, [near.reduce((t, q) => t + q[1], 0) / near.length, near.reduce((t, q) => t + q[2], 0) / near.length]])); }
      }
      maps.push(homography([...S, [n - 3.5, n - 3.5]], [...C, br]));
      for (const H of maps) {
        if (!H) continue; const m = new Uint8Array(n * n);
        for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { let s = 0; for (const [p, q] of [[.5, .5], [.3, .5], [.7, .5], [.5, .3], [.5, .7]]) { const [X, Y] = H(x + p, y + q); s += at(X, Y); } m[y * n + x] = s > 2 ? 1 : 0; }
        let t = 0; for (let i = 8; i < n - 8; i++) t += (m[6 * n + i] === (i + 1) % 2) + (m[i * n + 6] === (i + 1) % 2); if (t < (n - 16) * 2 * .75) continue;
        const r = decodeMatrix(m, n); if (r !== null) return r;
      }
    }
    return null;
  }
  // gray: Float32Array; quick = jedan pokušaj (za živu kameru)
  function scan(gray, w, h, quick) {
    for (const div of quick ? [8] : [8, 16, 4]) {
      const b = binarize(gray, w, h, div), F = finders(b, w, h), T = [];
      for (let i = 0; i < F.length; i++) for (let j = i + 1; j < F.length; j++) for (let k = j + 1; k < F.length; k++) {
        const P = [F[i], F[j], F[k]], sm = P.map(p => p.s); if (Math.max(...sm) > 2 * Math.min(...sm)) continue;
        const d = (p, q) => Math.hypot(p.x - q.x, p.y - q.y), e = [[d(P[1], P[2]), 0], [d(P[0], P[2]), 1], [d(P[0], P[1]), 2]].sort((p, q) => q[0] - p[0]), a = P[e[0][1]]; let [q, r] = P.filter(p => p !== a);
        if ((q.x - a.x) * (r.y - a.y) - (q.y - a.y) * (r.x - a.x) < 0) [q, r] = [r, q];
        const err = Math.abs(e[0][0] ** 2 / (e[1][0] ** 2 + e[2][0] ** 2) - 1) + Math.abs(e[1][0] / e[2][0] - 1); if (err < 1.1) T.push([err, a, q, r]);
      }
      T.sort((a, c) => a[0] - c[0]); for (const t of T.slice(0, quick ? 3 : 10)) { const r = tryTriple(b, w, h, t[1], t[2], t[3]); if (r !== null) return r; }
    }
    return null;
  }
  const api = { encode, decodeMatrix, scan, capacity, MAXV };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.QR = api;
})(typeof self !== 'undefined' ? self : globalThis);
