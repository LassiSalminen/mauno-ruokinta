process.env.TZ = 'Europe/Helsinki';
const test = require('node:test'), assert = require('node:assert'), L = require('../www/logic.js');
const NOW = new Date('2026-11-16T12:00:00+02:00').getTime(), H = 36e5;
const base = o => ({ dog: { name: 'Mauno', kg: 12.5, age: 'aikuinen' }, food: { type: 'kuiva', kcal100: 364 }, meals: [{ time: '07:30', g: 85 }, { time: '17:00', g: 90 }], stock: null, warnDays: 7, remind: true, thaw: true, feeds: [], id: '0', ...o });
const all = (...pets) => ({ pets, remind: true, ready: true }), notes = (s, now) => L.notifications(all(s), now);

test('ehdotus: 12,5 kg ja 364 kcal → 175 g, aktiiviselle enemmän, pennulle ei mitään', () => {
  const s = base();
  assert.equal(L.suggestDayG(s.dog, s.food), 175);
  assert.equal(L.suggestDayG({ ...s.dog, active: true }, s.food), 200);
  assert.equal(L.suggestDayG({ ...s.dog, age: 'pentu' }, s.food), null);
  assert.equal(L.suggestDayG({ kg: null, age: 'aikuinen' }, s.food), null);
});
test('päivän jako säilyttää summan', () => { for (const n of [1, 2, 3, 4]) assert.equal(L.splitDay(175, n).reduce((a, b) => a + b), 175); });
test('ruokaa jäljellä: vain lähtötilan jälkeiset kirjaukset vähentävät', () => {
  const s = base({ stock: { g: 2000, t: NOW - H }, feeds: [{ c: NOW - 2 * H, g: 85, day: '2026-11-16' }, { c: NOW, g: 250, day: '2026-11-16' }] });
  const st = L.stock(s, NOW); assert.equal(st.g, 1750); assert.equal(st.days, 10); assert.equal(st.low, false);
});
test('vanhojen kirjausten siivous ei muuta jäljellä olevaa määrää', () => {
  const old = NOW - 90 * L.DAY, s = base({ stock: { g: 9000, t: old - H }, feeds: [{ c: old, g: 100, day: L.ymd(old) }, { c: NOW - H, g: 85, day: '2026-11-16' }] });
  const S = L.prune(all(s), NOW), p = S.pets[0]; assert.equal(p.feeds.length, 1); assert.equal(L.stock(p, NOW).g, L.stock(s, NOW).g);
  assert.equal(L.prune(S, NOW), S);
});
test('muistutukset: annettu ateria ohitetaan, menneitä ei ajasteta, määrä mahtuu iOS:n rajaan', () => {
  const s = base(); let n = notes(s, NOW);
  assert.equal(n[0].at, new Date('2026-11-16T17:00:00+02:00').getTime()); assert.match(n[0].body, /Iltaruoka: 90 g/);
  n = notes({ ...s, feeds: [{ slot: 1, day: '2026-11-16', c: NOW, g: 90 }] }, NOW);
  assert.equal(n[0].at, new Date('2026-11-17T07:30:00+02:00').getTime());
  const max = notes(base({ meals: L.MEAL_TIMES[4].map(time => ({ time, g: 50 })), food: { type: 'raaka' }, stock: { g: 9e4, t: NOW } }), NOW);
  assert.ok(max.length <= 60); assert.equal(new Set(max.map(x => x.id)).size, max.length); assert.ok(max.every(x => x.at > NOW));
  assert.deepEqual(L.notifications({ ...all(s), remind: false }, NOW), []);
});
test('sulatusmuistutus vain raakaruoalle', () => {
  assert.ok(!notes(base(), NOW).some(x => /sulamaan/.test(x.body)));
  const t = notes(base({ food: { type: 'raaka' } }), NOW).find(x => /sulamaan/.test(x.body));
  assert.equal(new Date(t.at).getHours(), 19); assert.match(t.body, /175 g/);
});
test('ruoka vähissä -muistutus tulee, kun raja alittuu', () => {
  const s = base({ stock: { g: 175 * 10, t: NOW } }), n = notes(s, NOW).find(x => /loppuu/.test(x.body));
  assert.equal(L.ymd(n.at), '2026-11-20'); // 10 pv jäljellä nyt, 20.11. enää 6
});
test('kesäajan vaihto: ruoka-aika pysyy samassa kellonajassa', () => {
  const n = notes(base(), new Date('2027-03-27T20:00:00+02:00').getTime());
  assert.equal(n[0].at, new Date('2027-03-28T07:30:00+03:00').getTime());
});
test('Annettu-nappi: kirjaa oikean aterian kerran, eilisen eiliselle, eikä tunnus muutu', () => {
  const s = base({ ready: true }), x = notes(s, NOW)[0], five = x.at + 5 * 6e4;
  assert.deepEqual(x.extra, { day: '2026-11-16', slot: 1, pet: '0' });
  assert.deepEqual(L.feedFromNotif(s, x.extra, five), { slot: 1, g: 90, day: '2026-11-16', t: five });
  const late = L.feedFromNotif(s, x.extra, x.at + 20 * H); assert.equal(late.day, '2026-11-16'); assert.equal(late.t, x.at);
  assert.equal(L.feedFromNotif({ ...s, feeds: [{ slot: 1, day: '2026-11-16', g: 90 }] }, x.extra, five), null);
  assert.equal(L.feedFromNotif(s, { day: '2026-11-16', slot: 3 }, five), null); assert.equal(L.feedFromNotif(s, undefined, five), null);
  assert.equal(notes(s, NOW + H)[0].id, x.id); assert.ok(x.id < 2 ** 31);
});
test('widget: tämän päivän ateriat, kellonaika ja antaja', () => {
  const s = base({ feeds: [{ slot: 0, day: '2026-11-16', t: NOW - 4 * H, g: 85, by: 'b' }, { slot: 1, day: '2026-11-15', t: NOW - 20 * H, g: 90 }] });
  assert.deepEqual(L.widget(all(s), NOW, f => f.by === 'b' ? 'Annika' : ''), { day: '2026-11-16', pets: [{ id: '0', dog: 'Mauno', kind: 'koira', meals: [{ name: 'Aamuruoka', time: '07.30' }, { name: 'Iltaruoka', time: '17.00' }], done: { 0: '08.00 Annika' } }] });
});
test('loppumispäivä ei siirry, kun päivän ruoka kirjataan', () => {
  const s = base({ meals: [{ time: '08:00', g: 300 }, { time: '17:00', g: 350 }], stock: { g: 14500, t: NOW - H } }), f = (slot, g) => ({ slot, g, c: NOW, day: '2026-11-16' }), end = feeds => L.ymd(L.stock({ ...s, feeds }, NOW).end);
  assert.equal(end([]), '2026-12-08'); assert.equal(end([f(0, 300)]), '2026-12-08'); assert.equal(end([f(0, 300), f(1, 350)]), '2026-12-08');
  assert.equal(L.ymd(L.stock({ ...s, stock: { g: 100, t: NOW - H } }, NOW).end), '2026-11-16');
});
test('annosten muutos kesken päivän: loput jaetaan, huomenna tavallinen määrä', () => {
  const s = base({ ready: true, feeds: [{ slot: 0, g: 50, day: '2026-11-16', t: NOW, c: NOW }] }), three = [33, 33, 34].map((g, i) => ({ time: ['07:00', '13:00', '19:00'][i], g })), m = L.rebalance(s, three, '2026-11-16');
  assert.equal(50 + L.mealG(m[1], '2026-11-16') + L.mealG(m[2], '2026-11-16'), 100); assert.equal(L.mealG(m[1], '2026-11-17'), 33); assert.equal(L.dayG({ meals: m }), 100);
  assert.deepEqual(L.rebalance(base(), three, '2026-11-16'), three);
  const n = notes({ ...s, meals: m }, NOW); assert.match(n[0].body, / 25 g/); assert.equal(L.feedFromNotif({ ...s, meals: m }, n[0].extra, NOW).g, 25);
});
test('historia alkaa käyttöönotosta tai ensimmäisestä kirjauksesta', () => { assert.equal(L.firstDay(base({ start: '2026-11-14' }), NOW), '2026-11-14'); assert.equal(L.firstDay(base({ feeds: [{ day: '2026-11-10' }] }), NOW), '2026-11-10'); assert.equal(L.firstDay(base(), NOW), '2026-11-16'); });

