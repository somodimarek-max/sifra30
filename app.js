'use strict';
const $ = id => document.getElementById(id);

/* ---- bez zumiranja (iOS ne poštuje uvek viewport) ---- */
for (const e of ['gesturestart', 'gesturechange', 'dblclick']) document.addEventListener(e, v => v.preventDefault(), { passive: false });
document.addEventListener('touchmove', e => { if (e.touches.length > 1) e.preventDefault(); }, { passive: false });
document.addEventListener('wheel', e => { if (e.ctrlKey) e.preventDefault(); }, { passive: false });

async function copy(text, btn) {
  const old = btn.dataset.t || (btn.dataset.t = btn.textContent);
  try { await navigator.clipboard.writeText(text); btn.textContent = 'Kopirano'; } catch { btn.textContent = 'Kopiranje nije uspelo'; }
  setTimeout(() => btn.textContent = old, 1600);
}

/* ---- kartice ---- */
function tab(t) {
  for (const k of ['enc', 'paper']) $(k).hidden = k !== t;
  $('tab-enc').setAttribute('aria-selected', t === 'enc'); $('tab-dec').setAttribute('aria-selected', t !== 'enc');
  hideKey(); scrollTo(0, 0);
}
$('tab-enc').onclick = () => tab('enc'); $('tab-dec').onclick = () => tab('paper');

/* ---- ciljevi ---- */
const Y = Cipher, ADDRESS = 'somodimarek-max.github.io/sifra30';
const letterSvg = l => `<svg viewBox="-4 -9 24 34" aria-hidden="true">${Glyphs.G[l].map(s => `<path d="M${s.map(p => p.map(n => +n.toFixed(2)).join(' ')).join('L')}"/>`).join('')}</svg>`;
const groups = s => s.replace(/.{5}(?=.)/g, '$& ');
const lettersOf = codes => Y.lettersToText(codes);
let key = null, shown = false, made = [], texts = [], safe = true, printed = false;
function goalBox(text = '') {
  const d = document.createElement('div'); d.className = 'goal'; d.innerHTML = '<div class="top"><label></label><button type="button" class="link">Obriši</button></div><textarea rows="2" lang="sr-Cyrl" autocomplete="off" spellcheck="false"></textarea><p class="small" role="status"></p>';
  const t = d.querySelector('textarea'); t.value = text; let w = 0;
  t.oninput = () => { clearTimeout(w); w = setTimeout(() => count(d), 250); draft(); };
  t.onchange = () => { t.value = Y.toCyr(t.value); count(d); draft(); };   // latinica -> ćirilica tek kad se izađe iz polja
  d.querySelector('button').onclick = () => { d.remove(); if (!$('goals').children.length) goalBox(); number(); draft(); };
  $('goals').append(d); number(); count(d); return t;
}
function number() { [...$('goals').children].forEach((d, i) => { const id = 'g' + i; d.querySelector('label').textContent = `Cilj ${i + 1}`; d.querySelector('label').htmlFor = d.querySelector('textarea').id = id; d.querySelector('textarea').placeholder = i ? '' : 'Нпр. Да научим да возим до лета'; d.querySelector('button').setAttribute('aria-label', `Obriši cilj ${i + 1}`); }); }
function count(d) { const s = Capsule.size(d.querySelector('textarea').value); d.querySelector('p').textContent = !s.length ? '' : s.length === 1 ? `Na papiru: ${s[0]} slova` : `Na papiru: ${s.length} reda (${s.join(' + ')} slova)`; }
const written = () => [...$('goals').querySelectorAll('textarea')].map(t => t.value.trim()).filter(Boolean);
// Nacrt živi samo dok je kartica otvorena, da slučajno osvežavanje ne obriše ciljeve. Ključ se ne čuva nigde.
function draft() { try { sessionStorage.setItem('nacrt', JSON.stringify([$('who').value, $('year').value, written()])); } catch { /* bez nacrta */ } }
$('add-goal').onclick = () => goalBox().focus();
$('who').oninput = $('year').oninput = draft; $('who').onchange = () => { $('who').value = Y.toCyr($('who').value); draft(); };

