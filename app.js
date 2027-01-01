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
  for (const k of ['enc', 'dec', 'old']) $(k).hidden = k !== t;
  $('tab-enc').setAttribute('aria-selected', t === 'enc'); $('tab-dec').setAttribute('aria-selected', t !== 'enc');
  if (t !== 'dec') stopCam(); hideKey(); scrollTo(0, 0);
}
$('tab-enc').onclick = () => tab('enc'); $('tab-dec').onclick = () => tab('dec');
$('to-old').onclick = () => tab('old'); $('old-back').onclick = () => tab('dec');

/* ---- zaključavanje: AES-256-GCM, ključ iz 12 brojeva preko PBKDF2 ----
   U QR kodu je: verzija(1) + so(12) + šifrovani tekst sa proverom. Ključ nikad nije u njemu. */
const LINK = 'https://somodimarek-max.github.io/sifra30/#q=', VER = 1, ROUNDS = 400000;
const b64 = u => btoa(String.fromCharCode(...u)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64 = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
async function derive(key, salt) {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(key.join('-')), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: ROUNDS }, base, 384);
  return [await crypto.subtle.importKey('raw', bits.slice(0, 32), 'AES-GCM', false, ['encrypt', 'decrypt']), { name: 'AES-GCM', iv: bits.slice(32, 44) }];
}
async function lock(text, key) {
  const salt = crypto.getRandomValues(new Uint8Array(12)), [k, alg] = await derive(key, salt);
  return LINK + b64(new Uint8Array([VER, ...salt, ...new Uint8Array(await crypto.subtle.encrypt(alg, k, new TextEncoder().encode(text)))]));
}
function parseCode(s) {   // vraća bajtove samo ako je to naš QR
  const m = /#q=([\w-]{39,})$/.exec(s || ''); if (!m) return null;
  try { const u = unb64(m[1]); return u[0] === VER && u.length > 29 ? u : null; } catch { return null; }
}
async function unlock(u, key) {   // null = pogrešan ključ
  const [k, alg] = await derive(key, u.slice(1, 13));
  try { return new TextDecoder().decode(await crypto.subtle.decrypt(alg, k, u.slice(13))); } catch { return null; }
}
// Do verzije 20: gušći kodovi se teško skeniraju sa papira.
const MAXBYTES = Math.floor((QR.capacity(20, 'L') - LINK.length) * 3 / 4) - 30;

/* ---- crtanje QR koda ---- */
const INK = '#1f2a37';
function paintQR(cv, q, px) {
  const t = q.n + 8, s = Math.max(2, Math.floor(px / t)); cv.width = cv.height = s * t;
  const g = cv.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, cv.width, cv.height); g.fillStyle = '#000';
  for (let y = 0; y < q.n; y++) for (let x = 0; x < q.n; x++) if (q.m[y * q.n + x]) g.fillRect((x + 4) * s, (y + 4) * s, s, s);
}

