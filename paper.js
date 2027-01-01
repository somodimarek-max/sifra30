'use strict';
/* Čitanje lista iz kapsule. */
const L = Cipher, R = Recognizer;
const SURE = .9;
let net = null;
const getNet = () => net = net || R.loadNet(SIFRA_MODEL_CYR);

const draw = s => s.c < 0 ? '<svg viewBox="-4 -9 24 34"></svg>' : letterSvg(L.LETTERS[s.c]);
const code = s => s.c, bad = s => s.c < 0, say = s => s.c < 0 ? 'nepoznato slovo' : L.LETTERS[s.c];

/* ---- slika i okvir ---- */
let more = false, lost = [], turn = 0, clipped = false, img = null, rect = null, crop = null, lines = [];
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
const scan = c => R.recognize(R.toGray(c.getContext('2d').getImageData(0, 0, c.width, c.height).data, c.width, c.height), c.width, c.height, getNet());
// Početni okvir oko slova nađenih na papiru; korisnik ga uvek može pomeriti.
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
    const got = []; for (const s of r.symbols) (got[s.line] = got[s.line] || []).push(s);
    for (const l of got) l.img = crop; lines = more ? [...lines, ...got] : got; more = false;
    $('crop-msg').textContent = ''; openCheck();
  }, 30);
};
$('crop-back').onclick = () => { img = null; show('start'); };
$('manual').onclick = () => {
  $('typed-msg').textContent = '';
  show('typed');
};
$('typed-back').onclick = () => show('start');
$('typed-ok').onclick = () => {
  const t = $('code').value.normalize('NFKC').toUpperCase().replace(/[ \t.,;:\-–—\d]+/g, '').split('\n').filter(Boolean), wrong = [...new Set([...t.join('')].filter(c => !L.LETTERS.includes(c)))];
  if (!t.length || wrong.length) return $('typed-msg').textContent = /[A-ZČĆŠŽĐ]/.test(t.join('')) ? 'Ovde ima latiničnih slova. Uključi ćiriličnu tastaturu.' : t.length ? `Ovih znakova nema u šifri: ${wrong.join(' ')}. Ispravi ih.` : 'Upiši slova sa lista.';
  const got = t.map(r => [...r].map(c => ({ c: L.LETTERS.indexOf(c), conf: 1 }))); lines = more ? [...lines, ...got] : got; more = false; openCheck();
};

