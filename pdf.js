/* Pravi A4 PDF samo sa šifrovanim slovima (bez ključa i teksta), direktno na uređaju. */
(function (root) {
  'use strict';
  const GL = (root.Glyphs || require('./glyphs.js')).G;
  const MM = 72 / 25.4, W = 595.28, H = 841.89, TOP = 17 * MM, CELL = 15 * MM, MID = 8 * MM, ROW = 17 * MM, K = 8 * MM / 20, PER = Math.floor((H - 2 * TOP) / ROW);
  const X0 = (W - 10 * CELL - MID) / 2, f = n => n.toFixed(2);

  // letters: niz slova, 5 + 5 u redu
  function make(letters) {
    const pages = [];
    for (let p = 0; p < letters.length; p += PER * 10) {
      pages.push('2 w 1 J 1 j\n' + letters.slice(p, p + PER * 10).map((l, i) => {
        const c = i % 10, x = X0 + c * CELL + (c > 4 ? MID : 0) + (CELL - 16 * K) / 2, y = H - TOP - Math.floor(i / 10) * ROW - 8 * K;
        return `q ${f(K)} 0 0 ${f(-K)} ${f(x)} ${f(y)} cm ` + GL[l].map(s => s.map(([X, Y], j) => `${f(X)} ${f(Y)} ${j ? 'l' : 'm'}`).join(' ') + ' S').join(' ') + ' Q';
      }).join('\n'));
    }
    const obj = ['<</Type/Catalog/Pages 2 0 R>>', `<</Type/Pages/Count ${pages.length}/Kids[${pages.map((_, i) => `${3 + 2 * i} 0 R`).join(' ')}]>>`];
    pages.forEach((s, i) => obj.push(`<</Type/Page/Parent 2 0 R/MediaBox[0 0 ${W} ${H}]/Resources<<>>/Contents ${4 + 2 * i} 0 R>>`, `<</Length ${s.length}>>\nstream\n${s}\nendstream`));
    let out = '%PDF-1.4\n'; const at = [];
    obj.forEach((o, i) => { at.push(out.length); out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
    const x = out.length;
    out += `xref\n0 ${obj.length + 1}\n0000000000 65535 f \n` + at.map(a => String(a).padStart(10, '0') + ' 00000 n \n').join('') + `trailer\n<</Size ${obj.length + 1}/Root 1 0 R>>\nstartxref\n${x}\n%%EOF`;
    return out;
  }
  const api = { make };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.SymbolPdf = api;
})(typeof self !== 'undefined' ? self : globalThis);
