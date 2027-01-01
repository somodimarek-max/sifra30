'use strict';
const $ = id => document.getElementById(id), C = Cipher, R = Recognizer;
const SURE = .9;
const L = C.lat;
let kind = 'lat';                                   // 'lat' = slova, 'sym' = stari simboli
const nets = {}, getNet = () => nets[kind] = nets[kind] || R.loadNet(kind === 'lat' ? SIFRA_MODEL_LAT : SIFRA_MODEL);
const scheme = () => kind === 'lat' ? L : C;

/* ---- bez zumiranja (iOS ne poštuje uvek viewport) ---- */
for (const e of ['gesturestart', 'gesturechange', 'dblclick']) document.addEventListener(e, v => v.preventDefault(), { passive: false });
document.addEventListener('touchmove', e => { if (e.touches.length > 1) e.preventDefault(); }, { passive: false });
document.addEventListener('wheel', e => { if (e.ctrlKey) e.preventDefault(); }, { passive: false });

/* ---- crtanje simbola ---- */
const BASE_SVG = ['<circle cx="11" cy="14" r="8"/>', '<path d="M11 5.5 19.5 22h-17z"/>', '<path d="M3 6h16v16H3z"/>', '<path d="M11 4l8.5 10L11 24 2.500 14z"/>', '<path d="M4 23V13a7 7 0 0 1 14 0v10"/>'];
const MARK_SVG = ['<circle class="d" cx="30" cy="14" r="3"/>', '<path d="M30 4v20"/>', '<circle class="d" cx="30" cy="9" r="2.300"/><circle class="d" cx="30" cy="19" r="2.300"/>', '<path d="M34.500 4 25.500 24"/>', '<path d="M30 9v10M25 14h10"/>', '<path d="M26 10l8 8M34 10l-8 8"/>'];
const svg = (b, m, box = '0 0 38 28') => `<svg viewBox="${box}" aria-hidden="true">${b < 0 ? '' : BASE_SVG[b]}${m < 0 ? '' : MARK_SVG[m]}</svg>`;
const letterSvg = l => `<svg viewBox="-3 -9 22 31" aria-hidden="true">${Glyphs.G[l].map(s => `<path d="M${s.map(p => p.map(n => +n.toFixed(2)).join(' ')).join('L')}"/>`).join('')}</svg>`;
const draw = s => kind === 'lat' ? (s.c < 0 ? '<svg viewBox="-3 -9 22 31"></svg>' : letterSvg(L.LETTERS[s.c])) : svg(s.base, s.mark);
const code = s => kind === 'lat' ? s.c : bad(s) ? -1 : s.base * 6 + s.mark;
const BN = ['krug', 'trougao', 'kvadrat', 'romb', 'luk'], MN = ['tačka', 'uspravna crta', 'dve tačke', 'kosa crta', 'plus', 'iks'];
const say = s => kind === 'lat' ? (s.c < 0 ? 'nepoznato slovo' : L.LETTERS[s.c]) : (s.base < 0 ? 'nepoznat oblik' : BN[s.base]) + ', ' + (s.mark < 0 ? 'nepoznata oznaka' : MN[s.mark]);
async function copy(text, btn) {
  const old = btn.dataset.t || (btn.dataset.t = btn.textContent);
  try { await navigator.clipboard.writeText(text); btn.textContent = 'Kopirano'; } catch { btn.textContent = 'Kopiranje nije uspelo'; }
  setTimeout(() => btn.textContent = old, 1600);
}

/* ---- kartice ---- */
function tab(t) { for (const k of ['enc', 'dec']) { $(k).hidden = k !== t; $('tab-' + k).setAttribute('aria-selected', k === t); } hideKey(); scrollTo(0, 0); }
$('tab-enc').onclick = () => tab('enc'); $('tab-dec').onclick = () => tab('dec');