test('kissa: FEDIAF 75 tai 100 kcal × kg^0,67, kissanpennulle ei mitään', () => {
  const c = { kind: 'kissa', kg: 4, age: 'aikuinen' }; assert.equal(L.suggestDayG(c, { type: 'marka' }), 210); assert.equal(L.suggestDayG({ ...c, active: true }, { type: 'marka' }), 280);
  assert.equal(L.suggestDayG({ ...c, age: 'pentu' }, { type: 'marka' }), null); assert.equal(L.maxKg(c), 20); assert.equal(L.maxKg({}), 120);
});
test('vanha yhden koiran tila siirtyy lemmikiksi 0 mitään hukkaamatta', () => {
  const old = { ...base({ stock: { g: 5, t: 1 }, feeds: [{ id: 'x' }], start: '2026-11-01', bagKg: 12 }), id: undefined, remind: false, fam: { rev: 3 }, noFam: true, ready: true }, S = L.migrate(old), p = S.pets[0];
  assert.equal(p.id, '0'); for (const k of ['dog', 'food', 'meals', 'stock', 'feeds', 'start', 'bagKg', 'warnDays']) assert.deepEqual(p[k], old[k]); assert.equal(S.remind, false); assert.equal(S.fam.rev, 3); assert.equal(S.dog, undefined); assert.equal(L.migrate(S), S);
  assert.deepEqual(L.migrate({ ...old, ready: false }).pets, []);
});
const many = n => Array.from({ length: n }, (_, i) => base({ id: i ? `pet${i}` : '0', dog: { name: `N${i}`, kg: 5 } }));
test('kymmenen lemmikkiä: 60 lähintä muistutusta, omat tunnukset ja omat nimet', () => {
  const n = L.notifications(all(...many(10)), NOW); assert.equal(n.length, 60); assert.equal(new Set(n.map(x => x.id)).size, 60); assert.equal(new Set(n.slice(0, 10).map(x => x.title)).size, 10); assert.equal(n[0].extra.pet, '0');
  assert.equal(L.ymd(n.at(-1).at), '2026-11-19'); assert.ok(n.every(x => x.id >= 0 && x.id < 2 ** 31));
});
test('yhteinen pakkaus: kumpikin vähentää samaa varastoa, ja varoitus tulee kerran', () => {
  const [a, b, c] = many(3); a.stock = { g: 3500, t: NOW - H }; b.dog.bag = '0'; b.feeds = [{ c: NOW, g: 350, day: '2026-11-15' }]; const P = [a, b, c], st = L.stock(b, NOW, P);
  assert.deepEqual(st, L.stock(a, NOW, P)); assert.equal(st.g, 3150); assert.equal(st.days, 9); assert.equal(L.stock(c, NOW, P), null);
  const low = L.notifications(all(...P), NOW).filter(x => /loppuu/.test(x.body)); assert.equal(low.length, 1); assert.equal(low[0].title, 'N0 ja N1');
});
test('pakkauksen omistajan poisto siirtää varaston, eikä määrä muutu', () => {
  const [a, b, c] = many(3); a.stock = { g: 3500, t: NOW - H }; a.feeds = [{ c: NOW - 1, g: 500, day: '2026-11-16' }]; a.warnDays = 10; b.dog.bag = c.dog.bag = '0';
  const S = L.removePet(all(a, b, c), '0', NOW), [x, y] = S.pets; assert.equal(S.pets.length, 2); assert.equal(x.dog.bag, undefined); assert.equal(y.dog.bag, x.id); assert.equal(L.stock(y, NOW, S.pets).g, 3000); assert.equal(x.warnDays, 10);
  const T = L.removePet(all(a, b, c), c.id, NOW); assert.equal(L.stock(T.pets[1], NOW, T.pets).g, 3000);
});