/* ---- pravljenje ---- */
let key = null, shown = false, made = null, printed = false;
function paintKey() { $('key').textContent = key ? key.map(n => shown ? n : '••').join(' – ') : ''; $('key-show').textContent = shown ? 'Sakrij' : 'Prikaži'; }
function hideKey() { shown = false; paintKey(); }
document.addEventListener('visibilitychange', () => { if (document.hidden) { hideKey(); stopCam(); } });
$('key-show').onclick = () => { shown = !shown; paintKey(); };
$('key-copy').onclick = e => copy(key.join('-'), e.currentTarget);
const size = () => new TextEncoder().encode($('plain').value.trim()).length;
$('plain').oninput = () => { const k = size(); $('enc-len').textContent = k > MAXBYTES * .6 ? `Popunjeno ${Math.min(999, Math.round(k / MAXBYTES * 100))}%. Kraći tekst daje krupnije tačkice i lakše se skenira.` : ''; };
$('do-enc').onclick = async () => {
  const text = $('plain').value.trim().normalize('NFC'), m = $('enc-msg'); m.textContent = '';
  if (!text) return m.textContent = 'Upiši tekst.';
  if (size() > MAXBYTES) return m.textContent = `Tekst je predugačak za jedan QR kod. Skrati ga za oko ${size() - MAXBYTES} slova.`;
  $('do-enc').disabled = true;
  try {
    const k = Cipher.lat.newKey(), q = QR.encode(await lock(text, k));
    key = k; made = q; hideKey(); paintQR($('qr'), q, 1000); $('print-msg').textContent = ''; $('enc-out').hidden = false;
    document.activeElement.blur(); $('qr').scrollIntoView({ block: 'center' });
  } catch { m.textContent = 'Šifrovanje nije uspelo. Otvori aplikaciju preko https adrese u novijem pregledaču.'; }
  $('do-enc').disabled = false;
};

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
const pdfBlob = () => new Blob([QrPdf.make(made)], { type: 'application/pdf' });
function pngBlob() { const s = atob($('qr').toDataURL('image/png').split(',')[1]); return new Blob([Uint8Array.from(s, c => c.charCodeAt(0))], { type: 'image/png' }); }
$('png').onclick = () => { $('print-msg').textContent = ''; save(pngBlob(), 'tajni-qr.png', touch()); };
$('pdf').onclick = () => { $('print-msg').textContent = ''; save(pdfBlob(), 'tajni-qr.pdf', touch()); };
// Na iPhone-u aplikacija sa početnog ekrana često ne otvara štampu: tu se nudi meni za deljenje sa opcijom „Štampaj“.
$('print').onclick = () => {
  hideKey(); $('print-msg').textContent = '';
  if (isIOS) return save(pdfBlob(), 'tajni-qr.pdf', true);
  printed = false;
  try { window.print(); } catch { /* ispod nudimo PDF */ }
  setTimeout(() => { if (!printed) save(pdfBlob(), 'tajni-qr.pdf', false); }, 1500);
};

/* ---- skeniranje ---- */
let stream = null, loop = 0, locked = null, lockedQ = null, secret = null;
const view = s => { for (const k of ['scan', 'locked', 'open']) $('u-' + k).hidden = k !== s; };
function grab(src, w, h, max) {
  const k = Math.min(1, max / Math.max(w, h)), c = grab.c = grab.c || document.createElement('canvas'); c.width = Math.round(w * k); c.height = Math.round(h * k);
  const g = c.getContext('2d', { willReadFrequently: true }); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(src, 0, 0, c.width, c.height);
  return [Recognizer.toGray(g.getImageData(0, 0, c.width, c.height).data, c.width, c.height), c.width, c.height];
}
let detector = null;   // ugrađeni čitač telefona ako postoji, inače naš
if ('BarcodeDetector' in window) BarcodeDetector.getSupportedFormats().then(f => { if (f.includes('qr_code')) detector = new BarcodeDetector({ formats: ['qr_code'] }); }).catch(() => {});
async function native(src) { try { return detector ? (await detector.detect(src)).map(r => r.rawValue) : []; } catch { return []; } }
function found(s) {
  const u = parseCode(s); if (!u) return false;
  stopCam(); locked = u; lockedQ = QR.encode(LINK + b64(u)); secret = null; paintQR($('lock-qr'), lockedQ, 700);
  $('ukey').value = ''; $('u-msg').textContent = ''; keyInfo(); view('locked'); scrollTo(0, 0); return true;
}
function stopCam() { cancelAnimationFrame(loop); loop = 0; if (stream) for (const t of stream.getTracks()) t.stop(); stream = null; $('video').srcObject = null; $('cam-box').hidden = true; $('cam-on').hidden = false; }
$('cam-on').onclick = async () => {
  const m = $('scan-msg'); m.textContent = '';
  try { stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 1280 } } }); }
  catch { m.textContent = 'Kamera nije dostupna. Dozvoli joj pristup ili izaberi sliku iz galerije.'; return; }
  const v = $('video'); v.srcObject = stream; $('cam-box').hidden = false; $('cam-on').hidden = true; try { await v.play(); } catch { /* autoplay */ }
  let n = 0; const mine = stream;
  const step = async () => {
    if (stream !== mine) return;
    if (v.videoWidth && ++n % 4 === 0) {
      const c = [...await native(v)]; if (stream !== mine) return;
      if (!c.length) { const r = QR.scan(...grab(v, v.videoWidth, v.videoHeight, n % 8 ? 700 : 1000), true); if (r) c.push(r); }
      for (const s of c) { if (found(s)) return; m.textContent = 'Ovaj QR kod nije napravljen u ovoj aplikaciji.'; }
    }
    loop = requestAnimationFrame(step);
  };
  loop = requestAnimationFrame(step);
};
$('cam-off').onclick = stopCam;
$('qr-file').onchange = async e => {
  const f = e.target.files[0], m = $('scan-msg'); e.target.value = ''; if (!f) return; stopCam(); m.textContent = 'Tražim QR kod…';
  const url = URL.createObjectURL(f), im = new Image();
  try { im.src = url; await im.decode(); } catch { m.textContent = 'Ova slika ne može da se otvori. Probaj drugu (JPG ili PNG).'; return; } finally { URL.revokeObjectURL(url); }
  let c = await native(im); for (const max of [1000, 1800, 600]) { if (c.length) break; const r = QR.scan(...grab(im, im.naturalWidth, im.naturalHeight, max)); if (r) c = [r]; }
  m.textContent = ''; if (!c.some(found)) m.textContent = c.length ? 'Ovaj QR kod nije napravljen u ovoj aplikaciji.' : 'Nisam našao QR kod. Neka bude ceo na slici, oštar i dobro osvetljen.';
};
// Običan skener telefona otvara adresu aplikacije sa zaključanim sadržajem; on se odmah uklanja iz adrese.
function fromLink() { if (!location.hash.startsWith('#q=')) return; const h = location.hash; history.replaceState(null, '', location.pathname); tab('dec'); if (!found(h)) $('scan-msg').textContent = 'Ovaj QR kod je oštećen. Skeniraj ga ponovo.'; }
window.addEventListener('hashchange', fromLink);