/* ---- šifrovanje; ključ postoji samo u memoriji ---- */
let key = null, shown = false;
function paintKey() { $('key').textContent = key ? key.map(n => shown ? n : '••').join(' – ') : ''; $('key-show').textContent = shown ? 'Sakrij' : 'Prikaži'; }
function hideKey() { shown = false; paintKey(); }
document.addEventListener('visibilitychange', () => { if (document.hidden) hideKey(); });
$('key-show').onclick = () => { shown = !shown; paintKey(); };
$('key-copy').onclick = e => copy(key.join('-'), e.currentTarget);
$('do-enc').onclick = () => {
  const { letters, dropped } = L.toLetters($('plain').value);
  $('enc-msg').textContent = !letters.length ? 'Upiši tekst na latinici.' : dropped.length ? `Ova slova šifra ne poznaje i izostavljena su: ${dropped.join(' ')}` : '';
  if (!letters.length) return;
  key = L.newKey(); hideKey();
  const codes = sheetCodes = L.encrypt(letters, key); let h = ''; $('print-msg').textContent = '';
  for (let i = 0; i < codes.length; i += 10) h += '<div class="g">' + codes.slice(i, i + 10).map(c => letterSvg(L.LETTERS[c])).join('') + '</div>';
  $('sheet').innerHTML = h; $('enc-count').textContent = `(ukupno ${codes.length})`; $('enc-out').hidden = false;
  document.activeElement.blur();
  $('enc-msg').scrollIntoView({ block: 'start' }); scrollBy(0, -120);
};

let sheetCodes = [], printed = false;
window.addEventListener('beforeprint', () => printed = true);
const isIOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
async function savePdf(share) {
  const blob = new Blob([SymbolPdf.make(sheetCodes.map(c => L.LETTERS[c]))], { type: 'application/pdf' }), file = new File([blob], 'sifra.pdf', { type: 'application/pdf' });
  if (share && navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file] }); return; } catch (e) { if (e.name === 'AbortError') return; }
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'sifra.pdf';
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  $('print-msg').textContent = 'PDF je sačuvan u preuzimanjima kao sifra.pdf. Otvori ga i odštampaj.';
}
$('code-copy').onclick = e => copy(L.lettersToText(sheetCodes).replace(/.{5}(?=.)/g, '$& '), e.currentTarget);
$('pdf').onclick = () => { $('print-msg').textContent = ''; savePdf(matchMedia('(pointer: coarse)').matches); };
// Na iPhone-u aplikacija sa početnog ekrana često ne otvara štampu: tu se nudi meni za deljenje sa opcijom „Štampaj“.
$('print').onclick = () => {
  hideKey(); $('print-msg').textContent = '';
  if (isIOS) return savePdf(true);
  printed = false;
  try { window.print(); } catch { /* ispod nudimo PDF */ }
  setTimeout(() => { if (!printed) savePdf(false); }, 1500);
};

