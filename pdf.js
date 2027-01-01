/* Pravi A4 PDF samo sa simbolima (bez ključa i teksta), direktno na uređaju. */
(function (root) {
  'use strict';
  const MM = 72 / 25.4, W = 595.28, H = 841.89, GAP = 4 * MM, TOP = 15 * MM, WIDTH = 160 * MM;
  const CW = (WIDTH - 9 * GAP) / 10, K = CW / 38, ROW = 28 * K + 5 * MM, PER = Math.floor((H - 2 * TOP) / ROW), Q = .5523;
  const line = (...p) => p.map(([x, y], i) => `${x} ${y} ${i ? 'l' : 'm'}`).join(' ');
  const circle = (x, y, r) => `${x + r} ${y} m ${x + r} ${y + r * Q} ${x + r * Q} ${y + r} ${x} ${y + r} c ${x - r * Q} ${y + r} ${x - r} ${y + r * Q} ${x - r} ${y} c ${x - r} ${y - r * Q} ${x - r * Q} ${y - r} ${x} ${y - r} c ${x + r * Q} ${y - r} ${x + r} ${y - r * Q} ${x + r} ${y} c h`;
  // Iste mere kao simboli na ekranu (polje 38 x 28).
  const BASE = [circle(11, 14, 8) + ' S', line([11, 5.5], [19.5, 22], [2.5, 22]) + ' s', line([3, 6], [19, 6], [19, 22], [3, 22]) + ' s', line([11, 4], [19.5, 14], [11, 24], [2.5, 14]) + ' s',
    `4 23 m 4 13 l 4 ${13 - 7 * Q} ${11 - 7 * Q} 6 11 6 c ${11 + 7 * Q} 6 18 ${13 - 7 * Q} 18 13 c 18 23 l S`];
  const MARK = [circle(30, 14, 3) + ' f', line([30, 4], [30, 24]) + ' S', circle(30, 9, 2.3) + ' f ' + circle(30, 19, 2.3) + ' f', line([34.5, 4], [25.5, 24]) + ' S',
    line([30, 9], [30, 19]) + ' ' + line([25, 14], [35, 14]) + ' S', line([26, 10], [34, 18]) + ' ' + line([34, 10], [26, 18]) + ' S'];

  function make(codes) {
    const pages = [], X0 = (W - WIDTH) / 2, f = n => n.toFixed(3);
    for (let p = 0; p < codes.length; p += PER * 10) {
      pages.push('2.2 w 1 J 1 j\n' + codes.slice(p, p + PER * 10).map((c, i) =>
        `q ${f(K)} 0 0 ${f(-K)} ${f(X0 + (i % 10) * (CW + GAP))} ${f(H - TOP - Math.floor(i / 10) * ROW)} cm ${BASE[Math.floor(c / 6)]} ${MARK[c % 6]} Q`).join('\n'));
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