/* ---- otključavanje ---- */
const ukey = $('ukey');
function keyInfo() { const k = Cipher.lat.parseKey(ukey.value); $('ukey-info').textContent = k ? `Uneto brojeva: ${k.length} od ${Cipher.KEY_LEN}` : 'Posle svakog broja pritisni crticu. Brojevi su od 0 do 26.'; }
ukey.oninput = keyInfo;
$('udash').onpointerdown = e => e.preventDefault();
$('udash').onclick = () => { if (/\d\s*$/.test(ukey.value)) ukey.value = ukey.value.trim() + ' – '; ukey.focus(); ukey.setSelectionRange(ukey.value.length, ukey.value.length); };
$('u-form').onsubmit = async e => {
  e.preventDefault(); const k = Cipher.lat.parseKey(ukey.value), m = $('u-msg'), b = $('do-unlock'); m.textContent = '';
  if (!k) return m.textContent = 'Upiši ključ: brojevi od 0 do 26, razdvojeni crticom.';
  b.disabled = true; b.textContent = 'Otključavam…'; const u = locked, t = await unlock(u, k); b.disabled = false; b.textContent = 'Otključaj'; if (u !== locked) return;
  if (t === null) { m.textContent = 'Ključ nije tačan. Proveri brojeve i njihov redosled.'; const q = $('lock-qr'); q.classList.remove('shake'); void q.offsetWidth; q.classList.add('shake'); return; }
  secret = t; ukey.value = ''; ukey.blur(); view('open'); scrollTo(0, 0); $('secret').textContent = '';
  await Reveal.play($('stage'), lockedQ, t, matchMedia('(prefers-reduced-motion: reduce)').matches); if (secret === t) $('secret').textContent = t;
};
$('again').onclick = () => { scrollTo(0, 0); Reveal.play($('stage'), lockedQ, secret); };
$('secret-copy').onclick = e => copy(secret, e.currentTarget);
function leave() { Reveal.stop(); secret = locked = lockedQ = null; $('secret').textContent = ''; ukey.value = ''; $('scan-msg').textContent = ''; view('scan'); scrollTo(0, 0); }
$('u-back').onclick = $('new-scan').onclick = leave;

view('scan'); paintKey(); fromLink();
if ('serviceWorker' in navigator && window.isSecureContext) navigator.serviceWorker.register('sw.js').catch(() => {});
