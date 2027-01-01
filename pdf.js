/* A4 PDF lista za kapsulu: tajni znakovi, brojevi redova i adresa. Bez ključa i bez ciljeva. */
(function (root) {
  'use strict';
  const GL = root.Glyphs.G, ZN = root.Glyphs.S, MM = 72 / 25.4, W = 595.28, H = 841.89, f = n => n.toFixed(2);
  const CELL = 14 * MM, MID = 6 * MM, ROW = 12.5 * MM, GAP = 6 * MM, X0 = 38 * MM, TOP = 42 * MM, END = H - 24 * MM;
  const glyph = (g, x, y, h) => { const K = h / 20; return `q ${f(K)} 0 0 ${f(-K)} ${f(x)} ${f(H - y)} cm ` + g.map(s => s.map(([X, Y], j) => `${f(X)} ${f(Y)} ${j ? 'l' : 'm'}`).join(' ') + ' S').join(' ') + ' Q'; };
  const word = (t, x, y, h) => [...t].map((l, i) => GL[l] ? glyph(GL[l], x + i * h * 1.15, y, h) : /\d/.test(l) ? text(l, x + i * h * 1.15, y + h, h * 1.35) : '').join('\n');
  const text = (t, x, y, s) => `BT /F ${f(s)} Tf ${f(x)} ${f(H - y)} Td (${t}) Tj ET`;
  // rows: [{n, codes}], title: ćirilica velikim slovima i cifre
  function make(rows, title, address) {
    const pages = []; let p, y = 1e9;
    for (const r of rows) {
      const k = Math.ceil(r.codes.length / 10);
      if (y + k * ROW > END) { pages.push(p = ['2 w 1 J 1 j', word(title, 20 * MM, 18 * MM, 4.5 * MM), text(address, 20 * MM, H - 12 * MM, 10)]); y = TOP; }
      p.push(text(r.n + '.', 20 * MM, y + 5.5 * MM, 11));
      r.codes.forEach((z, i) => { const c = i % 10; p.push(glyph(ZN[z].g, X0 + c * CELL + (c > 4 ? MID : 0), y + Math.floor(i / 10) * ROW, 7 * MM)); }); y += k * ROW + GAP;
    }
    const n = pages.length, obj = ['<</Type/Catalog/Pages 2 0 R>>', `<</Type/Pages/Count ${n}/Kids[${pages.map((_, i) => `${4 + 2 * i} 0 R`).join(' ')}]>>`, '<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>'];
    pages.forEach((q, i) => { const s = q.join('\n') + (n > 1 ? '\n' + text(`${i + 1} / ${n}`, W - 30 * MM, H - 12 * MM, 10) : ''); obj.push(`<</Type/Page/Parent 2 0 R/MediaBox[0 0 ${W} ${H}]/Resources<</Font<</F 3 0 R>>>>/Contents ${5 + 2 * i} 0 R>>`, `<</Length ${s.length}>>\nstream\n${s}\nendstream`); });
    let out = '%PDF-1.4\n'; const at = []; obj.forEach((o, i) => { at.push(out.length); out += `${i + 1} 0 obj\n${o}\nendobj\n`; }); const x = out.length;
    return out + `xref\n0 ${obj.length + 1}\n0000000000 65535 f \n` + at.map(a => String(a).padStart(10, '0') + ' 00000 n \n').join('') + `trailer\n<</Size ${obj.length + 1}/Root 1 0 R>>\nstartxref\n${x}\n%%EOF`;
  }
  root.ListPdf = { make };
})(typeof self !== 'undefined' ? self : globalThis);