/* ---- provera i ispravljanje ---- */
function openCheck() { resetResult(); $('dec-msg').textContent = ''; render(); show('check'); }
function resetResult() { turn++; Reveal.stop(); $('dec-out').hidden = true; $('opened').innerHTML = ''; $('probe-out').innerHTML = ''; lost = []; }
function render() {
  const all = lines.flat(), un = all.filter(s => bad(s) || s.conf < SURE).length;
  $('dec-count').textContent = `(ukupno ${all.length})`;
  $('check-help').textContent = (clipped ? 'Pažnja: nešto dodiruje ivicu okvira, možda je znak odsečen. ' : '') + (lines.some(l => l.img) ? 'Uporedi svaki red sa slikom. ' : '') + (un ? `Obojeni znaci su nesigurni: ${un}. Naslov, brojeve redova i adresu ne ispravljaj, aplikacija ih sama preskače. ` : '') + 'Dodirni znak da ga ispraviš, obrišeš ili dodaš novi pored njega.';
  $('lines').innerHTML = '';
  lines.forEach((l, i) => {
    if (!l.length) return;
    const d = document.createElement('div'); d.className = lost.includes(i) ? 'ln lost' : 'ln';
    const bs = l.map(s => s.box).filter(Boolean);
    if (l.img && bs.length) {
      const x0 = Math.min(...bs.map(b => b.x0)) - 12, x1 = Math.max(...bs.map(b => b.x1)) + 12, y0 = Math.min(...bs.map(b => b.y0)) - 8, y1 = Math.max(...bs.map(b => b.y1)) + 8;
      const c = document.createElement('canvas'), w = Math.max(x1 - x0, (y1 - y0) * 5); c.width = w; c.height = y1 - y0; c.getContext('2d').drawImage(l.img, x0, y0, w, y1 - y0, 0, 0, w, y1 - y0); d.append(c);
    }
    const g = document.createElement('div'); g.className = 'g';
    l.forEach((s, j) => { const b = document.createElement('button'); b.innerHTML = draw(s); b.setAttribute('aria-label', say(s) + (s.conf < SURE ? ', nesigurno' : '')); b.className = bad(s) ? 'miss' : s.conf < SURE ? 'unsure' : ''; b.onclick = () => edit(s, i, j); g.append(b); });
    d.append(g); $('lines').append(d);
  });
}
let ed = null;   // {s, i, j, isNew}
function edit(s, i, j) {
  ed = { s: s ? { ...s } : { c: -1, conf: 1 }, i, j, isNew: !s };
  const cv = $('ed-cv'), b = s && s.box; im = lines[i].img; cv.hidden = !(im && b);
  if (!cv.hidden) { const h = (b.y1 - b.y0) * 1.7, w = h * cv.width / cv.height, g = cv.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, cv.width, cv.height); g.drawImage(im, (b.x0 + b.x1 - w) / 2, (b.y0 + b.y1 - h) / 2, w, h, 0, 0, cv.width, cv.height); g.strokeStyle = '#b3341f'; g.lineWidth = 2; const k = cv.height / h; g.strokeRect(cv.width / 2 - (b.x1 - b.x0) * k / 2 - 5, cv.height / 2 - (b.y1 - b.y0) * k / 2 - 5, (b.x1 - b.x0) * k + 10, (b.y1 - b.y0) * k + 10); }
  $('ed-del').hidden = $('ed-before').hidden = $('ed-after').hidden = ed.isNew;
  $('ed-ok').textContent = ed.isNew ? 'Dodaj' : 'Gotovo'; paintEd(); if (!$('ed').open) $('ed').showModal();
}
function paintEd() {
  $('ed-now').innerHTML = draw(ed.s);
  [...$('ed-let').children].forEach((b, k) => b.setAttribute('aria-pressed', k === ed.s.c)); $('ed-ok').disabled = bad(ed.s); $('ed-ok').style.opacity = bad(ed.s) ? .4 : 1;
}
L.LETTERS.forEach((l, k) => { const b = document.createElement('button'); b.textContent = l; b.onclick = () => { ed.s.c = k; paintEd(); }; $('ed-let').append(b); });
function put() { ed.s.conf = 1; lines[ed.i].splice(ed.j, ed.isNew ? 0 : 1, ed.s); resetResult(); render(); }
$('ed-ok').onclick = () => { const more = ed.isNew && ed.atEnd !== false && !lines.some(l => l.img); put(); if (more) next(); else $('ed').close(); };
function next() { let i = lines.length - 1; if (i < 0 || lines[i].length >= 10 && !lines[i].img) { lines.push([]); i++; } edit(null, i, lines[i].length); }
$('ed-del').onclick = () => { lines[ed.i].splice(ed.j, 1); resetResult(); render(); $('ed').close(); };
$('ed-before').onclick = () => { edit(null, ed.i, ed.j); ed.atEnd = false; };
$('ed-after').onclick = () => { edit(null, ed.i, ed.j + 1); ed.atEnd = false; };
$('ed').onclick = e => { if (e.target === $('ed')) $('ed').close(); };
$('add').onclick = next;