test('ruokalista on ehjä, ja haku ja viivakoodi löytävät oikean', () => {
  const R = require('../www/ruoat.json'), dog = {}, cat = { kind: 'kissa' }; for (const r of R) { assert.ok(/^(\d{8,14})?$/.test(r[0]) && r[1] && r[2] && 'kc'.includes(r[3]) && L.TYPES[r[4]] && r[5] >= 60 && r[5] <= 450, r.join()); if (r[0]) assert.equal([...r[0].padStart(14, '0')].reduce((a, d, i) => a + d * (i % 2 ? 1 : 3), 0) % 10, 0, r[0]); }
  for (const c of [undefined, 'SE', 'GB']) { const x = R.filter(r => r[8] === c); assert.equal(new Set(x.map(r => r[0]).filter(Boolean)).size, x.filter(r => r[0]).length, c); assert.ok(x.length >= 100, c); assert.equal(new Set(x.map(r => r.slice(0, 5).join('|'))).size, x.length); }
  assert.equal(L.findFoods(R, 'jahti vahti energia', dog)[0][5], 414); assert.equal(L.findFoods(R, 'HILLS medium', dog)[0][5], 372); assert.ok(L.findFoods(R, 'purina', dog).every(r => r[3] === 'k')); assert.equal(L.findFoods(R, 'bilanx sterilized', cat).length, 1); assert.deepEqual(L.findFoods(R, '  ', dog), []);
  assert.equal(L.byEan(R, '6417679047719')[2], 'Energia'); assert.equal(L.byEan(R, '052742083667')[2], 'Adult, lohi'); assert.equal(L.byEan(R, '0052742083667')[2], 'Adult, lohi'); for (const [a, b] of [['5700551211874', '5700551211836'], ['6417679487836', '6417679048785']]) assert.deepEqual(L.byEan(R, a).slice(1), L.byEan(R, b).slice(1)); assert.equal(L.findFoods(R, 'jahti viljaton kalkkuna', dog).length, 1); assert.equal(L.byEan(R, '1234567890123'), null); assert.equal(L.byEan(R, ''), null);
});

