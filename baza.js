'use strict';
/* Baza čuva samo zaključane tekstove. Pravila baze (baza-pravila.json): zapis se može dodati i pročitati samo ako znaš tačno mesto;
   ne može da se izlista, izmeni ni obriše. */
const BAZA_URL = 'https://sifra30-701d0-default-rtdb.europe-west1.firebasedatabase.app';
const Baza = (() => {
  const at = id => `${window.BAZA_PROBA || BAZA_URL}/ciljevi/${id}.json`;
  async function ask(id, opt) {
    const stop = new AbortController(), t = setTimeout(() => stop.abort(), 20000);
    try { const r = await fetch(at(id), { ...opt, cache: 'no-store', signal: stop.signal }); if (!r.ok) throw Error('baza ' + r.status); return await r.json(); } finally { clearTimeout(t); }
  }
  return { put: (id, data) => ask(id, { method: 'PUT', body: JSON.stringify(data) }), get: id => ask(id) };
})();