/* ---- slika i okvir ---- */
let clipped = false, img = null, rect = null, crop = null, lines = [];
const show = s => { for (const k of ['start', 'typed', 'crop', 'check']) $(k).hidden = k !== s; scrollTo(0, 0); };
function scaled(src, x, y, w, h, max) {
  const k = Math.min(1, max / Math.max(w, h)), c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k));
  const g = c.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; g.drawImage(src, x, y, w, h, 0, 0, c.width, c.height); return c;
}
// Početni okvir: najveća svetla, nezasićena površina (papir).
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
const scan = c => R.recognize(R.toGray(c.getContext('2d').getImageData(0, 0, c.width, c.height).data, c.width, c.height), c.width, c.height, getNet(), kind === 'lat');
// Početni okvir oko simbola nađenih na papiru; korisnik ga uvek može pomeriti.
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
function drawCrop() {
  const c = $('crop-cv'), g = c.getContext('2d'), W = c.width, H = c.height, [a, b, d, e] = [rect[0] * W, rect[1] * H, rect[2] * W, rect[3] * H];
  g.drawImage(img, 0, 0, W, H); g.fillStyle = '#000a'; g.fillRect(0, 0, W, b); g.fillRect(0, e, W, H - e); g.fillRect(0, b, a, e - b); g.fillRect(d, b, W - d, e - b);
  const u = W / 360; g.strokeStyle = '#fff'; g.lineWidth = 2 * u; g.strokeRect(a, b, d - a, e - b);
  for (const [x, y] of [[a, b], [d, b], [a, e], [d, e]]) { g.beginPath(); g.arc(x, y, 11 * u, 0, 7); g.fillStyle = '#b3341f'; g.fill(); g.stroke(); }
}
async function openFile(inp) {
  const f = inp.files[0]; inp.value = ''; if (!f) return;
  $('start-msg').textContent = 'Otvaram sliku…';
  const url = URL.createObjectURL(f), im = new Image();
  try { im.src = url; await im.decode(); img = scaled(im, 0, 0, im.naturalWidth, im.naturalHeight, 3000); }
  catch { $('start-msg').textContent = 'Ova slika ne može da se otvori. Probaj drugu (JPG ili PNG).'; return; }
  finally { URL.revokeObjectURL(url); }
  $('start-msg').textContent = $('crop-msg').textContent = ''; rect = findFrame();
  const c = $('crop-cv'); c.width = Math.min(1100, img.width); c.height = Math.round(c.width * img.height / img.width); drawCrop(); show('crop');
}
$('cam').onchange = $('gal').onchange = e => openFile(e.target);
let drag = null;
const pos = e => { const r = $('crop-cv').getBoundingClientRect(); return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height, r]; };
$('crop-cv').onpointerdown = e => {
  const [x, y, r] = pos(e); let b = null, bd = 48;
  for (const i of [0, 2]) for (const j of [1, 3]) { const d = Math.hypot((rect[i] - x) * r.width, (rect[j] - y) * r.height); if (d < bd) { bd = d; b = [i, j]; } }
  if (!b && x > rect[0] && x < rect[2] && y > rect[1] && y < rect[3]) b = 'move';
  if (b) { drag = { b, x, y, r0: rect.slice() }; e.target.setPointerCapture(e.pointerId); }
};
$('crop-cv').onpointermove = e => {
  if (!drag) return; const [x, y] = pos(e), cl = (v, a, b) => Math.max(a, Math.min(b, v)), q = drag.r0;
  if (drag.b === 'move') { const dx = cl(x - drag.x, -q[0], 1 - q[2]), dy = cl(y - drag.y, -q[1], 1 - q[3]); rect = [q[0] + dx, q[1] + dy, q[2] + dx, q[3] + dy]; }
  else { const [i, j] = drag.b; rect[i] = i ? cl(q[i] + x - drag.x, rect[0] + .05, 1) : cl(q[i] + x - drag.x, 0, rect[2] - .05); rect[j] = j > 1 ? cl(q[j] + y - drag.y, rect[1] + .03, 1) : cl(q[j] + y - drag.y, 0, rect[3] - .03); }
  drawCrop();
};
$('crop-cv').onpointerup = $('crop-cv').onpointercancel = () => drag = null;
$('read').onclick = () => {
  $('crop-msg').textContent = 'Čitam…';
  setTimeout(() => {
    crop = cut(rect, 1500);
    const r = scan(crop); clipped = r.cut;
    if (!r.symbols.length) { $('crop-msg').textContent = 'Nisam našao tekst. Suzi okvir oko teksta ili uslikaj bliže i uz bolje svetlo.'; return; }
    lines = []; for (const s of r.symbols) (lines[s.line] = lines[s.line] || []).push(s);
    $('crop-msg').textContent = ''; openCheck();
  }, 30);
};
$('crop-back').onclick = () => { img = null; show('start'); };
for (const r of document.getElementsByName('kind')) r.onchange = () => { kind = r.value; $('manual').textContent = kind === 'lat' ? 'Upiši ili nalepi tekst' : 'Unesi simbole ručno'; };
$('manual').onclick = () => {
  crop = null; $('typed-msg').textContent = '';
  if (kind === 'lat') return show('typed');
  lines = [[]]; openCheck(); edit(null, 0, 0);
};
$('typed-back').onclick = () => show('start');
$('typed-ok').onclick = () => {
  const t = $('code').value.normalize('NFKC').toUpperCase().replace(/[\s.,;:\-–—]+/g, ''), wrong = [...new Set([...t].filter(c => !L.LETTERS.includes(c)))];
  if (!t || wrong.length) return $('typed-msg').textContent = t ? `Ovih znakova nema u šifri: ${wrong.join(' ')}. Ispravi ih, jer bi preskakanje pokvarilo prevod.` : 'Upiši šifrovani tekst.';
  lines = []; [...t].forEach((c, i) => { if (i % 10 === 0) lines.push([]); lines[lines.length - 1].push({ c: L.LETTERS.indexOf(c), conf: 1 }); }); openCheck();
};

