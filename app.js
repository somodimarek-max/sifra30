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

/* ---- šifrovanje ćirilicom; ključ postoji samo u memoriji ---- */
const Y = Cipher;
const letterSvg = l => `<svg viewBox="-4 -9 24 34" aria-hidden="true">${Glyphs.G[l].map(s => `<path d="M${s.map(p => p.map(n => +n.toFixed(2)).join(' ')).join('L')}"/>`).join('')}</svg>`;
let key = null, shown = false, made = [], printed = false;
function paintKey() { $('key').textContent = key ? key.map(n => shown ? n : '••').join(' – ') : ''; $('key-show').textContent = shown ? 'Sakrij' : 'Prikaži'; }
function hideKey() { shown = false; paintKey(); }
document.addEventListener('visibilitychange', () => { if (document.hidden) hideKey() });
$('key-show').onclick = () => { shown = !shown; paintKey(); };
$('key-copy').onclick = e => copy(key.join('-'), e.currentTarget);
// Latinica se pretvara tek kad polje izgubi fokus, da ne smeta tastaturi telefona.
$('plain').onchange = () => { $('plain').value = Cipher.toCyr($('plain').value); count(); };
let wait = 0;
function count() {
  const t = $('plain').value, r = t.trim() ? Y.measure(t) : { size: 0 }, e = $('enc-len'); e.className = r.size > Y.MAX ? 'msg' : 'small';
  e.textContent = !r.size ? '' : r.size > Y.MAX ? `Predugačko: ${r.size === Infinity ? 'mnogo više od' : r.size + ' znakova, a može najviše'} ${Y.MAX}. Skrati tekst.` : `Za pisanje: ${r.size} od najviše ${Y.MAX} znakova`;
  return r;
}
$('plain').oninput = () => { clearTimeout(wait); wait = setTimeout(count, 200); };
$('do-enc').onclick = async () => {
  $('plain').onchange(); const r = count(), m = $('enc-msg'); m.textContent = '';
  if (!r.size) return m.textContent = 'Upiši tekst.';
  if (r.size > Y.MAX) return $('plain').focus();
  if (r.dropped.length) m.textContent = `Ove znakove šifra ne poznaje i izostavljeni su: ${r.dropped.join(' ')}`;
  $('do-enc').disabled = true;
  try { const k = Y.newKey(), c = await Y.seal(r.digits, k); key = k; made = c; }
  catch { m.textContent = 'Šifrovanje nije uspelo. Otvori aplikaciju preko https adrese u novijem pregledaču.'; return; }
  finally { $('do-enc').disabled = false; }
  hideKey(); let h = ''; $('print-msg').textContent = '';
  for (let i = 0; i < made.length; i += 10) h += '<div class="g">' + made.slice(i, i + 10).map(c => letterSvg(Y.LETTERS[c])).join('') + '</div>';
  $('sheet').innerHTML = h; $('enc-count').textContent = `(ukupno ${made.length})`; $('enc-out').hidden = false;
  document.activeElement.blur(); $('enc-msg').scrollIntoView({ block: 'start' }); scrollBy(0, -120);
};
const groups = s => s.replace(/.{5}(?=.)/g, '$& ');
$('code-copy').onclick = e => copy(groups(Y.lettersToText(made)), e.currentTarget);

/* ---- čuvanje i štampa (ključ nikad ne ide u datoteku) ---- */
window.addEventListener('beforeprint', () => printed = true);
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
const pdfBlob = () => new Blob([SymbolPdf.make(made.map(c => Y.LETTERS[c]))], { type: 'application/pdf' });
$('pdf').onclick = () => { $('print-msg').textContent = ''; save(pdfBlob(), 'sifra.pdf', touch()); };
// Na iPhone-u aplikacija sa početnog ekrana često ne otvara štampu: tu se nudi meni za deljenje sa opcijom „Štampaj“.
$('print').onclick = () => {
  hideKey(); $('print-msg').textContent = '';
  if (isIOS) return save(pdfBlob(), 'sifra.pdf', true);
  printed = false;
  try { window.print(); } catch { /* ispod nudimo PDF */ }
  setTimeout(() => { if (!printed) save(pdfBlob(), 'sifra.pdf', false); }, 1500);
};

paintKey();
if ('serviceWorker' in navigator && window.isSecureContext) navigator.serviceWorker.register('sw.js').catch(() => {});
