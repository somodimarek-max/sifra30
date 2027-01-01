/* Šifra 30: 10 znakova sa papira + ključ zajedno otvaraju jedan cilj. Radi i u pregledaču i u Node-u.
   Sam tekst ne staje u 10 znakova, pa stoji u bazi, zaključan. Ni mesto u bazi ne može da se nađe bez znakova i ključa. */
(function (root) {
  'use strict';
  const N = 30, LEN = 10, KEY_LEN = 6, ROUNDS = 200000, MAX = 2000, C = root.crypto, te = new TextEncoder(), td = new TextDecoder('utf-8', { fatal: true });
  // Nasumičan broj 0..n-1 bez pristrasnosti
  function randInt(n) { const lim = 256 - 256 % n, b = new Uint8Array(1); do C.getRandomValues(b); while (b[0] >= lim); return b[0] % n; }
  const rand = (len, n) => Array.from({ length: len }, () => randInt(n));
  // Poslednji znak je kontrolni: težine su uzajamno proste sa 30, pa svaki pojedinačno pogrešan znak upada u oči.
  const W = [1, 7, 11, 13, 17, 19, 23, 29, 1], last = a => W.reduce((s, w, i) => s + w * a[i], 0) % N;
  const good = a => a.length === LEN && a.every(x => x >= 0 && x < N) && last(a) === a[LEN - 1];
  const newSigns = () => { const a = rand(LEN - 1, N); return [...a, last(a)]; };
  const newKey = () => rand(KEY_LEN, 10).join('');
  const parseKey = s => { const k = s.replace(/\D/g, ''); return k.length === KEY_LEN ? k : null; };

  async function derive(signs, key) {   // -> {id: mesto u bazi, aes: ključ za tekst}
    const p = await C.subtle.importKey('raw', te.encode(key + ':' + signs.join('-')), 'PBKDF2', false, ['deriveBits']);
    const b = new Uint8Array(await C.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-512', salt: te.encode('sifra30 ciljevi 2'), iterations: ROUNDS }, p, 384));
    return { id: Array.from(b.subarray(0, 16), x => x.toString(16).padStart(2, '0')).join(''), aes: await C.subtle.importKey('raw', b.subarray(16), 'AES-GCM', false, ['encrypt', 'decrypt']) };
  }
  const b64 = u => { let s = ''; for (const x of u) s += String.fromCharCode(x); return btoa(s); }, un64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  async function seal(text, signs, key) {   // -> {id, data}; dužina se zaokružuje da se ne vidi koliki je cilj
    const { id, aes } = await derive(signs, key), t = te.encode(text), p = new Uint8Array(Math.ceil((t.length + 1) / 256) * 256), iv = C.getRandomValues(new Uint8Array(12)); p.set(t); p[t.length] = 128;
    const e = new Uint8Array(await C.subtle.encrypt({ name: 'AES-GCM', iv }, aes, p)), o = new Uint8Array(12 + e.length); o.set(iv); o.set(e, 12); return { id, data: b64(o) };
  }
  async function unseal(data, aes) {
    const u = un64(data), p = new Uint8Array(await C.subtle.decrypt({ name: 'AES-GCM', iv: u.subarray(0, 12) }, aes, u.subarray(12)));
    return td.decode(p.subarray(0, p.lastIndexOf(128)));
  }
  const api = { N, LEN, KEY_LEN, MAX, good, newSigns, newKey, parseKey, derive, seal, unseal };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.Cipher = api;
})(typeof self !== 'undefined' ? self : globalThis);
