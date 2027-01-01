/* Šifra 30: pravila šifrovanja (radi i u pregledaču i u Node-u) */
(function (root) {
  'use strict';
  // Novo pismo: 27 slova, LJ/NJ/DŽ su po dva slova da bi svaki znak bio jednoznačan.
  const LATIN = [...'ABCČĆDĐEFGHIJKLMNOPRSŠTUVZŽ'];
  const CYR = [...'АБВГДЂЕЖЗИЈКЛЉМНЊОПРСТЋУФХЦЧЏШ'];
  const LETTERS = 'A B C Č Ć D DŽ Đ E F G H I J K L LJ M N NJ O P R S Š T U V Z Ž'.split(' ');
  const BASES = ['○', '△', '□', '◇', '∩'];
  const MARKS = ['•', '|', ':', '/', '+', '×'];
  const KEY_LEN = 12;

  // Nasumičan broj 0..n-1 bez pristrasnosti (odbacuje ostatak opsega bajta).
  function randInt(n) {
    const lim = 256 - (256 % n), b = new Uint8Array(1);
    do { root.crypto.getRandomValues(b); } while (b[0] >= lim);
    return b[0] % n;
  }

  const ONES = ['nula', 'jedan', 'dva', 'tri', 'četiri', 'pet', 'šest', 'sedam', 'osam', 'devet',
    'deset', 'jedanaest', 'dvanaest', 'trinaest', 'četrnaest', 'petnaest', 'šesnaest', 'sedamnaest', 'osamnaest', 'devetnaest'];
  const TENS = ['', '', 'dvadeset', 'trideset', 'četrdeset', 'pedeset', 'šezdeset', 'sedamdeset', 'osamdeset', 'devedeset'];
  const HUND = ['', 'sto', 'dvesta', 'trista', 'četiristo', 'petsto', 'šeststo', 'sedamsto', 'osamsto', 'devetsto'];

  function below1000(n, fem) {
    const w = [];
    if (n >= 100) { w.push(HUND[Math.floor(n / 100)]); n %= 100; }
    if (n >= 20) { w.push(TENS[Math.floor(n / 10)]); n %= 10; }
    if (n > 0) w.push(fem && n === 1 ? 'jedna' : fem && n === 2 ? 'dve' : ONES[n]);
    return w.join(' ');
  }
  function plural(n, one, few, many) {
    const t = n % 100, o = n % 10;
    if (t >= 11 && t <= 14) return many;
    return o === 1 ? one : o >= 2 && o <= 4 ? few : many;
  }
  function numberToWords(s) {
    // Vodeća nula ili predugačak broj (npr. telefon): cifra po cifra.
    if ((s.length > 1 && s[0] === '0') || s.length > 9) return [...s].map(d => ONES[+d]).join(' ');
    let n = +s;
    if (n === 0) return 'nula';
    const w = [], m = Math.floor(n / 1e6), k = Math.floor(n / 1000) % 1000;
    if (m) w.push(m === 1 ? 'milion' : below1000(m) + ' ' + plural(m, 'milion', 'miliona', 'miliona'));
    if (k) w.push(k === 1 ? 'hiljadu' : below1000(k, true) + ' ' + plural(k, 'hiljada', 'hiljade', 'hiljada'));
    if (n % 1000) w.push(below1000(n % 1000));
    return w.join(' ');
  }

  // Tekst -> niz indeksa slova (0..29). dropped = slova koja šifra ne poznaje.
  const digits = t => t
      .replace(/(\d)[.](?=\d{3}(?!\d))/g, '$1')      // 1.200 -> 1200
      .replace(/(\d),(?=\d)/g, '$1 zarez ')          // 3,5 -> 3 zarez 5
      .replace(/\d+/g, d => ' ' + numberToWords(d) + ' ');
  function toLetters(text, LETTERS) {
    let t = digits(text.normalize('NFKC'))
      .toUpperCase()
      .replace(/Q/g, 'K').replace(/W/g, 'V').replace(/X/g, 'KS').replace(/Y/g, 'I');
    const out = [], dropped = new Set();
    for (let i = 0; i < t.length; i++) {
      const two = LETTERS.indexOf(t.substr(i, 2));
      if (t.length > i + 1 && two >= 0) { out.push(two); i++; continue; }
      const one = LETTERS.indexOf(t[i]);
      if (one >= 0) out.push(one);
      else if (/\p{L}/u.test(t[i])) dropped.add(t[i]);
    }
    return { letters: out, dropped: [...dropped] };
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
  function cyrLetters(text) {
    const t = toCyr(digits(text.normalize('NFKC'))).toUpperCase(), letters = [], dropped = new Set();
    for (const c of t) { const i = CYR.indexOf(c); if (i >= 0) letters.push(i); else if (/\p{L}/u.test(c)) dropped.add(c); }
    return { letters, dropped: [...dropped] };
  }

  // Isto pravilo pomeranja za obe abecede.
  function scheme(LETTERS) {
  const N = LETTERS.length;
  const newKey = () => Array.from({ length: KEY_LEN }, () => randInt(N));
  const encrypt = (letters, key) => letters.map((l, i) => (l + key[i % key.length]) % N);
  const decrypt = (codes, key) => codes.map((c, i) => c < 0 ? -1 : (((c - key[i % key.length]) % N) + N) % N);
  const lettersToText = a => a.map(i => i < 0 ? '?' : LETTERS[i]).join('');

  // "4-1-7", "4 1 7", "4, 1, 7" -> [4,1,7]; null ako nije ispravan.
  function parseKey(s) {
    const p = s.trim().split(/[^0-9]+/).filter(Boolean).map(Number);
    return p.length && p.every(n => n < N) ? p : null;
  }

  return { LETTERS, N, newKey, toLetters: t => toLetters(t, LETTERS), encrypt, decrypt, lettersToText, parseKey };
  }
  const symbol = c => BASES[Math.floor(c / 6)] + MARKS[c % 6];

  const api = { ...scheme(LETTERS), lat: scheme(LATIN), cyr: { ...scheme(CYR), toLetters: cyrLetters }, toCyr, BASES, MARKS, KEY_LEN, symbol, numberToWords };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.Cipher = api;
})(typeof self !== 'undefined' ? self : globalThis);
