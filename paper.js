'use strict';
/* Čitanje znakova sa slike, ispravka i otvaranje ciljeva. */
const R = Recognizer, LEN = Cipher.LEN, SURE = .9;
let net = null, img = null, lines = [], turn = 0;
const getNet = () => net = net || R.loadNet(SIFRA_MODEL), name = c => c < 0 ? 'nepoznat znak' : Glyphs.S[c].name;

/* ---- slika ---- */
function scaled(src, x, y, w, h, max) {
  const k = Math.min(1, max / Math.max(w, h)), c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k));
  const g = c.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; g.drawImage(src, x, y, w, h, 0, 0, c.width, c.height); return c;
}
// Papir je najveća svetla, nezasićena površina.
function findPaper() {
  const c = scaled(img, 0, 0, img.width, img.height, 200), w = c.width, h = c.height, d = c.getContext('2d').getImageData(0, 0, w, h).data;
  const V = []; for (let i = 0; i < d.length; i += 4) V.push(Math.max(d[i], d[i + 1], d[i + 2]));
  const hi = V.slice().sort((a, b) => a - b)[Math.floor(V.length * .9)], ok = V.map((v, i) => v > hi * .62 && v - Math.min(d[4 * i], d[4 * i + 1], d[4 * i + 2]) < v * .28);
  const seen = new Uint8Array(w * h); let best = null;
  for (let i = 0; i < ok.length; i++) {
    if (!ok[i] || seen[i]) continue; const st = [i], xs = [], ys = []; seen[i] = 1;
    while (st.length) { const q = st.pop(), x = q % w, y = (q - x) / w; xs.push(x); ys.push(y); for (const [X, Y] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) { const r = Y * w + X; if (X >= 0 && Y >= 0 && X < w && Y < h && ok[r] && !seen[r]) { seen[r] = 1; st.push(r); } } }
    if (!best || xs.length > best.xs.length) best = { xs, ys };
  }
  if (!best || best.xs.length < w * h * .1) return [.05, .05, .95, .95];
  const q = (a, t) => a.sort((m, n) => m - n)[Math.floor((a.length - 1) * t)];
  return [q(best.xs, .005) / w, q(best.ys, .005) / h, (q(best.xs, .995) + 1) / w, (q(best.ys, .995) + 1) / h];
}
const cut = (r, max) => scaled(img, r[0] * img.width, r[1] * img.height, (r[2] - r[0]) * img.width, (r[3] - r[1]) * img.height, max);
const scan = (c, blue, hi, lo) => R.recognize(R.toGray(c.getContext('2d').getImageData(0, 0, c.width, c.height).data, c.width, c.height, blue), c.width, c.height, getNet(), hi, lo);
// Papir na linije ili kvadratiće: štampa se stapa sa znacima, pa se probaju i stroža čitanja. Pobeđuje ono u kome najviše redova prođe kontrolni znak.
function read(crop) {
  let best = null;
  for (const v of [[], [false, .68, .74], [true], [true, .68, .74]]) {
    const got = []; for (const s of scan(crop, ...v).symbols) (got[s.line] = got[s.line] || []).push(s);
    const l = got.filter(x => x && x.length >= LEN / 2).map(tidy), ok = l.filter(x => Cipher.good(x.map(s => s.c))).length;
    if (!best || ok > best.ok) best = { l, ok }; if (ok && ok === l.length) break;
  }
  return best;
}
// Deo papira na kome su znakovi.
function findFrame() {
  const p = findPaper(), c = cut(p, 1500), r = scan(c), H = r.H, L = [];
  for (const s of r.symbols) if (s.conf > .6) (L[s.line] = L[s.line] || []).push(s.box);
  const keep = [];
  for (const l of L) { if (!l) continue; let run = [l[0]], top = run; for (let i = 1; i < l.length; i++) { if (l[i].x0 - l[i - 1].x1 > 4 * H) run = []; run.push(l[i]); if (run.length > top.length) top = run; } keep.push(...top); }
  if (keep.length < 3) return p;
  const m = 1.5 * H, W = p[2] - p[0], V = p[3] - p[1];
  return [Math.max(0, p[0] + W * (Math.min(...keep.map(b => b.x0)) - m) / c.width), Math.max(0, p[1] + V * (Math.min(...keep.map(b => b.y0)) - m) / c.height),
    Math.min(1, p[0] + W * (Math.max(...keep.map(b => b.x1)) + m) / c.width), Math.min(1, p[1] + V * (Math.max(...keep.map(b => b.y1)) + m) / c.height)];
}
// Red na papiru je uvek jedan cilj od 10 znakova; broj ispred i mrlje se odbacuju.
function tidy(l) { if (l.length > LEN) for (let i = l.length - LEN; i >= 0; i--) { const w = l.slice(i, i + LEN); if (Cipher.good(w.map(s => s.c))) return w; } return l; }
$('cam').onchange = async () => {
  const f = $('cam').files[0], m = $('start-msg'); $('cam').value = ''; if (!f) return; m.textContent = 'Čitam sliku…'; await new Promise(r => setTimeout(r, 30));
  const url = URL.createObjectURL(f), im = new Image();
  try { im.src = url; await im.decode(); img = scaled(im, 0, 0, im.naturalWidth, im.naturalHeight, 3000); } catch { return m.textContent = 'Ova slika ne može da se otvori. Probaj ponovo.'; } finally { URL.revokeObjectURL(url); }
  let crop = cut(findFrame(), 1500), r = read(crop);
  if (!r.ok || r.ok < r.l.length) { const c = cut(findPaper(), 1500), q = read(c); if (q.ok > r.ok) crop = c, r = q; }   // okvir je možda odsekao deo papira
  lines = r.l.map(l => Object.assign(l, { img: crop })); reset(); $('check').hidden = false; render();
  m.textContent = lines.length ? '' : 'Nisam našao znakove. Uslikaj bliže, odozgo i uz dobro svetlo.'; if (lines.length) $('check').scrollIntoView({ block: 'start' }), scrollBy(0, -110);
};

