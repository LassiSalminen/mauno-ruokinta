/* Nomps – laskenta. Puhtaita funktioita. `s` on yksi lemmikki, `S` koko tila ({pets, remind, fam, …}) ja `now` ajanhetki.
 * Sama tiedosto toimii selaimessa (window.Logic) ja Node-testeissä (require). */
(function (root) {
  'use strict';
  const { T, LANG, SEP } = typeof module !== 'undefined' && module.exports ? require('./kielet.js') : root.Kielet;
  const DAY = 864e5;
  const MEAL_TIMES = { 1: ['08:00'], 2: ['07:30', '17:00'], 3: ['07:00', '12:30', '17:30'], 4: ['07:00', '11:00', '15:00', '19:00'] };
  const MEAL_NAMES = { 1: [T('Ruoka')], 2: [T('Aamuruoka'), T('Iltaruoka')], 3: [T('Aamuruoka'), T('Päiväruoka'), T('Iltaruoka')], 4: [T('Aamuruoka'), T('Lounas'), T('Välipala'), T('Iltaruoka')] };
  /* Tyypilliset energiamäärät (kcal / 100 g), kun käyttäjä ei tiedä pakkauksen arvoa. */
  const TYPES = {
    kuiva: { ic: '🥣', name: T('Kuivaruoka'), kcal: 370 },
    marka: { ic: '🥫', name: T('Märkäruoka'), kcal: 90 },
    raaka: { ic: '🥩', name: T('Raakaruoka'), kcal: 170 },
  };
  const THAW_HOUR = 19, STOCK_HOUR = 10, MAX_NOTIF = 60; // iOS sallii 64 odottavaa ilmoitusta

  const pad = n => String(n).padStart(2, '0');
  const ymd = t => { const d = new Date(t); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
  /** Paikallinen kellonaika `offset` päivän päässä (kestää kesä- ja talviajan vaihdon). */
  const at = (now, offset, hh, mm) => { const d = new Date(now); d.setDate(d.getDate() + offset); d.setHours(hh, mm, 0, 0); return d.getTime(); };
  const num = v => { const x = parseFloat(String(v ?? '').replace(',', '.')); return Number.isFinite(x) ? x : null; };

  const isCat = dog => dog.kind === 'kissa', maxKg = dog => isCat(dog) ? 20 : 120;
  const newPet = () => ({ id: '', dog: { kind: 'koira', name: '', kg: null, age: 'aikuinen', active: false, photo: '' }, food: { type: 'kuiva', name: '', kcal100: null, dl: null },
    meals: MEAL_TIMES[2].map(time => ({ time, g: 0 })), stock: null, used: null, feeds: [], care: [], warnDays: 7, thaw: true, start: null });
  /** Ennen versiota 0.8.0 tilassa oli yksi koira. Siitä tulee lemmikki '0', jonka tiedot kulkevat perheessä entisillä avaimilla. */
  function migrate(d) {
    if (d.pets || !d.dog) return d;
    const { dog, food, meals, stock, used, feeds, warnDays, thaw, start, bagKg, ...S } = d, def = newPet();
    return { ...S, pets: d.ready ? [{ ...def, id: '0', dog, food, meals, stock: stock ?? null, used: used ?? null, feeds: feeds || [], warnDays: warnDays ?? 7, thaw: thaw ?? true, start: start ?? null, ...(bagKg && { bagKg }) }] : [] };
  }
  const sortPets = pets => pets.sort((a, b) => (a.dog.o || 0) - (b.dog.o || 0) || (a.id < b.id ? -1 : 1));
  /** Yhteinen pakkaus: `dog.bag` kertoo, kenen ruokavarastosta lemmikki syö. */
  const bagOwner = (s, pets) => s.dog.bag && pets.find(p => p.id === s.dog.bag && !p.dog.bag) || s;
  const eaters = (s, pets) => { const o = bagOwner(s, pets); return pets.filter(p => bagOwner(p, pets) === o); };

  const kcal100 = food => food.kcal100 || TYPES[food.type].kcal;
  /** Aikuisen energiantarpeen arvio (FEDIAF). Koira: kerroin × kg^0,75 (95 vähän, 110 kohtalaisesti liikkuva).
   *  Kissa: kerroin × kg^0,67 (75 leikattu tai sisäkissa, 100 aktiivinen). Pennuille kaava ei sovi, joten niille ei ehdoteta määrää. */
  /** Pussin kyljen ruokintaohje, jonka käyttäjä luki lemmikkinsä painolle. Kun paino muuttuu, ohje pitää lukea uudestaan. */
  const guideG = dog => dog.guide && dog.guide.kg === dog.kg ? dog.guide.g : null;
  function suggestDayG(dog, food) {
    if (guideG(dog)) return guideG(dog);
    if (dog.age === 'pentu' || !(dog.kg > 0)) return null;
    const kcal = isCat(dog) ? (dog.active ? 100 : 75) * Math.pow(dog.kg, 0.67) : (dog.active ? 110 : 95) * Math.pow(dog.kg, 0.75);
    return Math.max(5, Math.round(kcal / kcal100(food) * 100 / 5) * 5);
  }
  /** Jakaa päivän grammat tasan aterioille; pyöristysero menee viimeiselle. */
  function splitDay(dayG, n) {
    const each = Math.floor(dayG / n), out = Array(n).fill(each); out[n - 1] += dayG - each * n; return out;
  }
  /** Ruokahaku. Rivi: [ean, merkki, nimi, k|c, laji, kcal/100 g, arvio, puuttuvan tunnus, maa]. Sanat saavat olla missä järjestyksessä tahansa. */
  const plain = s => String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f'’&]/g, '').replace(/[^a-z0-9+]+/g, ' ').trim();
  const foodFrom = r => ({ type: r[4], name: `${r[1]} ${r[2]}`, kcal100: r[5], dl: null, ...(r[6] && { est: 1 }) });
  function findFoods(rows, q, dog, max = 6) {
    const w = plain(q).split(' ').filter(Boolean), kind = isCat(dog) ? 'c' : 'k', seen = new Set(); if (!w.length) return [];
    return rows.filter(r => { if (r[3] !== kind) return false; const t = ` ${plain(`${r[1]} ${r[2]}`)}`, k = r.slice(1, 6).join('|'); if (seen.has(k) || !w.every(x => t.includes(` ${x}`) || (x.length > 3 && t.includes(x)))) return false; seen.add(k); return true; }).slice(0, max);
  }
  /** Viivakoodi voi tulla etunollalla tai ilman (UPC ja EAN). */
  const byEan = (rows, code) => { const c = String(code).replace(/^0+/, ''); return /^\d{7,14}$/.test(c) ? rows.find(r => r[0] && r[0].replace(/^0+/, '') === c) || null : null; };
  const dayG = s => s.meals.reduce((a, m) => a + m.g, 0);
  /* Mittakuppi: aterialla voi olla `cups`. Kun kupin painoa (`food.cup`) ei tiedetä, grammat ovat arvio (`est`) eikä niitä näytetä. */
  const CUPS = [0.25, 0.5, 0.75, 1, 1.5, 2, 2.5, 3, 3.5, 4, 5, 6, 7, 8, 9, 10], CUP_G = 100;
  const isCup = s => s.meals.some(m => m.cups), isEst = s => isCup(s) && !s.food.cup, cupsG = (food, n) => Math.max(1, Math.round(n * (food.cup || CUP_G)));
  const cupsDay = s => s.meals.reduce((a, m) => a + (m.cups || 0), 0);
  const cupTxt = n => { const w = Math.floor(n), f = { 0.25: '¼', 0.5: '½', 0.75: '¾' }[n - w]; const x = n === w ? w : f ? `${w || ''}${f}` : String(Math.round(n * 100) / 100).replace('.', LANG === 'en' ? '.' : ','); return n === 1 || (LANG === 'en' && n < 1) ? T('{0} kuppi', x) : T('{0} kuppia', x); };
  /** Kirjattava määrä: kuppeina tai grammoina. */
  const cupPortion = (s, n) => ({ g: cupsG(s.food, n), cups: n, ...(!s.food.cup && { est: 1 }) });
  const portion = (s, i, day) => s.meals[i].cups ? cupPortion(s, s.meals[i].cups) : { g: mealG(s.meals[i], day) };
  /** Päivän kupit. Grammoina kirjattu ateria lasketaan aterian tavalliseksi kuppimääräksi, jos kupin painoa ei tiedetä. */
  const givenCups = (s, day) => feedsOf(s, day).reduce((a, f) => a + (f.cups ?? (s.food.cup ? f.g / s.food.cup : s.meals[f.slot]?.cups || 0)), 0);
  /** Laskee kuppien grammat ja korjaa arvioidut kirjaukset, kun kupin paino selviää. `was` = kuppeja päivässä ennen muutosta. */
  function settle(p, was = 0) {
    if (isCup(p)) p.meals = p.meals.map(m => ({ ...m, g: cupsG(p.food, m.cups) }));
    const per = isCup(p) ? p.food.cup : was && dayG(p) / was; if (!per) return p;
    p.feeds = p.feeds.map(f => { if (!f.est) return f; const { est, ...x } = f; return { ...x, g: Math.max(1, Math.round(f.cups * per)) }; }); return p;
  }
  const mealName = (s, i) => (MEAL_NAMES[s.meals.length] || [])[i] || T('Ruoka');
  const feedsOf = (s, day) => s.feeds.filter(f => f.day === day);
  const givenG = (s, day) => feedsOf(s, day).reduce((a, f) => a + f.g, 0);
  const doneFeed = (s, day, slot) => s.feeds.find(f => f.day === day && f.slot === slot) || null;

  /** Aterian määrä tänään: poikkeaa tavallisesta vain, jos annoksia muutettiin kesken päivän. */
  const mealG = (m, day) => m.now?.d === day ? m.now.g : m.g;
  /** Kun annokset muuttuvat kesken päivän, jo annettu vähennetään ja loput jaetaan jäljellä oleville aterioille. */
  function rebalance(s, meals, day) {
    const clean = meals.map(({ now, ...m }) => m), today = feedsOf(s, day).filter(f => f.slot != null), given = today.reduce((a, f) => a + f.g, 0);
    if (!given || clean.some(m => m.cups) || today.some(f => f.est)) return clean;
    const open = clean.map((_, i) => i).filter(i => !doneFeed(s, day, i)), sum = open.reduce((a, i) => a + clean[i].g, 0);
    let left = Math.max(0, clean.reduce((a, m) => a + m.g, 0) - given);
    const total = left; open.forEach((i, k) => { const g = k === open.length - 1 ? left : Math.min(left, Math.round(total * clean[i].g / sum)); left -= g; clean[i].now = { d: day, g }; });
    return clean;
  }
  /** Ensimmäinen päivä, jolta kirjauksia voi olla: sitä aiempia päiviä ei näytetä väliin jääneinä. */
  const firstDay = (s, now) => s.feeds.reduce((a, f) => f.day < a ? f.day : a, s.start || ymd(now));

  /** Ruokaa jäljellä: {g, days, end, low} tai null, jos määrää ei ole kerrottu. `c` = kirjaushetki. */
  function stock(s, now, pets = [s]) {
    const o = bagOwner(s, pets), all = eaters(s, pets), S0 = o.stock; if (!S0 || all.some(isEst)) return null;
    const sum = f => all.reduce((a, p) => a + f(p), 0);
    const g = Math.max(0, S0.g - sum(p => (p.used?.t === S0.t ? p.used.g : 0) + p.feeds.filter(f => f.c > S0.t).reduce((a, f) => a + f.g, 0)));
    const d = sum(dayG), days = d > 0 ? Math.floor(g / d) : null;
    // Loppumispäivä on ensimmäinen päivä, jolle ruoka ei riitä. Se ei siirry, kun päivän ruoka kirjataan.
    const day = ymd(now), left = sum(p => p.meals.reduce((a, m, i) => a + (doneFeed(p, day, i) ? 0 : mealG(m, day)), 0));
    return { g, days, end: days == null ? null : at(now, g < left ? 0 : 1 + Math.floor((g - left) / d), 12, 0), low: days != null && days < o.warnDays };
  }
  /** Poistaa yli `keep` päivää vanhat kirjaukset niin, ettei jäljellä oleva ruokamäärä muutu. */
  function prune(S, now, keep = 60) {
    const lim = ymd(at(now, -keep, 12, 0)); if (!S.pets.some(p => p.feeds.some(f => f.day < lim))) return S;
    const seen = S.fam && { ...S.fam.seen };
    const pets = S.pets.map(p => {
      const old = p.feeds.filter(f => f.day < lim), st = bagOwner(p, S.pets).stock; if (!old.length) return p;
      // Varastoa ei muuteta, koska perhe jakaa sen: siivotut grammat muistetaan erikseen.
      const cut = st ? old.filter(f => f.c > st.t).reduce((a, f) => a + f.g, 0) : 0, before = st && p.used?.t === st.t ? p.used.g : 0;
      if (seen) for (const f of old) delete seen[`${p.id === '0' ? '' : p.id + '/'}f:${f.id}`];
      return { ...p, used: st ? { t: st.t, g: before + cut } : null, feeds: p.feeds.filter(f => f.day >= lim) };
    });
    return { ...S, pets, ...(seen && { fam: { ...S.fam, seen } }) };
  }
  /** Poistaa lemmikin. Jos muut syövät sen pakkauksesta, varasto siirtyy heistä ensimmäiselle. */
  function removePet(S, id, now) {
    const p = S.pets.find(x => x.id === id); if (!p) return S;
    const pals = eaters(p, S.pets).filter(x => x.id !== id), st = stock(p, now, S.pets), own = bagOwner(p, S.pets) === p, heir = own && pals[0];
    // Poistetun syömä ruoka pysyy syötynä, joten varasto lasketaan uudestaan tästä hetkestä.
    const next = st && pals.length ? { g: st.g, t: now } : null, holder = heir ? heir.id : pals.length ? bagOwner(p, S.pets).id : null;
    return { ...S, pets: S.pets.filter(x => x.id !== id).map(x => {
      let y = x; if (heir && pals.includes(x)) { const { bag, ...dog } = x.dog; y = { ...x, dog: x === heir ? dog : { ...dog, bag: heir.id }, ...(x === heir && { warnDays: p.warnDays }) }; }
      return x.id === holder && next ? { ...y, stock: next } : y; }) };
  }
  /* Hoito: lääkkeet, madotus, rokotukset ja kynnet. `next` = seuraava päivä (tyhjä, kun kerta-asia on tehty), `last` = viimeksi tehty. */
  const CARE = { laake: { ic: '💊', name: T('Lääke'), done: 'annettu', every: '1d' }, mato: { ic: '🪱', name: T('Madotus'), done: 'annettu', every: '3m' }, rokote: { ic: '💉', name: T('Rokotus'), done: 'annettu', every: '1y' }, kynnet: { ic: '✂️', name: T('Kynsien leikkuu'), done: 'tehty', every: '1m' }, muu: { ic: '📌', name: T('Muu hoito'), done: 'tehty', every: '' } };
  const EVERY = { '': T('Ei toistu'), '1d': T('Joka päivä'), '7d': T('Joka viikko'), '14d': T('Kahden viikon välein'), '1m': T('Kuukausittain'), '3m': T('3 kuukauden välein'), '6m': T('Puolen vuoden välein'), '1y': T('Vuosittain'), '3y': T('3 vuoden välein') };
  const noon = day => { const [y, m, d] = day.split('-').map(Number); return new Date(y, m - 1, d, 12).getTime(); };
  /** Seuraava päivä. Kuun viimeinen päivä ei valu seuraavaan kuuhun (31.1. + 1 kk = 28.2.). */
  function careNext(day, every) {
    if (!EVERY[every]) return ''; const n = parseInt(every, 10), u = every.slice(-1); if (every === '') return '';
    if (u === 'd') return ymd(at(noon(day), n, 12, 0));
    const [y, m, d] = day.split('-').map(Number), k = m - 1 + n * (u === 'y' ? 12 : 1), last = new Date(y, k + 1, 0, 12); return ymd(new Date(y, k, Math.min(d, last.getDate()), 12).getTime());
  }
  const careName = c => c.name ? `${CARE[c.kind].name}: ${c.name}` : CARE[c.kind].name;
  const careDone = (c, now, by) => ({ ...c, last: { d: ymd(now), t: now, ...(by && { by }) }, next: careNext(ymd(now), c.every) });
  /** Tänään näytettävät: myöhässä olevat, tämän päivän ja tänään jo tehdyt. */
  const careToday = (s, day) => (s.care || []).filter(c => (c.next && c.next <= day) || c.last?.d === day);
  const careId = (c, day, pet) => notifId(at(noon(day), 0, ...c.time.split(':').map(Number)), 'c' + c.id, pet);
  /** Pysyvä tunnus ajasta ja lajista: näkyvissä oleva vanha ilmoitus ei saa vaihtua toiseksi, kun uudet ajastetaan. */
  const notifId = (t, kind, pet = '0') => { let h = 0; for (const c of `${pet}|${Math.round(t / 6e4)}|${kind}`) h = (Math.imul(h, 31) + c.charCodeAt(0)) | 0; return h & 0x7fffffff; };
  /** Muistutuksen Annettu-napin kirjaus, tai null jos ateria on jo annettu tai sitä ei enää ole. */
  function feedFromNotif(s, extra, now) {
    const { day, slot } = extra || {}, m = s.meals[slot];
    if (!m || !/^\d{4}-\d\d-\d\d$/.test(day) || day > ymd(now) || doneFeed(s, day, slot)) return null;
    const [y, mo, d] = day.split('-').map(Number), [h, mm] = m.time.split(':').map(Number);
    return { slot, ...portion(s, slot, day), day, t: day === ymd(now) ? now : new Date(y, mo - 1, d, h, mm).getTime() };
  }
  /** Widgetin ja perheen push-ilmoitusten tekstit, koska ne kootaan puhelimessa ilman tätä koodia. Suomi on niissä valmiina. */
  const NATIVE = { sep: SEP, at: T('{0} klo {1}'), all: T('Kaikki ruoat annettu tänään'), given: T('{0} annettu'), count: T('Annettu {0}/{1}'), fed: T('{0} antoi: {1} klo {2}'), undo: T('{0} perui kirjauksen: {1}'),
    did: T('{0} merkitsi tehdyksi: {1} klo {2}'), extra: T('lisäannos'), cups: T('{0} kuppia'), channel: T('Perheen kirjaukset'), care: Object.fromEntries(Object.entries(CARE).map(([k, c]) => [k, c.name.toLowerCase()])) };
  /** Kotinäytön widgetin tiedot: vain tämän päivän ateriat. `who` antaa kirjaajan nimen. */
  function widget(S, now, who = () => '') {
    const day = ymd(now);
    return { day, ...(!wants(S, 'news') && { news: false }), ...(LANG !== 'fi' && { l: NATIVE }), pets: S.pets.map(s => { const done = {};
      s.meals.forEach((_, i) => { const f = doneFeed(s, day, i); if (!f) return; const d = new Date(f.t), w = who(f); done[i] = `${pad(d.getHours())}.${pad(d.getMinutes())}${w ? ` ${w}` : ''}`; });
      return { id: s.id, dog: s.dog.name, kind: isCat(s.dog) ? 'kissa' : 'koira', meals: s.meals.map((m, i) => ({ name: mealName(s, i), time: m.time.replace(':', '.') })), done }; }) };
  }
  /** Tämän puhelimen valinnat: ruoka-ajat, antamatta jäänyt ateria, hoito, ruoan loppuminen ja perheen kirjaukset.
   *  `S.remind` koskee ruoka-aikoja, muut ovat kohdassa `S.off`. Lapsen puhelin saa aluksi vain ruoka-ajat ja kirjaukset. */
  const KINDS = ['meal', 'late', 'care', 'stock', 'news'], LATE_MIN = 60;
  const wants = (S, k) => k === 'stock' && S.free ? false : k === 'meal' ? !!S.remind : S.off ? !S.off[k] : k === 'news' || (!!S.remind && !S.fam?.child);
  /** Kun yhtä vaihdetaan, muut jäävät niin kuin ne olivat. */
  const setWant = (S, k, on) => { S.off = Object.fromEntries(KINDS.slice(1).map(x => [x, !(x === k ? on : wants(S, x))])); if (k === 'meal') S.remind = on; };
  const lateId = (t, i, pet) => notifId(t + LATE_MIN * 6e4, 'l' + i, pet);
  /** Punnitukset ovat lemmikin tiedoissa muodossa [[päivä, kg], …]: yksi päivää kohti, enintään 60. */
  const addWeight = (dog, day, kg) => ({ ...dog, kg, w: (dog.w || []).filter(x => x[0] !== day).concat([[day, kg]]).sort((a, b) => a[0] < b[0] ? -1 : 1).slice(-60) });
  const list = a => a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} ${T('ja')} ${a.at(-1)}`;
  /** Tulevat puhelimen ilmoitukset. Jo annetuista aterioista ei muistuteta. Kun lemmikkejä on paljon, lähimmät mahtuvat mukaan. */
  function notifications(S, now) {
    const out = [], late = [], low = [], care = [];
    for (const s of S.pets) {
      const add = (to, t, kind, body, extra, title = s.dog.name) => { if (t > now) to.push({ id: notifId(t, kind, s.id), at: t, title, body, ...(extra && { extra }) }); };
      for (let d = 0; d < 14; d++) {
        const day = ymd(at(now, d, 12, 0));
        s.meals.forEach((m, i) => { const g = mealG(m, day); if (doneFeed(s, day, i) || !g) return; const [h, mm] = m.time.split(':').map(Number);
          const extra = { day, slot: i, pet: s.id };
          if (wants(S, 'late') && d < 7) add(late, at(now, d, h, mm) + LATE_MIN * 6e4, 'l' + i, T('❓ Onko {0} annettu? Sitä ei ole vielä kirjattu.', mealName(s, i).toLowerCase()), extra);
          if (wants(S, 'meal')) add(out, at(now, d, h, mm), i, `${TYPES[s.food.type].ic} ${mealName(s, i)}: ${m.cups ? cupTxt(m.cups) : `${g} g`}`, extra); });
        if (wants(S, 'meal') && s.food.type === 'raaka' && s.thaw) add(out, at(now, d, THAW_HOUR, 0), 5, T('🧊 Ota huomisen ruoka sulamaan: {0} g', dayG(s)));
      }
      if (wants(S, 'care')) for (const c of s.care || []) if (c.next) {
        // Myöhässä olevasta muistutetaan kolmena päivänä, päivittäisestä kahden viikon ajan eteenpäin.
        const first = c.next > ymd(now) ? noon(c.next) : now, [h, m] = c.time.split(':').map(Number);
        for (let d = 0; d < (c.every === '1d' ? 14 : 3); d++) add(care, at(first, d, h, m), 'c' + c.id, `${CARE[c.kind].ic} ${S.fam ? T('{0}. Katso ensin, onko joku jo merkinnyt sen.', careName(c)) : careName(c)}`);
      }
      const st = wants(S, 'stock') && bagOwner(s, S.pets) === s && stock(s, now, S.pets), eats = () => list(eaters(s, S.pets).map(p => p.dog.name));
      if (st && st.days != null && !st.low) add(low, at(now, st.days - s.warnDays + 1, STOCK_HOUR, 0), 6, T('🛒 Ruoka loppuu pian. Jäljellä noin {0} päivää.', s.warnDays - 1), null, eats());
      // Toinen muistutus, kun kauppaan on jo kiire
      if (st && st.days > 2) add(low, at(now, st.days - 2, STOCK_HOUR, 0), 7, T('🛒 Ruokaa on enää noin 2 päiväksi.'), null, eats());
    }
    const by = (a, b) => a.at - b.at, few = low.sort(by).slice(0, 10).concat(care.sort(by).slice(0, 20));
    // Ruoka-ajat menevät antamatta jääneiden edelle, mutta lähimmät 8 kysymystä mahtuvat aina.
    const room = MAX_NOTIF - few.length, meals = out.sort(by).slice(0, room - Math.min(8, late.length));
    return meals.concat(late.sort(by).slice(0, room - meals.length), few).sort(by);
  }

  const api = { addWeight, KINDS, LATE_MIN, wants, setWant, lateId, CUPS, isCup, isEst, cupsG, cupsDay, cupTxt, cupPortion, portion, givenCups, settle, CARE, EVERY, careNext, careName, careDone, careToday, careId, newPet, migrate, sortPets, bagOwner, eaters, foodFrom, findFoods, byEan, removePet, isCat, maxKg, list, DAY, MEAL_TIMES, MEAL_NAMES, TYPES, ymd, at, num, kcal100, guideG, suggestDayG, splitDay, dayG, mealName, feedsOf, mealG, rebalance, firstDay, givenG, doneFeed, stock, prune, notifId, feedFromNotif, widget, notifications };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Logic = api;
})(typeof self !== 'undefined' ? self : this);