/* ---- provera i ispravljanje ---- */
function openCheck() { resetResult(); $('dec-msg').textContent = ''; render(); show('check'); }
function resetResult() { $('dec-out').hidden = true; $('result').value = ''; }
const bad = s => kind === 'lat' ? s.c < 0 : s.base < 0 || s.mark < 0;
function render() {
  const all = lines.flat(), un = all.filter(s => bad(s) || s.conf < SURE).length;
  $('dec-count').textContent = `(ukupno ${all.length})`;
  $('check-help').textContent = (crop && clipped ? 'Pažnja: nešto dodiruje ivicu okvira, možda je znak odsečen. ' : '') + (crop ? 'Uporedi svaki red sa slikom. ' : '') + (un ? `Obojeni znaci su nesigurni: ${un}. ` : '') + 'Dodirni znak da ga ispraviš, obrišeš ili dodaš novi pored njega.';
  $('lines').innerHTML = '';
  lines.forEach((l, i) => {
    if (!l.length) return;
    const d = document.createElement('div'); d.className = 'ln';
    const bs = l.map(s => s.box).filter(Boolean);
    if (crop && bs.length) {
      const x0 = Math.min(...bs.map(b => b.x0)) - 12, x1 = Math.max(...bs.map(b => b.x1)) + 12, y0 = Math.min(...bs.map(b => b.y0)) - 8, y1 = Math.max(...bs.map(b => b.y1)) + 8;
      const c = document.createElement('canvas'), w = Math.max(x1 - x0, (y1 - y0) * 5); c.width = w; c.height = y1 - y0; c.getContext('2d').drawImage(crop, x0, y0, w, y1 - y0, 0, 0, w, y1 - y0); d.append(c);
    }
    const g = document.createElement('div'); g.className = 'g';
    l.forEach((s, j) => { const b = document.createElement('button'); b.innerHTML = draw(s); b.setAttribute('aria-label', say(s) + (s.conf < SURE ? ', nesigurno' : '')); b.className = bad(s) ? 'miss' : s.conf < SURE ? 'unsure' : ''; b.onclick = () => edit(s, i, j); g.append(b); });
    d.append(g); $('lines').append(d);
  });
}
let ed = null;   // {s, i, j, isNew}
function edit(s, i, j) {
  ed = { s: s ? { ...s } : { base: -1, mark: -1, c: -1, conf: 1 }, i, j, isNew: !s };
  const cv = $('ed-cv'), b = s && s.box; cv.hidden = !(crop && b);
  if (!cv.hidden) { const h = (b.y1 - b.y0) * 1.7, w = h * cv.width / cv.height, g = cv.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, cv.width, cv.height); g.drawImage(crop, (b.x0 + b.x1 - w) / 2, (b.y0 + b.y1 - h) / 2, w, h, 0, 0, cv.width, cv.height); g.strokeStyle = '#b3341f'; g.lineWidth = 2; const k = cv.height / h; g.strokeRect(cv.width / 2 - (b.x1 - b.x0) * k / 2 - 5, cv.height / 2 - (b.y1 - b.y0) * k / 2 - 5, (b.x1 - b.x0) * k + 10, (b.y1 - b.y0) * k + 10); }
  $('ed-del').hidden = $('ed-before').hidden = $('ed-after').hidden = ed.isNew;
  $('ed-ok').textContent = ed.isNew ? 'Dodaj' : 'Gotovo'; paintEd(); if (!$('ed').open) $('ed').showModal();
}
function paintEd() {
  $('ed-now').innerHTML = draw(ed.s); $('ed-now').className = kind; $('ed-let').hidden = kind !== 'lat'; $('ed-base').hidden = $('ed-mark').hidden = kind === 'lat';
  [...$('ed-let').children].forEach((b, k) => b.setAttribute('aria-pressed', k === ed.s.c)); $('ed-ok').disabled = bad(ed.s); $('ed-ok').style.opacity = bad(ed.s) ? .4 : 1;
  [...$('ed-base').children].forEach((b, k) => b.setAttribute('aria-pressed', k === ed.s.base)); [...$('ed-mark').children].forEach((b, k) => b.setAttribute('aria-pressed', k === ed.s.mark));
}
BN.forEach((n, k) => { const b = document.createElement('button'); b.innerHTML = svg(k, -1, '0 2 22 24'); b.setAttribute('aria-label', n); b.onclick = () => { ed.s.base = k; paintEd(); }; $('ed-base').append(b); });
MN.forEach((n, k) => { const b = document.createElement('button'); b.innerHTML = svg(-1, k, '19 2 22 24'); b.setAttribute('aria-label', n); b.onclick = () => { ed.s.mark = k; paintEd(); }; $('ed-mark').append(b); });
L.LETTERS.forEach((l, k) => { const b = document.createElement('button'); b.textContent = l; b.onclick = () => { ed.s.c = k; paintEd(); }; $('ed-let').append(b); });
function put() { ed.s.conf = 1; lines[ed.i].splice(ed.j, ed.isNew ? 0 : 1, ed.s); resetResult(); render(); }
$('ed-ok').onclick = () => { const more = ed.isNew && ed.atEnd !== false && !crop; put(); if (more) next(); else $('ed').close(); };
function next() { let i = lines.length - 1; if (lines[i].length >= 10 && !crop) { lines.push([]); i++; } edit(null, i, lines[i].length); }
$('ed-del').onclick = () => { lines[ed.i].splice(ed.j, 1); resetResult(); render(); $('ed').close(); };
$('ed-before').onclick = () => { edit(null, ed.i, ed.j); ed.atEnd = false; };
$('ed-after').onclick = () => { edit(null, ed.i, ed.j + 1); ed.atEnd = false; };
$('ed').onclick = e => { if (e.target === $('ed')) $('ed').close(); };
$('add').onclick = next;

