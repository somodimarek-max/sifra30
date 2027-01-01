/* A4 PDF samo sa QR kodom (bez ključa i teksta), direktno na uređaju. */
(function (root) {
  'use strict';
  const MM = 72 / 25.4, W = 595.28, H = 841.89;
  function make(q) {
    const S = (q.n > 77 ? 160 : 120) * MM, k = S / q.n, X = (W - S) / 2, Y = H - 35 * MM, f = n => n.toFixed(3), r = [];
    for (let y = 0; y < q.n; y++) for (let x = 0; x < q.n; x++) { if (!q.m[y * q.n + x]) continue; let e = x; while (e < q.n && q.m[y * q.n + e]) e++; r.push(`${f(X + x * k)} ${f(Y - (y + 1) * k)} ${f((e - x) * k)} ${f(k + .02)} re`); x = e; }
    const s = r.join('\n') + '\nf', obj = ['<</Type/Catalog/Pages 2 0 R>>', '<</Type/Pages/Count 1/Kids[3 0 R]>>', `<</Type/Page/Parent 2 0 R/MediaBox[0 0 ${W} ${H}]/Resources<<>>/Contents 4 0 R>>`, `<</Length ${s.length}>>\nstream\n${s}\nendstream`];
    let out = '%PDF-1.4\n'; const at = []; obj.forEach((o, i) => { at.push(out.length); out += `${i + 1} 0 obj\n${o}\nendobj\n`; }); const x = out.length;
    return out + `xref\n0 5\n0000000000 65535 f \n` + at.map(a => String(a).padStart(10, '0') + ' 00000 n \n').join('') + `trailer\n<</Size 5/Root 1 0 R>>\nstartxref\n${x}\n%%EOF`;
  }
  root.QrPdf = { make };
})(typeof self !== 'undefined' ? self : globalThis);