test('hoito: seuraava päivä, merkintä ja muistutukset', () => {
  assert.equal(L.careNext('2027-01-31', '1m'), '2027-02-28'); assert.equal(L.careNext('2028-02-29', '1y'), '2029-02-28'); assert.equal(L.careNext('2026-10-24', '1d'), '2026-10-25'); assert.equal(L.careNext('2026-10-25', '14d'), '2026-11-08'); assert.equal(L.careNext('2026-11-30', '3m'), '2027-02-28'); assert.equal(L.careNext('2026-11-16', ''), ''); assert.equal(L.careNext('2026-11-16', 'x'), '');
  const now = new Date('2026-11-16T12:00:00+02:00').getTime(), c = { id: 'aaaa', kind: 'laake', name: 'X', next: '2026-11-15', time: '09:00', every: '1d' }, p = { ...L.newPet(), id: '0', meals: [{ time: '08:00', g: 10 }], care: [c, { id: 'bbbb', kind: 'rokote', name: '', next: '2027-01-20', time: '10:00', every: '1y' }] }; p.dog.name = 'M';
  assert.deepEqual(L.careToday(p, '2026-11-16').map(x => x.id), ['aaaa']); const d = L.careDone(c, now, 'me'); assert.equal(d.next, '2026-11-17'); assert.equal(d.last.d, '2026-11-16'); assert.equal(L.careToday({ care: [d] }, '2026-11-16').length, 1); assert.equal(L.careToday({ care: [{ ...d, next: '2026-11-18', last: { d: '2026-11-15' } }] }, '2026-11-16').length, 0);
  const S = { remind: true, pets: [p] }, n = L.notifications(S, now), med = n.filter(x => /Lääke/.test(x.body)), vac = n.filter(x => /Rokotus/.test(x.body)); assert.equal(med.length, 13); assert.equal(vac.length, 3); assert.equal(L.ymd(vac[0].at), '2027-01-20'); assert.equal(vac[0].title, 'M'); assert.ok(!vac[0].extra); assert.equal(new Set(n.map(x => x.id)).size, n.length);
  assert.equal(L.careId(c, '2026-11-17', '0'), med[0].id); p.care = Array.from({ length: 9 }, (_, i) => ({ ...c, id: 'cc' + i })); const m = L.notifications(S, now); assert.ok(m.length <= 60 && m.filter(x => x.extra && !/kirjattu/.test(x.body)).length === 13);
});

