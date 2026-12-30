/* Mauno – laskenta. Puhtaita funktioita: tila `s` ja ajanhetki `now` parametreina.
 * Sama tiedosto toimii selaimessa (window.Logic) ja Node-testeissä (require). */
(function (root) {
  'use strict';
  const DAY = 864e5;
  const MEAL_TIMES = { 1: ['08:00'], 2: ['07:30', '17:00'], 3: ['07:00', '12:30', '17:30'], 4: ['07:00', '11:00', '15:00', '19:00'] };
  const MEAL_NAMES = { 1: ['Ruoka'], 2: ['Aamuruoka', 'Iltaruoka'], 3: ['Aamuruoka', 'Päiväruoka', 'Iltaruoka'], 4: ['Aamuruoka', 'Lounas', 'Välipala', 'Iltaruoka'] };
  /* Tyypilliset energiamäärät (kcal / 100 g), kun käyttäjä ei tiedä pakkauksen arvoa. */
  const TYPES = {
    kuiva: { ic: '🥣', name: 'Kuivaruoka', gen: 'kuivaruokaa', kcal: 370 },
    marka: { ic: '🥫', name: 'Märkäruoka', gen: 'märkäruokaa', kcal: 90 },
    raaka: { ic: '🥩', name: 'Raakaruoka', gen: 'raakaruokaa', kcal: 170 },
  };
  const THAW_HOUR = 19, STOCK_HOUR = 10, MAX_NOTIF = 60; // iOS sallii 64 odottavaa ilmoitusta

  const pad = n => String(n).padStart(2, '0');
  const ymd = t => { const d = new Date(t); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
  /** Paikallinen kellonaika `offset` päivän päässä (kestää kesä- ja talviajan vaihdon). */
  const at = (now, offset, hh, mm) => { const d = new Date(now); d.setDate(d.getDate() + offset); d.setHours(hh, mm, 0, 0); return d.getTime(); };
  const num = v => { const x = parseFloat(String(v ?? '').replace(',', '.')); return Number.isFinite(x) ? x : null; };

  const kcal100 = food => food.kcal100 || TYPES[food.type].kcal;
  /** Aikuisen koiran energiantarpeen arvio: kerroin × kg^0,75 (FEDIAF: 95 vähän, 110 kohtalaisesti liikkuva).
   *  Pennuille kaava ei sovi, joten niille ei ehdoteta määrää. */
  function suggestDayG(dog, food) {
    if (dog.age === 'pentu' || !(dog.kg > 0)) return null;
    const kcal = (dog.active ? 110 : 95) * Math.pow(dog.kg, 0.75);
    return Math.max(5, Math.round(kcal / kcal100(food) * 100 / 5) * 5);
  }
  /** Jakaa päivän grammat tasan aterioille; pyöristysero menee viimeiselle. */
  function splitDay(dayG, n) {
    const each = Math.floor(dayG / n), out = Array(n).fill(each); out[n - 1] += dayG - each * n; return out;
  }
  const dayG = s => s.meals.reduce((a, m) => a + m.g, 0);
  const mealName = (s, i) => (MEAL_NAMES[s.meals.length] || [])[i] || 'Ruoka';
  const feedsOf = (s, day) => s.feeds.filter(f => f.day === day);
  const givenG = (s, day) => feedsOf(s, day).reduce((a, f) => a + f.g, 0);
  const doneFeed = (s, day, slot) => s.feeds.find(f => f.day === day && f.slot === slot) || null;

  /** Aterian määrä tänään: poikkeaa tavallisesta vain, jos annoksia muutettiin kesken päivän. */
  const mealG = (m, day) => m.now?.d === day ? m.now.g : m.g;
  /** Kun annokset muuttuvat kesken päivän, jo annettu vähennetään ja loput jaetaan jäljellä oleville aterioille. */
  function rebalance(s, meals, day) {
    const clean = meals.map(({ now, ...m }) => m), given = feedsOf(s, day).filter(f => f.slot != null).reduce((a, f) => a + f.g, 0);
    if (!given) return clean;
    const open = clean.map((_, i) => i).filter(i => !doneFeed(s, day, i)), sum = open.reduce((a, i) => a + clean[i].g, 0);
    let left = Math.max(0, clean.reduce((a, m) => a + m.g, 0) - given);
    const total = left; open.forEach((i, k) => { const g = k === open.length - 1 ? left : Math.min(left, Math.round(total * clean[i].g / sum)); left -= g; clean[i].now = { d: day, g }; });
    return clean;
  }
  /** Ensimmäinen päivä, jolta kirjauksia voi olla: sitä aiempia päiviä ei näytetä väliin jääneinä. */
  const firstDay = (s, now) => s.feeds.reduce((a, f) => f.day < a ? f.day : a, s.start || ymd(now));

  /** Ruokaa jäljellä: {g, days, end, low} tai null, jos määrää ei ole kerrottu. `c` = kirjaushetki. */
  function stock(s, now) {
    if (!s.stock) return null;
    const g = Math.max(0, s.stock.g - (s.used?.t === s.stock.t ? s.used.g : 0) - s.feeds.filter(f => f.c > s.stock.t).reduce((a, f) => a + f.g, 0));
    const d = dayG(s), days = d > 0 ? Math.floor(g / d) : null;
    // Loppumispäivä on ensimmäinen päivä, jolle ruoka ei riitä. Se ei siirry, kun päivän ruoka kirjataan.
    const day = ymd(now), left = s.meals.reduce((a, m, i) => a + (doneFeed(s, day, i) ? 0 : mealG(m, day)), 0);
    return { g, days, end: days == null ? null : at(now, g < left ? 0 : 1 + Math.floor((g - left) / d), 12, 0), low: days != null && days < s.warnDays };
  }
  /** Poistaa yli `keep` päivää vanhat kirjaukset niin, ettei jäljellä oleva ruokamäärä muutu. */
  function prune(s, now, keep = 60) {
    const lim = ymd(at(now, -keep, 12, 0)), old = s.feeds.filter(f => f.day < lim);
    if (!old.length) return s;
    // Varastoa ei muuteta, koska perhe jakaa sen: siivotut grammat muistetaan erikseen.
    const cut = s.stock ? old.filter(f => f.c > s.stock.t).reduce((a, f) => a + f.g, 0) : 0, before = s.stock && s.used?.t === s.stock.t ? s.used.g : 0;
    const out = { ...s, used: s.stock ? { t: s.stock.t, g: before + cut } : null, feeds: s.feeds.filter(f => f.day >= lim) };
    if (s.fam) { const seen = { ...s.fam.seen }; for (const f of old) delete seen['f:' + f.id]; out.fam = { ...s.fam, seen }; }
    return out;
  }
  /** Pysyvä tunnus ajasta ja lajista: näkyvissä oleva vanha ilmoitus ei saa vaihtua toiseksi, kun uudet ajastetaan. */
  const notifId = (t, kind) => Math.round(t / 6e4) * 8 + kind;
  /** Muistutuksen Annettu-napin kirjaus, tai null jos ateria on jo annettu tai sitä ei enää ole. */
  function feedFromNotif(s, extra, now) {
    const { day, slot } = extra || {}, m = s.meals[slot];
    if (!s.ready || !m || !/^\d{4}-\d\d-\d\d$/.test(day) || day > ymd(now) || doneFeed(s, day, slot)) return null;
    const [y, mo, d] = day.split('-').map(Number), [h, mm] = m.time.split(':').map(Number);
    return { slot, g: mealG(m, day), day, t: day === ymd(now) ? now : new Date(y, mo - 1, d, h, mm).getTime() };
  }
  /** Kotinäytön widgetin tiedot: vain tämän päivän ateriat. `who` antaa kirjaajan nimen. */
  function widget(s, now, who = () => '') {
    const day = ymd(now), done = {};
    s.meals.forEach((_, i) => { const f = doneFeed(s, day, i); if (!f) return; const d = new Date(f.t), w = who(f); done[i] = `${String(d.getHours()).padStart(2, '0')}.${String(d.getMinutes()).padStart(2, '0')}${w ? ` ${w}` : ''}`; });
    return { dog: s.dog.name, day, meals: s.meals.map((m, i) => ({ name: mealName(s, i), time: m.time.replace(':', '.') })), done };
  }
  /** Tulevat puhelimen ilmoitukset seuraaville päiville. Jo annetuista aterioista ei muistuteta. */
  function notifications(s, now) {
    if (!s.remind) return [];
    const out = [], n = s.meals.length, add = (t, kind, body, extra) => { if (t > now) out.push({ id: notifId(t, kind), at: t, title: s.dog.name, body, ...(extra && { extra }) }); };
    const thaw = s.food.type === 'raaka' && s.thaw, days = Math.min(14, Math.floor((MAX_NOTIF - 1) / (n + (thaw ? 1 : 0))));
    for (let d = 0; d < days; d++) {
      const day = ymd(at(now, d, 12, 0));
      s.meals.forEach((m, i) => { const g = mealG(m, day); if (doneFeed(s, day, i) || !g) return; const [h, mm] = m.time.split(':').map(Number);
        add(at(now, d, h, mm), i, `${TYPES[s.food.type].ic} ${mealName(s, i)}: ${g} g`, { day, slot: i }); });
      if (thaw) add(at(now, d, THAW_HOUR, 0), 5, `🧊 Ota huomisen ruoka sulamaan: ${dayG(s)} g`);
    }
    const st = stock(s, now);
    if (st && st.days != null && !st.low) add(at(now, st.days - s.warnDays + 1, STOCK_HOUR, 0), 6, `🛒 Ruoka loppuu pian. Jäljellä noin ${s.warnDays - 1} päivää.`);
    return out.sort((a, b) => a.at - b.at);
  }

  const api = { DAY, MEAL_TIMES, MEAL_NAMES, TYPES, ymd, at, num, kcal100, suggestDayG, splitDay, dayG, mealName, feedsOf, mealG, rebalance, firstDay, givenG, doneFeed, stock, prune, notifId, feedFromNotif, widget, notifications };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Logic = api;
})(typeof self !== 'undefined' ? self : this);