/* ---- ispravka ---- */
function reset() { turn++; Reveal.stop(); $('opened').innerHTML = $('dec-msg').textContent = ''; }
function render() {
  const wrong = lines.filter(l => !Cipher.good(l.map(s => s.c))).length;
  $('check-help').textContent = !lines.length ? '' : wrong ? `Crveni red ima grešku (${wrong} od ${lines.length}). Uporedi ga sa slikom i dodirni pogrešan znak.` : 'Svi redovi su dobro pročitani.';
  $('lines').innerHTML = '';
  lines.forEach((l, i) => {
    const ok = Cipher.good(l.map(s => s.c)), d = document.createElement('div'), bs = l.map(s => s.box).filter(Boolean); d.className = ok ? 'ln' : 'ln lost';
    if (l.img && bs.length) {
      const x0 = Math.min(...bs.map(b => b.x0)) - 12, x1 = Math.max(...bs.map(b => b.x1)) + 12, y0 = Math.min(...bs.map(b => b.y0)) - 8, y1 = Math.max(...bs.map(b => b.y1)) + 8;
      const c = document.createElement('canvas'), w = Math.max(x1 - x0, (y1 - y0) * 5); c.width = w; c.height = y1 - y0; c.getContext('2d').drawImage(l.img, x0, y0, w, y1 - y0, 0, 0, w, y1 - y0); d.append(c);
    }
    const g = document.createElement('div'); g.className = 'g';
    l.forEach((s, j) => { const b = document.createElement('button'); b.innerHTML = signSvg(s.c); b.setAttribute('aria-label', name(s.c)); b.className = !ok && s.conf < SURE ? 'unsure' : ''; b.onclick = () => edit(i, j, false); g.append(b); });
    d.append(g); if (l.length !== LEN) { const p = document.createElement('p'); p.className = 'small'; p.textContent = `Ima ${l.length} znakova, a treba ${LEN}.`; d.append(p); } $('lines').append(d);
  });
}
let ed = null;   // {i, j, fresh}: fresh = upisuje se nov znak na mesto j
function edit(i, j, fresh) {
  ed = { i, j, fresh }; const s = fresh ? null : lines[i][j], cv = $('ed-cv'), b = s && s.box, im = lines[i].img; cv.hidden = !(im && b);
  if (!cv.hidden) { const h = (b.y1 - b.y0) * 1.7, w = h * cv.width / cv.height, g = cv.getContext('2d'), k = cv.height / h; g.fillStyle = '#fff'; g.fillRect(0, 0, cv.width, cv.height); g.drawImage(im, (b.x0 + b.x1 - w) / 2, (b.y0 + b.y1 - h) / 2, w, h, 0, 0, cv.width, cv.height); g.strokeStyle = '#b3341f'; g.lineWidth = 2; g.strokeRect(cv.width / 2 - (b.x1 - b.x0) * k / 2 - 5, cv.height / 2 - (b.y1 - b.y0) * k / 2 - 5, (b.x1 - b.x0) * k + 10, (b.y1 - b.y0) * k + 10); }
  $('ed-del').parentElement.hidden = fresh; $('ed-now').innerHTML = fresh ? `<p>${j + 1}. znak</p>` : signSvg(s.c); [...$('ed-let').children].forEach((x, k) => x.setAttribute('aria-pressed', !!s && k === s.c)); if (!$('ed').open) $('ed').showModal();
}
function pick(c) {   // dodir na znak odmah upisuje; u praznom redu ide redom do desetog
  const { i, j, fresh } = ed, l = lines[i]; l.splice(j, fresh ? 0 : 1, { c, conf: 1, box: fresh ? null : l[j].box }); reset(); render();
  if (fresh && !l.img && l.length < LEN) edit(i, l.length, true); else $('ed').close();
}
Glyphs.S.forEach((z, k) => { const b = document.createElement('button'); b.innerHTML = signSvg(k); b.title = z.name; b.setAttribute('aria-label', z.name); b.onclick = () => pick(k); $('ed-let').append(b); });
$('ed-before').onclick = () => edit(ed.i, ed.j, true); $('ed-after').onclick = () => edit(ed.i, ed.j + 1, true);
$('ed-del').onclick = () => { lines[ed.i].splice(ed.j, 1); reset(); $('ed').close(); };
$('ed-close').onclick = () => $('ed').close(); $('ed').onclick = e => { if (e.target === $('ed')) $('ed').close(); };
$('ed').onclose = () => { lines = lines.filter(l => l.length); render(); };
$('add').onclick = () => { lines.push([]); edit(lines.length - 1, 0, true); };