test('mittakuppi: teksti, arvio, varasto ja muistutus', () => {
  assert.deepEqual([0.25, 1, 1.5, 2, 0.4].map(L.cupTxt), ['¼ kuppia', '1 kuppi', '1½ kuppia', '2 kuppia', '0,4 kuppia']);
  const p = { ...L.newPet(), id: '0', meals: [{ time: '08:00', g: 0, cups: 1.5 }, { time: '17:00', g: 0, cups: 1 }], stock: { g: 2000, t: NOW - H } }; p.dog.name = 'M'; L.settle(p); assert.equal(L.dayG(p), 250); assert.equal(L.stock(p, NOW), null);
  const day = L.ymd(NOW), f = L.feedFromNotif(p, { day, slot: 0 }, NOW); assert.equal(f.cups, 1.5); assert.equal(f.est, 1); p.feeds = [{ ...f, c: NOW }]; assert.equal(L.givenCups(p, day), 1.5); assert.equal(L.rebalance(p, p.meals, day)[1].now, undefined);
  p.food.cup = 80; L.settle(p); assert.equal(p.feeds[0].g, 120); assert.equal(p.feeds[0].est, undefined); assert.equal(L.stock(p, NOW).g, 1880); assert.ok(L.notifications({ remind: true, pets: [p] }, NOW).some(n => n.body.endsWith('Iltaruoka: 1 kuppi')));
  // Paino ei selviä, mutta siirrytään grammoihin: arvio korvautuu oikealla annoksella
  const q = { ...L.newPet(), meals: [{ time: '08:00', g: 90 }], feeds: [{ slot: 0, cups: 1, est: 1, g: 100, day }] }; L.settle(q, 1); assert.equal(q.feeds[0].g, 90);
});

test('pussin ohje voittaa lasketun arvion, kunnes paino muuttuu; toimii myös pennulla', () => {
  const food = { type: 'kuiva', kcal100: null }, dog = { kind: 'koira', kg: 12.5, age: 'aikuinen', active: false }; assert.notEqual(L.suggestDayG(dog, food), 180);
  assert.equal(L.suggestDayG({ ...dog, guide: { g: 180, kg: 12.5 } }, food), 180); assert.equal(L.suggestDayG({ ...dog, kg: 14, guide: { g: 180, kg: 12.5 } }, food), L.suggestDayG({ ...dog, kg: 14 }, food));
  assert.equal(L.suggestDayG({ ...dog, age: 'pentu', guide: { g: 220, kg: 12.5 } }, food), 220); assert.equal(L.suggestDayG({ ...dog, age: 'pentu' }, food), null);
});

test('kukin puhelin valitsee omat muistutuksensa, ja antamatta jääneestä kysytään tunnin päästä', () => {
  const now = new Date(2026, 10, 16, 6, 0).getTime(), p = base({ stock: { g: 175 * 10, t: now }, care: [{ id: 'c1', kind: 'laake', every: '1d', next: '2026-11-16', time: '09:00' }] }), S = { remind: true, pets: [p] };
  const kinds = s => { const b = L.notifications(s, now).map(x => x.body), has = r => b.some(x => r.test(x)); return [has(/ruoka: \d+ g/), has(/kirjattu/), has(/Lääke/), has(/loppuu/)].map(Number).join(''); };
  assert.equal(kinds(S), '1111'); const late = L.notifications(S, now).find(x => /aamuruoka annettu/.test(x.body)); assert.equal(late.at, new Date(2026, 10, 16, 8, 30).getTime()); assert.deepEqual(late.extra, { day: '2026-11-16', slot: 0, pet: '0' });
  assert.equal(late.id, L.lateId(new Date(2026, 10, 16, 7, 30).getTime(), 0, '0'));
  const two = L.notifications(S, now).find(x => /enää noin 2/.test(x.body)); assert.equal(L.ymd(two.at), '2026-11-24');
  assert.equal(kinds({ ...S, fam: { child: true } }), '1000'); assert.equal(kinds({ ...S, remind: false }), '0000');
  for (const [k, w] of [['meal', '0111'], ['late', '1011'], ['care', '1101'], ['stock', '1110']]) { const T = { ...S }; L.setWant(T, k, false); assert.equal(kinds(T), w); L.setWant(T, k, true); assert.equal(kinds(T), '1111'); }
  const T = { ...S, remind: false }; L.setWant(T, 'care', true); assert.equal(kinds(T), '0010'); assert.equal(L.widget(T, now).news, undefined); L.setWant(T, 'news', false); assert.equal(L.widget(T, now).news, false);
  p.feeds.push({ id: '2026-11-16:0', day: '2026-11-16', slot: 0, g: 85, t: now, c: now }); assert.ok(!L.notifications(S, now).some(x => x.extra?.slot === 0 && x.extra.day === '2026-11-16'));
});

