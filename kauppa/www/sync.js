/* Mauno – perheen tietojen yhdistäminen. Puhtaita funktioita: ei verkkoa, ei näyttöä.
   Jokaisen lemmikin tila jaetaan osiin (tiedot, ruoka, ateriat, ruokavarasto, kirjaukset). Ensimmäisen lemmikin '0' avaimet
   ovat ilman etuliitettä, muiden muotoa <id>/dog. dog = null tarkoittaa poistettua lemmikkiä. `fam.seen` muistaa, minkä version
   palvelimella viimeksi näimme, joten muutokset löytyvät vertaamalla ja toimivat myös ilman verkkoa. */
(function (root) {
  const L = typeof module !== 'undefined' && module.exports ? require('./logic.js') : root.Logic;
  const put = {
    dog: (s, v) => { s.dog = { ...v, photo: s.dog.photo || '' }; }, food: (s, v) => { s.food = v; }, meals: (s, v) => { s.meals = v; },
    stock: (s, v) => { s.stock = v; }, warn: (s, v) => { s.warnDays = v; },
  };
  const pre = id => id === '0' ? '' : id + '/';
  const split = k => { const i = k.indexOf('/'); return i < 0 ? ['0', k] : [k.slice(0, i), k.slice(i + 1)]; };
  /** Jaettavat osat avaimittain JSON-tekstinä. Kuva ja muistutusasetukset ovat puhelinkohtaisia. */
  function parts(S) {
    const out = {};
    for (const s of S.pets) {
      const { photo, ...dog } = s.dog, o = { dog, food: s.food, meals: s.meals, stock: s.stock, warn: s.warnDays };
      for (const { by, ...f } of s.feeds) o['f:' + f.id] = f;
      for (const c of s.care || []) o['c:' + c.id] = c;
      for (const k in o) out[pre(s.id) + k] = JSON.stringify(o[k]);
    }
    return out;
  }
  function diff(S, max = 400) {
    const now = parts(S), seen = S.fam.seen, out = [];
    for (const k in now) if (now[k] !== seen[k]?.json) out.push({ key: k, json: now[k], base: seen[k]?.rev || 0 });
    for (const k in seen) if (seen[k].json !== null && !(k in now)) out.push({ key: k, json: null, base: seen[k].rev });
    // Lapsen puhelin lähettää vain ateriat, eikä palvelin muuta hyväksyisikään.
    return (S.fam.child ? out.filter(x => split(x.key)[1].startsWith('f:')) : out).slice(0, max);
  }
  /** Yhdistää palvelimen vastauksen tilaan `S` (muuttaa sitä). Palauttaa kirjaukset, joissa toinen ehti ensin. */
  function merge(S, sent, res) {
    const now = parts(S), was = new Map(sent.map(x => [x.key, x.json])), lost = [], find = id => S.pets.find(p => p.id === id);
    const items = res.items.map(it => [it, ...split(it.key)]); items.sort((a, b) => (b[2] === 'dog') - (a[2] === 'dog'));
    for (const [it, id, part] of items) {
      const k = it.key, feed = part.startsWith('f:'), mine = now[k] ?? null, known = was.has(k) ? was.get(k) : S.fam.seen[k]?.json ?? null, gone = S.ready && mine === null && S.fam.seen[k]?.json != null;
      S.fam.seen[k] = { rev: it.rev, json: it.json };
      if (part === 'dog') {
        if (it.json === null) { S.pets = S.pets.filter(p => p.id !== id); continue; } // poisto voittaa aina
        if (!find(id)) { if (gone) continue; S.pets.push({ ...L.newPet(), id }); } // itse poistettu: poisto lähtee uudestaan uudella versiolla
      }
      const s = find(id); if (!s) continue;
      if (was.has(k) && was.get(k) !== null && feed && it.json !== null && it.json !== was.get(k)) lost.push({ ...JSON.parse(it.json), by: it.by, pet: id });
      if (S.ready && mine !== known) continue; // juuri liittynyt ottaa kaiken; muuten muuttui lähetyksen aikana: lähtee seuraavalla kierroksella
      if (part.startsWith('c:')) { s.care = (s.care || []).filter(c => c.id !== part.slice(2)); if (it.json !== null) s.care.push(JSON.parse(it.json)); continue; }
      if (!feed) { if (mine !== it.json && it.json !== null) put[part]?.(s, JSON.parse(it.json)); continue; }
      s.feeds = s.feeds.filter(f => f.id !== part.slice(2)); if (it.json !== null) s.feeds.push({ ...JSON.parse(it.json), by: it.by });
    }
    for (const s of S.pets) s.feeds.sort((a, b) => a.t - b.t);
    L.sortPets(S.pets); S.fam.rev = res.rev; S.fam.members = res.members;
    return lost;
  }
  const api = { parts, diff, merge };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Sync = api;
})(typeof self !== 'undefined' ? self : this);