/* ---- otvaranje ---- */
$('do-dec').onclick = async () => {
  const key = Cipher.parseKey($('dkey').value), m = $('dec-msg'), b = $('do-dec'); reset(); document.activeElement.blur();
  if (!lines.length) return m.textContent = 'Prvo uslikaj ciljeve.';
  if (!key) return m.textContent = `Ključ ima ${Cipher.KEY_LEN} cifara.`;
  const rows = lines.map(l => l.map(s => s.c)); b.disabled = true; b.textContent = 'Otvaram…'; let found;
  try { found = await Promise.all(rows.map(async r => { if (!Cipher.good(r)) return null; const d = await Cipher.derive(r, key), x = await Baza.get(d.id); return x === null ? null : Cipher.unseal(x, d.aes); })); }
  catch { return m.textContent = 'Nema veze sa bazom. Proveri internet i probaj ponovo.'; } finally { b.disabled = false; b.textContent = 'Prikaži ciljeve'; }
  if (!found.some(t => t !== null)) return m.textContent = rows.some(Cipher.good) ? 'Ključ nije tačan za ove znakove.' : 'Prvo ispravi crvene redove.';
  const me = ++turn, quick = matchMedia('(prefers-reduced-motion: reduce)').matches;
  for (const [i, t] of found.entries()) {
    const d = document.createElement('div'); d.className = t === null ? 'hole' : 'stage'; $('opened').append(d);
    if (t === null) { d.textContent = `${i + 1}. red nije otvoren. ${Cipher.good(rows[i]) ? 'Proveri znakove, ili je za drugi ključ.' : 'Ispravi znakove u njemu.'}`; continue; }
    const c = document.createElement('canvas'); c.setAttribute('role', 'img'); d.append(c); d.scrollIntoView({ block: 'center', behavior: quick ? 'auto' : 'smooth' });
    await Reveal.play(c, rows[i], t, quick, Math.round(d.clientWidth * .45)); if (me !== turn) return;
  }
};