/* ---- dešifrovanje ---- */
let found = [], quickly = false;
// Ciljevi se otvaraju jedan po jedan; „Prikaži sve odmah“ preskače animaciju.
async function play(quick) {
  const me = ++turn, box = $('opened'); quickly = quick; Reveal.stop(); box.innerHTML = ''; $('skip').hidden = quick; $('after').hidden = !quick;
  for (const [i, g] of found.entries()) {
    const d = document.createElement('div'); d.className = 'stage'; box.append(d);
    if (!g.text) { d.className = 'hole'; d.textContent = g.tail ? 'Kraj lista nije nađen. Ako list ima još redova, dodaj još jednu sliku.' : `Red ${g.missing.join(', ')} nedostaje ili ne može da se pročita.`; continue; }
    const c = document.createElement('canvas'), t = g.text + (g.missing.length && !g.text.includes('[…]') ? ' […]' : ''); c.setAttribute('role', 'img'); d.append(c);
    if (!quickly) { d.scrollIntoView({ block: 'center', behavior: 'smooth' }); }
    await Reveal.play(c, groups(L.lettersToText(g.rows.flatMap(r => r.codes))), t, quickly, Math.round(d.clientWidth * .55)); if (me !== turn) return;
  }
  $('skip').hidden = true; $('after').hidden = false;
}
$('skip').onclick = () => play(true); $('re-anim').onclick = () => { $('dec-out').scrollIntoView({ block: 'start' }); play(false); };
$('dash').onpointerdown = e => e.preventDefault();
$('dash').onclick = () => { const k = $('dkey'); if (/\d\s*$/.test(k.value)) k.value = k.value.trim() + ' – '; k.focus(); k.setSelectionRange(k.value.length, k.value.length); };
$('dkey').oninput = () => { const k = L.parseKey($('dkey').value); $('dkey-info').textContent = k ? `Uneto brojeva: ${k.length}` : `Brojevi su od 0 do ${L.LETTERS.length - 1}.` + ' Posle svakog broja pritisni crticu.'; };
$('do-dec').onclick = async () => {
  const k = L.parseKey($('dkey').value), m = $('dec-msg'), b = $('do-dec'); m.textContent = ''; resetResult();
  if (!lines.flat().length) return m.textContent = 'Prvo uslikaj list.';
  if (!k) return m.textContent = `Upiši ključ: brojevi od 0 do ${L.N - 1}, razdvojeni crticom.`;
  document.activeElement.blur(); b.disabled = true; b.textContent = 'Otključavam…'; await new Promise(r => setTimeout(r, 30));
  const r = await Capsule.open(lines.map(l => l.map(code)), k).catch(() => null); b.disabled = false; b.textContent = 'Otključaj ciljeve';
  if (!r || !r.rows.length) return m.textContent = `Ključ i list se ne slažu. Proveri brojeve u ključu${k.length === L.KEY_LEN ? '' : ` (treba ih ${L.KEY_LEN}, upisao si ${k.length})`} i da li su slova dobro pročitana.`;
  const fixed = r.rows.filter(x => x.fixed).map(x => x.n);
  if (probe) return report(r);
  lost = r.whole ? [] : r.lost; render(); if (fixed.length) m.textContent = `Ispravljeno po jedno ili dva slova u redu ${fixed.join(', ')}.`;
  found = Capsule.goals(r.rows, r.whole); $('dec-out').hidden = false; play(matchMedia('(prefers-reduced-motion: reduce)').matches);
};
// Proba pre zakopavanja: šta tačno na papiru ne odgovara napravljenom listu.
function diff(x) {
  const k = x.at + 1, t = L.LETTERS[x.codes[x.at]];
  return x.how === 'missing' ? `nedostaje ${k}. slovo (${t})` : x.how === 'extra' ? `${k}. slovo${x.was < 0 ? '' : ` (${L.LETTERS[x.was]})`} je suvišno` : x.how === 'wrong' ? `${k}. slovo treba da bude ${t}, a pročitano je ${L.LETTERS[x.was]}` : `${k}. slovo (${t}) nije čitko`;
}
function report(r) {
  const box = $('probe-out'), line = (c, t) => { const p = document.createElement('p'); p.className = c; p.textContent = t; box.append(p); }; let good = 0, soft = 0;
  for (const q of probe) {
    const x = r.rows.find(y => y.n === q.n && y.codes.join() === q.codes.join());
    if (!x) line('bad', `Red ${q.n}: ne čita se. Uporedi ga sa listom u aplikaciji i prepiši ponovo.`);
    else if (x.fixed) { soft++; line('warn', `Red ${q.n}: čita se, ali popravi: ${diff(x)}.`); }
    else good++;
  }
  line(good === probe.length ? 'ok' : 'sum', good === probe.length ? `Proba uspela: svih ${good} redova se čita bez greške, i ključ je tačan. List je spreman za kapsulu.` : `Bez greške: ${good} od ${probe.length}.${good + soft === probe.length ? ' Svi ciljevi mogu da se otključaju, ali ispravi navedena slova pa ponovi probu.' : ' Ne zakopavaj još: ispravi redove i ponovi probu.'}`);
  box.prepend(box.lastChild); box.scrollIntoView({ block: 'center' });
}
$('res-copy').onclick = e => copy(found.filter(g => g.text).map((g, i) => `${i + 1}. ${g.text}`).join('\n'), e.currentTarget);
$('more-photo').onclick = () => { more = true; show('start'); };
function restart() { img = crop = null; lines = []; found = []; more = clipped = false; $('dkey').value = $('code').value = $('dec-msg').textContent = ''; resetResult(); $('probe-note').hidden = $('probe-end').hidden = !probe; show('start'); }
$('probe-end').onclick = () => { tab('enc'); probe = null; restart(); };
$('tab-dec').onclick = () => { if (probe) { probe = null; restart(); } tab('paper'); };
$('restart').onclick = restart;