function paintKey() { $('key').textContent = key ? key.map(n => shown ? n : '••').join(' – ') : ''; $('key-show').textContent = shown ? 'Sakrij' : 'Prikaži'; }
function hideKey() { shown = false; paintKey(); }
document.addEventListener('visibilitychange', () => { if (document.hidden) hideKey(); });
window.addEventListener('beforeunload', e => { if (!safe) e.preventDefault(); });
$('key-show').onclick = () => { shown = !shown; paintKey(); };
$('key-copy').onclick = e => { safe = true; copy(key.join('-'), e.currentTarget); };
const title = () => `ЦИЉЕВИ ${$('year').value.replace(/\D/g, '').slice(0, 4)} ${Y.toCyr($('who').value).toUpperCase()}`.trim();
$('do-enc').onclick = async () => {
  document.activeElement.blur(); $('goals').querySelectorAll('textarea').forEach(t => t.onchange()); const g = written(), m = $('enc-msg'); m.textContent = '';
  if (!g.length) return m.textContent = 'Upiši bar jedan cilj.';
  if (!g.every(t => Capsule.size(t).length)) return m.textContent = 'Jedan cilj nema nijedno slovo. Dopuni ga ili obriši.';
  if (g.reduce((n, t) => n + Capsule.size(t).length, 0) > Capsule.ROWS) return m.textContent = 'Previše teksta za jedan list. Podeli ciljeve na dva lista.';
  $('do-enc').disabled = true;
  try { const k = Y.newKey(), r = await Capsule.seal(g, k); const t = await Capsule.open(r.map(x => x.codes), k); if (t.rows.length !== r.length || !t.whole) throw Error('provera'); key = k; made = r; texts = g; safe = false; }
  catch { m.textContent = 'Zaključavanje nije uspelo. Osveži aplikaciju i probaj ponovo.'; return; } finally { $('do-enc').disabled = false; }
  hideKey(); const s = $('sheet'); s.innerHTML = '<p class="head"></p>'; s.firstChild.textContent = title();
  for (const r of made) { const d = document.createElement('div'); d.className = 'row-code'; d.innerHTML = `<span>${r.n}.</span><div class="g">${r.codes.map(c => letterSvg(Y.LETTERS[c])).join('')}</div>`; s.append(d); }
  const a = document.createElement('p'); a.className = 'foot'; a.textContent = ADDRESS; s.append(a);
  $('print-msg').textContent = ''; $('enc-form').hidden = true; $('enc-out').hidden = false; scrollTo(0, 0);
};
$('edit-goals').onclick = () => { $('enc-form').hidden = false; $('enc-out').hidden = true; key = null; made = []; safe = true; probe = null; $('enc-msg').textContent = 'Kad ponovo zaključaš, dobijaš nov ključ i nov list. Stari list i stari ključ tada baci.'; scrollTo(0, 0); };
$('next-person').onclick = e => {
  const b = e.currentTarget; if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = 'Ključ je sačuvan? Dodirni još jednom'; setTimeout(() => { delete b.dataset.sure; b.textContent = 'Nov list za drugu osobu'; }, 5000); return; }
  key = null; made = []; texts = []; safe = true; probe = null; $('goals').innerHTML = ''; $('who').value = ''; $('sheet').innerHTML = ''; goalBox(); draft(); $('enc-msg').textContent = ''; $('enc-form').hidden = false; $('enc-out').hidden = true; scrollTo(0, 0);
};
$('code-copy').onclick = e => copy(made.map(r => groups(lettersOf(r.codes))).join('\n'), e.currentTarget);

