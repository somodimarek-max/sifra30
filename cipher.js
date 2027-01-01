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
  const lettersToText = a => a.map(i => i < 0 ? '?' : LETTERS[i]).join('');

  // "4-1-7", "4 1 7", "4, 1, 7" -> [4,1,7]; null ako nije ispravan.
  function parseKey(s) {
    const p = s.trim().split(/[^0-9]+/).filter(Boolean).map(Number);
    return p.length && p.every(n => n < N) ? p : null;
  }

  const api = { LETTERS, N, KEY_LEN, newKey, toCyr, lettersToText, parseKey };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.Cipher = api;
})(typeof self !== 'undefined' ? self : globalThis);