/* ---- dešifrovanje ---- */
$('dash').onpointerdown = e => e.preventDefault();
$('dash').onclick = () => { const k = $('dkey'); if (/\d\s*$/.test(k.value)) k.value = k.value.trim() + ' – '; k.focus(); k.setSelectionRange(k.value.length, k.value.length); };
$('dkey').oninput = () => { const k = scheme().parseKey($('dkey').value); $('dkey-info').textContent = k ? `Uneto brojeva: ${k.length}` : `Brojevi su od 0 do ${scheme().LETTERS.length - 1}.` + ' Posle svakog broja pritisni crticu.'; };
$('do-dec').onclick = () => {
  const k = scheme().parseKey($('dkey').value), all = lines.flat(), m = $('dec-msg'); m.textContent = '';
  if (!all.length) return m.textContent = 'Prvo dodaj tekst.';
  if (!k) return m.textContent = `Upiši ključ: brojevi od 0 do ${scheme().LETTERS.length - 1}, razdvojeni crticom.`;
  $('result').value = scheme().lettersToText(scheme().decrypt(all.map(code), k));
  $('dec-out').hidden = false; $('dec-out').scrollIntoView({ block: 'center' });
};
$('res-copy').onclick = e => copy($('result').value, e.currentTarget);
$('restart').onclick = () => { img = crop = null; lines = []; $('dkey').value = $('code').value = ''; resetResult(); show('start'); };

if ('serviceWorker' in navigator && window.isSecureContext) navigator.serviceWorker.register('sw.js').catch(() => {});