/* ---- čuvanje i štampa ---- */
window.addEventListener('beforeprint', () => printed = true);
window.addEventListener('afterprint', () => { $('card').textContent = ''; document.body.className = ''; });
const isIOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const touch = () => matchMedia('(pointer: coarse)').matches;
async function save(blob, name, share) {
  const file = new File([blob], name, { type: blob.type });
  if (share && navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file] }); return; } catch (e) { if (e.name === 'AbortError') return; }
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  $('print-msg').textContent = `Sačuvano u preuzimanjima kao ${name}.`;
}
const listPdf = () => new Blob([ListPdf.make(made.map(r => ({ n: r.n, letters: [...lettersOf(r.codes)] })), title(), ADDRESS)], { type: 'application/pdf' });
const cardText = () => ['КЉУЧ ЗА ВРЕМЕНСКУ КАПСУЛУ', title(), key.slice(0, 6).join(' – ') + ' –', key.slice(6).join(' – '), 'Чувај на два места код куће. НЕ стављај у капсулу.', 'Без овог кључа циљеви не могу да се прочитају.', 'Отвара се на: ' + ADDRESS];
function cardPng() {
  const c = document.createElement('canvas'), g = c.getContext('2d'), t = cardText(); c.width = 1200; c.height = 760; g.fillStyle = '#fff'; g.fillRect(0, 0, 1200, 760); g.strokeStyle = '#b3341f'; g.lineWidth = 8; g.setLineDash([26, 16]); g.strokeRect(24, 24, 1152, 712);
  g.fillStyle = '#1f2a37'; g.textAlign = 'center'; [[46, 600, 110], [40, 400, 180], [76, 700, 310], [76, 700, 420], [34, 600, 530], [34, 400, 590], [30, 400, 670]].forEach(([s, w, y], i) => { g.font = `${w} ${s}px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`; g.fillText(t[i], 600, y, 1100); });
  const b = atob(c.toDataURL('image/png').split(',')[1]); return new Blob([Uint8Array.from(b, x => x.charCodeAt(0))], { type: 'image/png' });
}
const saveCard = share => { safe = true; return save(cardPng(), 'kljuc-ne-stavljaj-u-kapsulu.png', share); };
$('card-save').onclick = () => { $('print-msg').textContent = ''; saveCard(touch()); };
$('pdf').onclick = () => { $('print-msg').textContent = ''; save(listPdf(), 'list-za-kapsulu.pdf', touch()); };
// Na iPhone-u aplikacija sa početnog ekrana često ne otvara štampu: tu se nudi meni za deljenje sa opcijom „Štampaj“.
function print(what, other) {
  hideKey(); $('print-msg').textContent = ''; if (isIOS) return other(true);
  document.body.className = 'print-' + what; printed = false; if (what === 'card') { safe = true; $('card').textContent = cardText().join('\n'); }
  try { window.print(); } catch { /* ispod nudimo datoteku */ }
  setTimeout(() => { if (!printed) { $('card').textContent = ''; document.body.className = ''; other(false); } }, 1500);
}
$('print').onclick = () => print('list', s => save(listPdf(), 'list-za-kapsulu.pdf', s));
$('card-print').onclick = () => print('card', saveCard);

/* ---- cela aplikacija u jednoj datoteci, za slučaj da adresa jednom nestane ---- */
async function bundle() {
  const get = async f => { const r = await fetch(f); if (!r.ok) throw Error(f); return r.text(); };
  let h = await get('index.html'); const css = await get('style.css'), names = [...h.matchAll(/<script src="([^"]+)"><\/script>/g)].map(m => m[1]), js = await Promise.all(names.map(get));
  h = h.replace(/<meta http-equiv="Content-Security-Policy"[^>]*>/, () => '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src \'unsafe-inline\'; style-src \'unsafe-inline\'; img-src blob: data:; form-action \'none\'; base-uri \'none\'">')
    .replace(/<link rel="(manifest|icon|apple-touch-icon)"[^>]*>/g, '').replace(/<link rel="stylesheet"[^>]*>/, () => '<style>' + css + '</style>').replace('<html ', '<html data-copy ');
  names.forEach((n, i) => { h = h.replace(`<script src="${n}"><\/script>`, () => '<script>' + js[i].replace(/<\/script/gi, '<\\/script') + '<\/script>'); });
  return new Blob([h], { type: 'text/html' });
}
$('save-app').onclick = async e => {
  const b = e.currentTarget, m = $('app-msg'); b.disabled = true; m.textContent = '';
  try { await save(await bundle(), 'sifra30-aplikacija.html', false); $('print-msg').textContent = ''; m.textContent = 'Sačuvano kao sifra30-aplikacija.html. Prebaci je na računar ili USB. Otvara se dvoklikom, i bez interneta.'; }
  catch { m.textContent = 'Nije uspelo. Uključi internet i probaj ponovo.'; } b.disabled = false;
};

let probe = null;
$('do-probe').onclick = () => { probe = made; restart(); tab('paper'); };

$('year').value = new Date().getFullYear();
try { const [w, y, g] = JSON.parse(sessionStorage.getItem('nacrt')) || []; if (g) { $('who').value = w; $('year').value = y; g.forEach(t => goalBox(t)); } } catch { /* nema nacrta */ }
if (!$('goals').children.length) goalBox();
if (/^https?:$/.test(location.protocol) && 'serviceWorker' in navigator && window.isSecureContext) navigator.serviceWorker.register('sw.js').catch(() => {});
