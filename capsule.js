/* Zapis za vremensku kapsulu. NE MENJAJ: papiri zakopani 2027. moraju da se pročitaju.
   Svaki cilj -> jedan ili više redova od najviše 50 slova. Red = sažet tekst + 5 kontrolnih slova,
   a svako slovo je pomereno po azbuci za broj izveden iz ključa i rednog broja reda. */
(function (root) {
  'use strict';
  const N = 30, MAX = 50, CHECK = 5, BODY = MAX - CHECK, ROWS = 99;
  const P = root.Pack || require('./pack.js'), utf = s => new TextEncoder().encode(s);

  /* ---- SHA-256 / HMAC / PBKDF2: sopstveno, da radi i gde pregledač ne daje crypto.subtle ---- */
  const K = new Uint32Array(64), H0 = new Uint32Array(8);
  { const frac = (x, r) => Math.floor((Math.pow(x, r) % 1) * 4294967296); let p = 2, i = 0; while (i < 64) { let ok = true; for (let d = 2; d * d <= p; d++) if (p % d === 0) ok = false; if (ok) { if (i < 8) H0[i] = frac(p, 1 / 2); K[i++] = frac(p, 1 / 3); } p++; } }
  const W = new Int32Array(64);
  function block(h, m, o) {
    for (let i = 0; i < 16; i++) W[i] = m[o + i];
    for (let i = 16; i < 64; i++) { const a = W[i - 15], b = W[i - 2]; W[i] = (((a >>> 7 | a << 25) ^ (a >>> 18 | a << 14) ^ a >>> 3) + W[i - 7] + ((b >>> 17 | b << 15) ^ (b >>> 19 | b << 13) ^ b >>> 10) + W[i - 16]) | 0; }
    let [a, b, c, d, e, f, g, k] = h;
    for (let i = 0; i < 64; i++) {
      const t = (k + ((e >>> 6 | e << 26) ^ (e >>> 11 | e << 21) ^ (e >>> 25 | e << 7)) + (e & f ^ ~e & g) + K[i] + W[i]) | 0, u = (((a >>> 2 | a << 30) ^ (a >>> 13 | a << 19) ^ (a >>> 22 | a << 10)) + (a & b ^ a & c ^ b & c)) | 0;
      k = g; g = f; f = e; e = (d + t) | 0; d = c; c = b; b = a; a = (t + u) | 0;
    }
    h[0] += a; h[1] += b; h[2] += c; h[3] += d; h[4] += e; h[5] += f; h[6] += g; h[7] += k;
  }
  function words(bytes, before) {   // dopuna na blokove od 64 bajta
    const n = bytes.length, t = Math.ceil((n + 9) / 64) * 16, w = new Int32Array(t);
    for (let i = 0; i < n; i++) w[i >> 2] |= bytes[i] << (24 - i % 4 * 8); w[n >> 2] |= 128 << (24 - n % 4 * 8); w[t - 1] = (n + before) * 8; return w;
  }
  const hash = (start, bytes, before) => { const h = Uint32Array.from(start), w = words(bytes, before); for (let o = 0; o < w.length; o += 16) block(h, w, o); return h; };
  const toBytes = h => { const b = new Uint8Array(32); for (let i = 0; i < 32; i++) b[i] = h[i >> 2] >>> (24 - i % 4 * 8); return b; };
  function hmac(key) {
    let k = key.length > 64 ? toBytes(hash(H0, key, 0)) : key; const pad = x => { const b = new Uint8Array(64).fill(x); k.forEach((v, i) => b[i] ^= v); const h = Uint32Array.from(H0), w = new Int32Array(16); b.forEach((v, i) => w[i >> 2] |= v << (24 - i % 4 * 8)); block(h, w, 0); return h; };
    const I = pad(0x36), O = pad(0x5c); return m => toBytes(hash(O, toBytes(hash(I, m, 64)), 64));
  }
  function pbkdf2(pass, salt, rounds) { const f = hmac(pass), s = new Uint8Array(salt.length + 4); s.set(salt); s[s.length - 1] = 1; let u = f(s); const r = Uint8Array.from(u); for (let i = 1; i < rounds; i++) { u = f(u); for (let k = 0; k < 32; k++) r[k] ^= u[k]; } return r; }

  const SALT = 'sifra30 kapsula 1', ROUNDS = 200000;
  async function master(key, slow) {
    const p = utf(key.join('-')), s = utf(SALT), sub = !slow && root.crypto && root.crypto.subtle;
    if (sub) try { const b = await sub.importKey('raw', p, 'PBKDF2', false, ['deriveBits']); return new Uint8Array(await sub.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: s, iterations: ROUNDS }, b, 256)); } catch { /* ispod bez pomoći pregledača */ }
    return pbkdf2(p, s, ROUNDS);
  }
  // Pomeraji za red n. Vrsta: '' ceo cilj, '+' cilj se nastavlja u sledećem redu, '.' poslednji red na listu.
  // Znak '-' ispred: red je nastavak prethodnog.
  const KINDS = ['', '+', '.', '-', '-+', '-.'], ends = k => k.endsWith('.'), goes = k => k.endsWith('+'), mid = k => k[0] === '-';
  function streams(mk) {
    const f = hmac(mk), memo = {};
    return (n, kind) => { const id = n + kind; if (memo[id]) return memo[id]; const s = []; for (let c = 0; s.length < MAX + 2; c++) for (const b of f(utf(id + '/' + c))) if (b < 240) s.push(b % N); return memo[id] = s; };
  }
  function check(d, n) {   // jedan broj 0..30^5-1 za prvih n cifara
    let h = Math.imul(2166136261 ^ (n + 1), 16777619); for (let i = 0; i < n; i++) h = Math.imul(h ^ (d[i] + 1), 16777619);
    h ^= h >>> 15; h = Math.imul(h, 2246822519); h ^= h >>> 13; h = Math.imul(h, 3266489917); h ^= h >>> 16; return (h >>> 0) % 24300000;
  }
  const tail = v => [810000, 27000, 900, 30, 1].map(p => Math.floor(v / p) % 30);

  /* ---- pravljenje ---- */
  // Cilj -> delovi koji staju u po jedan red: [{digits, text}]
  function split(text) {
    const whole = P.clean(text).s.replace(/\n/g, ' '), out = [], fit = s => { const r = P.encode(s, out.length > 0); return r.digits && r.digits.length <= BODY ? { digits: r.digits, text: r.text } : null; };
    if (!/[\p{L}\d]/u.test(whole)) return [];
    let rest = whole;
    while (rest) {
      const w = rest.split(' '); let lo = 0, hi = w.length, best = null;
      while (lo < hi) { const m = (lo + hi + 1) >> 1, r = fit(w.slice(0, m).join(' ')); if (r) { lo = m; best = r; } else hi = m - 1; }
      if (!lo) { let k = Math.min(rest.length, 40); while (k > 1 && !(best = fit(rest.slice(0, k)))) k--; if (!best) return out; rest = rest.slice(k); }   // jedna predugačka reč
      else rest = w.slice(lo).join(' ');
      out.push(best);
    }
    return out;
  }
  const size = text => split(text).map(p => p.digits.length + CHECK);
  async function seal(goals, key) {   // -> redovi [{n, goal, kind, codes}]
    const st = streams(await master(key)), rows = [];
    const all = goals.map(split), total = all.flat().length;
    all.forEach((parts, g) => { parts.forEach((p, i) => { const n = rows.length + 1, kind = (i ? '-' : '') + (i < parts.length - 1 ? '+' : n === total ? '.' : ''), s = st(n, kind); rows.push({ n, goal: g, kind, codes: [...p.digits, ...tail(check(p.digits, p.digits.length))].map((x, j) => (x + s[j]) % N) }); }); });
    return rows;
  }

  /* ---- čitanje ---- */
  const good = (d, len) => { const n = len - CHECK; return n > 0 && len <= MAX && check(d, n) === (((d[n] * 30 + d[n + 1]) * 30 + d[n + 2]) * 30 + d[n + 3]) * 30 + d[n + 4]; };
  const buf = new Int32Array(MAX + 4);
  function done(c, s, kind) { const L = c.length; for (let i = 0; i < L; i++) buf[i] = (c[i] - s[i] + N) % N; return good(buf, L) ? P.decode(Array.from(buf.subarray(0, L - CHECK)), mid(kind)) : null; }
  // Popravke jednog reda: pogrešno, nečitko (do dva), preskočeno ili suvišno slovo. Vraća se samo jednoznačna.
  function repair(c, s, kind) {
    const L = c.length, hits = new Map(), hole = []; c.forEach((x, i) => { if (x < 0) hole.push(i); }); if (hole.length > 2) return null;
    const hit = (len, how, at, was = -1) => { const d = Array.from(buf.subarray(0, len)), t = P.decode(d.slice(0, -CHECK), mid(kind)); if (t !== null) hits.set(t, { text: t, codes: d.map((x, i) => (x + s[i]) % N), how, at, was }); };
    const load = (from, to, shift) => { for (let i = from; i < to; i++) buf[i + shift] = (c[i] - s[i + shift] + N) % N; };
    load(0, L, 0);
    if (hole.length) { const [a, b = -1] = hole; for (let v = 0; v < N; v++) { buf[a] = v; if (b < 0) { if (good(buf, L)) hit(L, 'hole', a); } else for (let w = 0; w < N; w++) { buf[b] = w; if (good(buf, L)) hit(L, 'hole', a); } } if (b < 0) { load(0, a, 0); load(a + 1, L, -1); if (good(buf, L - 1)) hit(L - 1, 'extra', a); } }
    else {
      for (let i = 0; i < L; i++) { const o = buf[i]; for (let v = 0; v < N; v++) { if (v === o) continue; buf[i] = v; if (good(buf, L)) hit(L, 'wrong', i, c[i]); } buf[i] = o; }
      load(1, L, -1); for (let i = 0; i < L; i++) { if (i) buf[i - 1] = (c[i - 1] - s[i - 1] + N) % N; if (good(buf, L - 1)) hit(L - 1, 'extra', i, c[i]); }   // suvišno slovo na mestu i
      if (L < MAX) { load(0, L, 1); for (let i = 0; i <= L; i++) { if (i) buf[i - 1] = (c[i - 1] - s[i - 1] + N) % N; for (let v = 0; v < N; v++) { buf[i] = v; if (good(buf, L + 1)) hit(L + 1, 'missing', i); } } }   // preskočeno pre mesta i
    }
    return hits.size === 1 ? [...hits.values()][0] : null;
  }
  /* lines = redovi slova sa papira (niz nizova 0..29, -1 = nečitko). Naslov, brojevi i mrlje se preskaču sami.
     -> { rows: [{n, kind, text, codes, from, to, fixed}], lost: neprepoznate linije, whole: da li je nađen poslednji red } */
  async function open(lines, key, slow) {
    const st = streams(await master(key, slow)), L = lines.length, seg = [];
    const cuts = (i, k, skip) => { const all = [].concat(...lines.slice(i, i + k)), o = []; for (let v = 0; v <= skip && v < lines[i].length; v++) if (all.length - v > CHECK && all.length - v <= MAX + 1) o.push(all.slice(v)); return o; };
    for (let i = 0; i < L; i++) for (let k = 1; k <= 7 && i + k <= L; k++) for (const c of cuts(i, k, 3)) {
      if (c.length > MAX || c.includes(-1)) continue;
      for (let n = 1; n <= Math.min(ROWS, L + 20); n++) for (const kind of KINDS) { const t = done(c, st(n, kind), kind); if (t !== null) seg.push({ n, kind, text: t, codes: c, from: i, to: i + k, fixed: false }); }
    }
    // najbolji niz redova koji ide redom i po papiru i po broju
    seg.sort((a, b) => a.from - b.from); const best = seg.map(x => ({ w: x.codes.length, p: -1 }));
    seg.forEach((x, i) => { for (let j = 0; j < i; j++) if (seg[j].to <= x.from && seg[j].n < x.n && best[j].w + x.codes.length > best[i].w) best[i] = { w: best[j].w + x.codes.length, p: j }; });
    let e = -1; best.forEach((b, i) => { if (e < 0 || b.w > best[e].w) e = i; }); const rows = []; for (; e >= 0; e = best[e].p) rows.unshift(seg[e]);
    // rupe: popravi redove između sigurnih
    const fill = (a, b, n0, n1, end) => {   // end: pre ovog mesta nema sigurnog kraja lista
      for (let i = a; i < b && n0 <= n1; i++) for (let n = n0; n <= Math.min(n1, n0 + 2); n++) for (let k = 1; k <= 7 && i + k <= b; k++) {
        if (k > 1 && lines[i + k - 2].length < 8) break;   // kratka linija je kraj reda
        for (const c of cuts(i, k, 1)) for (const kind of KINDS) {
          if (ends(kind) && !end) continue;
          const r = repair(c, st(n, kind), kind); if (r) return [{ ...r, n, kind, from: i, to: i + k, fixed: true }, ...(ends(kind) ? [] : fill(i + k, b, n + 1, n1, end))];
        }
      }
      return [];
    };
    const out = []; let at = 0, n = 1;
    for (const r of rows) { out.push(...fill(at, r.from, n, r.n - 1, false), r); at = r.to; n = r.n + 1; }
    if (!rows.length || !ends(rows[rows.length - 1].kind)) out.push(...fill(at, L, n, ROWS, true));
    const used = new Set(out.flatMap(r => Array.from({ length: r.to - r.from }, (_, i) => r.from + i)));
    // bez ijednog potpuno tačnog reda, mali broj „popravljenih“ je slučajnost pogrešnog ključa
    if (!rows.length && (used.size * 3 < L || out.length === 1 && !(out[0].n === 1 && ends(out[0].kind)))) { out.length = 0; used.clear(); }
    return { rows: out, lost: lines.map((l, i) => i).filter(i => lines[i].length && !used.has(i)), whole: out.length > 0 && ends(out[out.length - 1].kind) };
  }
  // Redovi -> ciljevi; red koji nedostaje ostaje vidljiv kao rupa.
  function goals(rows, whole) {   // -> [{text, rows, missing:[brojevi redova], tail}]
    const out = []; let cur = null, n = 1;
    for (const r of rows) {
      if (r.n > n) { const miss = Array.from({ length: r.n - n }, (_, i) => n + i); if (cur) cur.missing.push(...miss); else out.push({ text: '', rows: [], missing: miss }); cur = null; }
      if (cur && !mid(r.kind)) cur = null;
      if (!cur) { const last = out[out.length - 1]; if (mid(r.kind) && last && last.missing.length) { cur = last; cur.text += (cur.text ? ' ' : '') + '[…]'; } else out.push(cur = { text: '', rows: [], missing: [] }); }
      cur.text += (cur.text ? ' ' : '') + r.text; cur.rows.push(r); if (!goes(r.kind)) cur = null; n = r.n + 1;
    }
    if (whole === false) out.push({ text: '', rows: [], missing: [n], tail: true }); return out;
  }
  const api = { MAX, CHECK, ROWS, split, size, seal, open, goals, master, pbkdf2 };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.Capsule = api;
})(typeof self !== 'undefined' ? self : globalThis);