test('märkäruoat: viivakoodi löytää kissan ja koiran märkäruoan', () => {
  const foods = JSON.parse(require('node:fs').readFileSync(require('node:path').join(__dirname, '../www/ruoat.json'), 'utf8')), f = c => { const r = L.byEan(foods, c); return r && [r[1], r[3], r[4], r[5]]; };
  assert.deepEqual(f('6438554009004'), ['PrimaCat', 'c', 'marka', 82]); assert.deepEqual(f('8410136051289'), ['Cesar', 'k', 'marka', 91]); assert.deepEqual(f('6430062465884'), ['Hau-Hau', 'k', 'marka', 76]);
  assert.ok(foods.filter(r => r[4] === 'marka' && r[3] === 'c').length >= 25); assert.ok(foods.filter(r => r[4] === 'marka').every(r => r[5] >= 40 && r[5] <= 200));
});

test('raakaruoat: koiralle ja kissalle, SMAAK mukana, ei kahta samaa', () => {
  const foods = JSON.parse(require('node:fs').readFileSync(require('node:path').join(__dirname, '../www/ruoat.json'), 'utf8')), raw = foods.filter(r => r[4] === 'raaka');
  assert.ok(raw.filter(r => r[3] === 'k').length >= 45); assert.ok(raw.filter(r => r[3] === 'c').length >= 9); assert.ok(raw.filter(r => r[1] === 'SMAAK').length >= 12);
  assert.ok(raw.every(r => r[5] >= 100 && r[5] <= 260)); assert.equal(L.byEan(foods, '6430023296472')[2], 'DUO+ Cat, sika ja kana');
  const own = foods.filter(r => !r[0]).map(r => [...r.slice(1, 5), r[8]].join('|')); assert.equal(new Set(own).size, own.length);
});
test('kielet: joka rivillä kaikki kielet ja samat muuttuvat kohdat', () => {
  const K = require('../www/kielet.js'), ph = s => (s.match(/\{\d\}/g) || []).sort().join('');
  for (const r of K.rows) { assert.equal(r.length, 5, r[0]); r.forEach(x => { assert.ok(x.trim(), r[0]); assert.equal(ph(x), ph(r[0]), `${r[0]} → ${x}`); }); }
  assert.equal(new Set(K.rows.map(r => r[0])).size, K.rows.length); assert.equal(K.pick(['de-DE', 'sv-SE']), 'sv'); assert.equal(K.pick(['no']), 'nb'); assert.equal(K.pick(['fr-FR']), 'en'); assert.equal(K.pick(['fi-FI', 'en']), 'fi');
  // Jokainen koodissa käytetty teksti on sanastossa.
  const fs = require('node:fs'), src = ['app.js', 'logic.js'].map(f => fs.readFileSync(require('node:path').join(__dirname, '../www', f), 'utf8')).join('\n'), keys = new Set(K.rows.map(r => r[0]));
  for (const m of src.matchAll(/\bT\('((?:[^'\\]|\\.)*)'/g)) assert.ok(keys.has(m[1]), m[1]);
});
test('kielet: ilmoitukset, kupit ja widget ruotsiksi ja englanniksi', () => {
  const { execFileSync } = require('node:child_process'), run = KIELI => JSON.parse(execFileSync(process.execPath, ['-e', `const L=require('./www/logic.js');const p=L.newPet();p.id='0';p.dog={kind:'koira',name:'Bella',kg:10,age:'aikuinen'};p.meals.forEach(m=>{m.g=50;m.cups=.5});const S={pets:[p],remind:true};const now=+new Date(2026,10,16,6);console.log(JSON.stringify([L.notifications(S,now).slice(0,2).map(x=>x.body),L.cupTxt(1),L.cupTxt(2),L.widget(S,now).l]))`], { cwd: require('node:path').join(__dirname, '..'), env: { ...process.env, KIELI } }));
  const [n, one, two, l] = run('sv'); assert.deepEqual(n, ['🥣 Frukost: ½ mått', '❓ Har frukost getts? Det är inte markerat än.']); assert.equal(one, '1 mått'); assert.equal(two, '2 mått'); assert.equal(l.given, '{0}: given'); assert.equal(l.care.laake, 'medicin');
  const e = run('en'); assert.equal(e[0][0], '🥣 Breakfast: ½ cup'); assert.equal(e[2], '2 cups'); assert.equal(e[3].fed, '{0} gave {1} at {2}'); assert.equal(run('fi')[3], undefined);
});
