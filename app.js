'use strict';
const $ = id => document.getElementById(id);

/* ---- bez zumiranja (iOS ne poštuje uvek viewport) ---- */
for (const e of ['gesturestart', 'gesturechange', 'dblclick']) document.addEventListener(e, v => v.preventDefault(), { passive: false });
document.addEventListener('touchmove', e => { if (e.touches.length > 1) e.preventDefault(); }, { passive: false });
document.addEventListener('wheel', e => { if (e.ctrlKey) e.preventDefault(); }, { passive: false });

/* ---- kartice ---- */
function tab(t) {
  for (const k of ['enc', 'paper']) $(k).hidden = k !== t;
  $('tab-enc').setAttribute('aria-selected', t === 'enc'); $('tab-dec').setAttribute('aria-selected', t !== 'enc'); scrollTo(0, 0);
}
$('tab-enc').onclick = () => tab('enc'); $('tab-dec').onclick = () => tab('paper');

/* ---- ciljevi ---- */
const signSvg = c => `<svg viewBox="-4 -2 24 25" aria-hidden="true">${c < 0 ? '' : Glyphs.S[c].g.map(s => `<path d="M${s.map(p => p.map(n => +n.toFixed(2)).join(' ')).join('L')}"/>`).join('')}</svg>`;
let made = null;   // {key, rows} dok su znakovi na ekranu
const boxes = () => [...$('goals').querySelectorAll('textarea')];
// Uvek postoji jedno prazno polje na kraju, pa nema dugmeta za dodavanje.
function grow() { const b = boxes(); if (!b.length || b[b.length - 1].value.trim()) goalBox(); }
function goalBox(text = '') {
  const d = document.createElement('div'), n = boxes().length + 1; d.className = 'goal'; d.innerHTML = `<label for="g${n}">Cilj ${n}</label><textarea id="g${n}" rows="2" maxlength="${Cipher.MAX / 2}" autocomplete="off" spellcheck="false"></textarea>`;
  const t = d.querySelector('textarea'); t.value = text; t.oninput = () => { grow(); draft(); }; $('goals').append(d);
}
// Nacrt živi samo dok je kartica otvorena, da slučajno osvežavanje ne obriše upisano.
const draft = () => { try { sessionStorage.setItem('ciljevi', JSON.stringify(boxes().map(t => t.value).filter(t => t.trim()))); } catch { /* bez nacrta */ } };
$('do-enc').onclick = async () => {
  const b = $('do-enc'), m = $('enc-msg'), goals = boxes().map(t => t.value.trim()).filter(Boolean); m.textContent = ''; document.activeElement.blur();
  if (!goals.length) return m.textContent = 'Upiši bar jedan cilj.';
  b.disabled = true; b.textContent = 'Šifrujem…';
  try {
    const key = Cipher.newKey(), rows = [];
    for (const text of goals) {
      const signs = Cipher.newSigns(), r = await Cipher.seal(text, signs, key); await Baza.put(r.id, r.data);
      // pročitaj nazad iz baze: znakovi se pokazuju tek kad se zna da otvaraju tekst
      const d = await Cipher.derive(signs, key); if (await Cipher.unseal(await Baza.get(d.id), d.aes) !== text) throw Error('provera'); rows.push(signs);
    }
    made = { key, rows };
  } catch { m.textContent = 'Ciljevi nisu sačuvani. Proveri internet i probaj ponovo.'; return; } finally { b.disabled = false; b.textContent = 'Šifruj ciljeve'; }
  $('sheet').innerHTML = made.rows.map((r, i) => `<div class="row-code"><span>${i + 1}.</span><div class="g">${r.map(signSvg).join('')}</div></div>`).join('');
  $('key').textContent = made.key.slice(0, 3) + ' ' + made.key.slice(3); $('enc-form').hidden = true; $('enc-out').hidden = false; scrollTo(0, 0);
};
$('done').onclick = e => {
  const b = e.currentTarget; if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = 'Znakovi i ključ su zapisani? Dodirni još jednom'; setTimeout(() => { delete b.dataset.sure; b.textContent = 'Gotovo'; }, 5000); return; }
  made = null; $('sheet').innerHTML = $('key').textContent = $('goals').innerHTML = ''; grow(); draft(); $('enc-out').hidden = true; $('enc-form').hidden = false; scrollTo(0, 0);
};
window.addEventListener('beforeunload', e => { if (made) e.preventDefault(); });

try { for (const t of JSON.parse(sessionStorage.getItem('ciljevi')) || []) goalBox(t); } catch { /* nema nacrta */ }
grow();
if (/^https?:$/.test(location.protocol) && 'serviceWorker' in navigator && window.isSecureContext) navigator.serviceWorker.register('sw.js').catch(() => {});
