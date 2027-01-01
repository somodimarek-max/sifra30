/* Sažimanje: srpski tekst -> što kraći niz brojeva 0..29 (i nazad, tačno isti tekst).
   Aritmetičko kodiranje sa rečnikom; sve računa celim brojevima, pa je isto na svakom uređaju. */
(function (root) {
  'use strict';
  const ABC = [...'абвгдђежзијклљмнњопрстћуфхцчџш'], END = 30, N = 30n;
  if (typeof module !== 'undefined' && !root.SIFRA_WORDS) require('./words.js');
  const toCyr = (root.Cipher || require('./cipher.js')).toCyr;
  const table = f => { const c = [0]; for (const x of f) c.push(c[c.length - 1] + x); return { c, t: c[c.length - 1] }; };

  /* ---- model ---- */
  const words = [], caps = [], freq = [], idx = new Map();
  for (const l of root.SIFRA_WORDS.w) { const [q, ...ws] = l.split(' '); for (const x of ws) { const cap = x[0] === '*', w = cap ? x.slice(1) : x; idx.set(w, words.length); words.push(w); caps.push(cap); freq.push(+q); } }
  const LEX = table(freq), next = new Map(root.SIFRA_WORDS.p.map(l => { const [a, ...b] = l.split(' '); return [a, b.map(w => idx.get(w))]; }));
  const TYPE = table([84, 4, 12]), HIT = table([9, 11]), EVEN = new Map(), even = n => EVEN.get(n) || (EVEN.set(n, table(Array(n).fill(1))), EVEN.get(n));   // rečnik, broj, slovo po slovo
  const CAPS = { start: table([400, 1, 6]), name: table([1, 30, 1]), low: table([1, 60, 1200]) };   // start: [kao početak rečenice, SVE VELIKO, malo]
  // Između reči: razmak, ", ", ". ", "! ", "? ", kraj, ".", "!", "?" na kraju, slepljeno, novi red, pojedinačan znak
  const GAP = [' ', ', ', '. ', '! ', '? ', '$', '.$', '!$', '?$', '', '\n'], RAW = [...' .,!?:;-–()"\'/%+&@€…=*#'], ONE = GAP.length;
  const SEP = table([800, 55, 32, 10, 12, 45, 18, 10, 12, 6, 3, 12]), START = table([1, 1, 1, 1, 1, 1, 1, 1, 1, 400, 1, 12]), LEN = table([40, 40, 8, 8, 2, 1, 1, 1, 2, 2, 1, 1]);
  const cnt = [new Map(), new Map(), new Map(), new Map()];
  words.forEach((w, i) => { const a = [...w].map(c => ABC.indexOf(c)).concat(END), k = Math.ceil(Math.sqrt(freq[i])); a.forEach((x, j) => { for (let o = 0; o < 4; o++) { const ctx = a.slice(Math.max(0, j - o), j).join() + '|' + Math.min(j, o); let m = cnt[o].get(ctx); if (!m) cnt[o].set(ctx, m = { n: 0, c: Array(31).fill(0) }); m.c[x] += k; m.n += k; } }); });
  function letter(h) {
    const f = Array(31).fill(1); if (!h.length) f[END] = 0;
    for (let o = 0; o < 4; o++) { const m = cnt[o].get(h.slice(Math.max(0, h.length - o)).join() + '|' + Math.min(h.length, o)); if (m && (o === 0 || h.length >= o)) { const s = [60, 200, 600, 1500][o] * Math.min(m.n, 40); for (let x = 0; x < 31; x++) if (h.length || x !== END) f[x] += Math.floor(s * m.c[x] / (m.n * 10)); } }
    return table(f);
  }

  /* ---- jedan prolaz koji i kodira i dekodira: io(tabela, simbol?) vraća simbol ---- */
  const isW = c => c !== undefined && /[\d\u0452\u0458-\u045b\u045f\u0430-\u0448]/.test(c.toLowerCase()) && !/[йщъ]/i.test(c);
  const up = w => w[0].toUpperCase() + w.slice(1);
  function gapAt(s, i) {   // koji razmak počinje na mestu i
    if (i >= s.length) return 5; const r = s.length - i, c = s[i];
    if (isW(c)) return 9;
    if (r === 1 && '.!?'.includes(c)) return 6 + '.!?'.indexOf(c);
    if (s[i + 1] === ' ' && isW(s[i + 2])) { const k = ', . ! ? '.indexOf(c + ' '); if (k >= 0) return 1 + k / 2; }
    if (c === ' ' && isW(s[i + 1])) return 0; if (c === '\n' && isW(s[i + 1])) return 10;
    return ONE;
  }
  function walk(io, s, mid) {   // mid: nastavak rečenice iz prethodnog reda
    const enc = s !== undefined; let out = '', i = 0, tab = START, sent = !mid, prev = '';
    for (let guard = 0; guard < 600; guard++) {
      const g = io(tab, enc ? gapAt(s, i) : 0); tab = SEP;
      if (g === ONE) { const c = RAW[io(even(RAW.length), enc ? RAW.indexOf(s[i]) : 0)]; out += c; i++; if ('.!?'.includes(c)) sent = true; prev = ''; tab = START; continue; }
      const t = GAP[g]; if (t.endsWith('$')) return out + t.slice(0, -1);
      out += t; i += t.length; if (/[.!?\n]/.test(t)) sent = true; if (t !== ' ') prev = '';
      let m = enc ? /^(\d+|[^\d\s\p{P}\p{S}]+)/u.exec(s.slice(i))[0] : '', low = m.toLowerCase(), w;
      const nx = next.get(prev), at = enc && nx ? nx.indexOf(idx.get(low)) : -1; let id = -1;
      if (nx && io(HIT, at >= 0 ? 0 : 1) === 0) id = nx[io(even(nx.length), at)];
      else {
        const ty = io(TYPE, enc ? (/^\d/.test(m) ? 1 : idx.has(low) ? 0 : 2) : 0);
        if (ty === 1) { const part = m.slice(0, 12), n = io(LEN, part.length - 1) + 1; w = ''; for (let k = 0; k < n; k++) w += io(even(10), enc ? +part[k] : 0); out += w; i += n; sent = false; prev = ''; continue; }
        if (ty === 0) id = io(LEX, enc ? idx.get(low) : 0);
        else { const h = []; w = ''; for (let k = 0; ; k++) { const x = io(letter(h), enc ? (k < low.length ? ABC.indexOf(low[k]) : END) : 0); if (x === END) break; h.push(x); w += ABC[x]; if (h.length > 60) return null; } }
      }
      if (id >= 0) w = words[id];
      const all = w.length > 1 && m === m.toUpperCase(), first = enc && m[0] !== low[0];
      if (sent) { const c = io(CAPS.start, all ? 1 : 0); m = c === 1 ? w.toUpperCase() : up(w); }   // prvo slovo rečenice je uvek veliko
      else { const c = io(id >= 0 && caps[id] ? CAPS.name : CAPS.low, all ? 0 : first ? 1 : 2); m = c === 0 ? w.toUpperCase() : c === 1 ? up(w) : w; }
      out += m; i += m.length; sent = false; prev = w;
    }
    return null;
  }

  // Ulepša unos: ćirilica, jedan razmak, bez znakova koje šifra ne poznaje.
  function clean(text) {
    const t = toCyr(text).replace(/[„“”«»]/g, '"').replace(/[’‘]/g, "'").replace(/—/g, '–').replace(/\r/g, '').replace(/[ \t\u00a0]+/g, ' ').replace(/ ?\n[ \n]*/g, '\n').trim(), drop = new Set();
    let s = ''; for (const c of t) { if (c === '\n' || isW(c) || RAW.includes(c)) s += c; else drop.add(c); }
    return { s: s.replace(/ {2,}/g, ' ').replace(/\n(?![\p{L}\d])/gu, ' ').trim(), dropped: [...drop] };
  }
  function encode(text, mid) {
    const { s, dropped } = clean(text); if (!/[\p{L}\d]/u.test(s)) return { digits: [], text: '', dropped };
    let lo = 0n, wd = 1n, D = 1n; const io = (t, x) => { const a = t.c[x], f = t.c[x + 1] - a; if (!(f > 0)) throw Error('model'); const T = BigInt(t.t); lo = lo * T + BigInt(a) * wd; wd *= BigInt(f); D *= T; return x; };
    const shown = walk(io, s, mid); if (shown === null) return { digits: null, text: s, dropped };
    let p = 1n; for (let n = 0; ; n++, p *= N) { const v = (lo * p + D - 1n) / D; if (v * D < (lo + wd) * p && v < p) { const d = []; let x = v; for (let k = 0; k < n; k++) { d.unshift(Number(x % N)); x /= N; } return { digits: d, text: shown, dropped }; } }
  }
  function decode(digits, mid) {
    let num = 0n, den = 1n; for (const d of digits) { num = num * N + BigInt(d); den *= N; }
    const io = t => { const T = BigInt(t.t), v = Number(num * T / den); let a = 0, b = t.c.length - 1; while (b - a > 1) { const m = (a + b) >> 1; if (t.c[m] <= v) a = m; else b = m; } num = num * T - BigInt(t.c[a]) * den; den *= BigInt(t.c[a + 1] - t.c[a]); return a; };
    const s = walk(io, undefined, mid); if (s === null) return null;
    const r = encode(s, mid).digits; return r && r.length === digits.length && r.every((x, i) => x === digits[i]) ? s : null;   // mora da da istu šifru
  }
  const api = { encode, decode, clean, size: words.length };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.Pack = api;
})(typeof self !== 'undefined' ? self : globalThis);
