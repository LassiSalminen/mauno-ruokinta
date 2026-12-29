/* Mauno – perheen tietojen yhdistäminen. Puhtaita funktioita: ei verkkoa, ei näyttöä.
   Tila jaetaan osiin (koira, ruoka, ateriat, ruokavarasto, kirjaukset). `fam.seen` muistaa, minkä version
   palvelimella viimeksi näimme, joten muutokset löytyvät vertaamalla ja toimivat myös ilman verkkoa. */
(function (root) {
  const put = {
    dog: (s, v) => { s.dog = { ...v, photo: s.dog.photo || '' }; }, food: (s, v) => { s.food = v; }, meals: (s, v) => { s.meals = v; },
    stock: (s, v) => { s.stock = v; }, warn: (s, v) => { s.warnDays = v; },
  };
  /** Jaettavat osat avaimittain JSON-tekstinä. Koiran kuva ja muistutusasetukset ovat puhelinkohtaisia. */
  function parts(s) {
    const { photo, ...dog } = s.dog, out = { dog, food: s.food, meals: s.meals, stock: s.stock, warn: s.warnDays };
    for (const { by, ...f } of s.feeds) out['f:' + f.id] = f;
    for (const k in out) out[k] = JSON.stringify(out[k]);
    return out;
  }
  function diff(s, max = 400) {
    const now = parts(s), seen = s.fam.seen, out = [];
    for (const k in now) if (now[k] !== seen[k]?.json) out.push({ key: k, json: now[k], base: seen[k]?.rev || 0 });
    for (const k in seen) if (k.startsWith('f:') && seen[k].json !== null && !(k in now)) out.push({ key: k, json: null, base: seen[k].rev });
    return out.slice(0, max);
  }
  /** Yhdistää palvelimen vastauksen tilaan `s` (muuttaa sitä). Palauttaa kirjaukset, joissa toinen ehti ensin. */
  function merge(s, sent, res) {
    const now = parts(s), was = new Map(sent.map(x => [x.key, x.json])), lost = [];
    for (const it of res.items) {
      const k = it.key, feed = k.startsWith('f:'), mine = now[k] ?? null, known = was.has(k) ? was.get(k) : s.fam.seen[k]?.json ?? null;
      s.fam.seen[k] = { rev: it.rev, json: it.json };
      if (was.has(k) && was.get(k) !== null && feed && it.json !== null && it.json !== was.get(k)) lost.push({ ...JSON.parse(it.json), by: it.by });
      if (s.ready && mine !== known) continue; // juuri liittynyt ottaa kaiken; muuten muuttui lähetyksen aikana: lähtee seuraavalla kierroksella
      if (!feed) { if (mine !== it.json && it.json !== null) put[k]?.(s, JSON.parse(it.json)); continue; }
      s.feeds = s.feeds.filter(f => 'f:' + f.id !== k); if (it.json !== null) s.feeds.push({ ...JSON.parse(it.json), by: it.by });
    }
    s.feeds.sort((a, b) => a.t - b.t);
    s.fam.rev = res.rev; s.fam.members = res.members;
    return lost;
  }
  const api = { parts, diff, merge };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Sync = api;
})(typeof self !== 'undefined' ? self : this);
