/* Šifra 30: pravila šifrovanja (radi i u pregledaču i u Node-u) */
(function (root) {
  'use strict';
  // Azbuka: svako slovo je jedan znak, pa je šifra uvek jednoznačna.
  const LETTERS = [...'АБВГДЂЕЖЗИЈКЛЉМНЊОПРСТЋУФХЦЧЏШ'];
  const KEY_LEN = 12;

  // Nasumičan broj 0..n-1 bez pristrasnosti (odbacuje ostatak opsega bajta).
  function randInt(n) {
    const lim = 256 - (256 % n), b = new Uint8Array(1);
    do { root.crypto.getRandomValues(b); } while (b[0] >= lim);
    return b[0] % n;
  }

  // Latinica -> ćirilica. Dvoslov se spaja samo kad je drugo slovo latinično, pa „нј“ sa ćirilične tastature ostaje kako jeste.
  const MAP = { a: 'а', b: 'б', v: 'в', g: 'г', d: 'д', 'đ': 'ђ', e: 'е', 'ž': 'ж', z: 'з', i: 'и', j: 'ј', k: 'к', l: 'л', m: 'м', n: 'н', o: 'о', p: 'п', r: 'р', s: 'с', t: 'т', 'ć': 'ћ', u: 'у', f: 'ф', h: 'х', c: 'ц', 'č': 'ч', 'š': 'ш', q: 'к', w: 'в', x: 'кс', y: 'и' };
  const TWO = { 'лj': 'љ', 'нj': 'њ', 'дž': 'џ' };
  function toCyr(text) {
    let o = '';
    for (const c of text.normalize('NFC')) {
      const l = c.toLowerCase(), p = o.slice(-1), two = TWO[p.toLowerCase() + l];
      if (two) { o = o.slice(0, -1) + (p === p.toLowerCase() ? two : two.toUpperCase()); continue; }
      const m = MAP[l]; o += m ? (c === l ? m : m.toUpperCase()) : c;
    }
    return o;
  }
  const N = LETTERS.length;
  const newKey = () => Array.from({ length: KEY_LEN }, () => randInt(N));
  const decrypt = (codes, key) => codes.map((c, i) => c < 0 ? -1 : (((c - key[i % key.length]) % N) + N) % N);
  const lettersToText = a => a.map(i => i < 0 ? '?' : LETTERS[i]).join('');

  // "4-1-7", "4 1 7", "4, 1, 7" -> [4,1,7]; null ako nije ispravan.
  function parseKey(s) {
    const p = s.trim().split(/[^0-9]+/).filter(Boolean).map(Number);
    return p.length && p.every(n => n < N) ? p : null;
  }

  /* ---- kratka šifra: sažet tekst + 3 kontrolna znaka, pa se svaki znak pomera po ključu ----
     Pomeraji se izvode iz ključa (PBKDF2), pa je svaki od najviše 50 znakova pomeren drugačije. */
  const MAX = 50, CHECK = 3;
  const P = () => root.Pack || require('./pack.js');
  function check(d) {
    let h = 2166136261; for (const x of [d.length, ...d]) h = Math.imul(h ^ (x + 1), 16777619) >>> 0;
    h ^= h >>> 15; h = Math.imul(h, 2246822519) >>> 0; h ^= h >>> 13; h = (h >>> 0) % 27000;
    return [Math.floor(h / 900), Math.floor(h / 30) % 30, h % 30];
  }
  async function shifts(key) {
    const s = root.crypto.subtle, e = t => new TextEncoder().encode(t), base = await s.importKey('raw', e(key.join('-')), 'PBKDF2', false, ['deriveBits']);
    const b = new Uint8Array(await s.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: e('sifra30 kratka 1'), iterations: 300000 }, base, 640));
    return Array.from(b.filter(x => x < 240).slice(0, MAX), x => x % 30);
  }
  // Koliko znakova treba i kako će tekst izgledati posle otključavanja.
  function measure(text) { const r = P().encode(text); return { ...r, size: r.digits === null ? Infinity : r.digits.length ? r.digits.length + CHECK : 0 }; }
  async function seal(digits, key) { const s = await shifts(key); return [...digits, ...check(digits)].map((x, i) => (x + s[i]) % N); }
  const valid = d => { const p = d.slice(0, -CHECK), k = check(p); return k.every((x, i) => x === d[p.length + i]) ? P().decode(p) : null; };
  // {text, fix}: fix = {at, to} ako je jedan pogrešan znak sam ispravljen; null ako se ključ i šifra ne slažu.
  async function open(codes, key) {
    if (codes.length <= CHECK || codes.length > MAX || codes.filter(c => c < 0).length > 1) return null;
    const s = await shifts(key), d = codes.map((c, i) => c < 0 ? -1 : (c - s[i] + N) % N), hole = d.indexOf(-1);
    if (hole < 0) { const t = valid(d); if (t !== null) return { text: t }; }
    const hits = [];
    for (let i = 0; i < d.length; i++) { if (hole >= 0 && i !== hole) continue; for (let v = 0; v < N; v++) if (v !== d[i]) { const q = d.slice(); q[i] = v; const t = valid(q); if (t !== null) hits.push({ text: t, fix: { at: i, to: (v + s[i]) % N } }); } }
    return hits.length === 1 ? hits[0] : null;
  }

  const api = { LETTERS, N, KEY_LEN, MAX, newKey, toCyr, measure, seal, open, decrypt, lettersToText, parseKey };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.Cipher = api;
})(typeof self !== 'undefined' ? self : globalThis);
