process.env.TZ = 'Europe/Helsinki';
const test = require('node:test'), assert = require('node:assert'), L = require('../www/logic.js');
const NOW = new Date('2026-11-16T12:00:00+02:00').getTime(), H = 36e5;
const base = o => ({ dog: { name: 'Mauno', kg: 12.5, age: 'aikuinen' }, food: { type: 'kuiva', kcal100: 364 }, meals: [{ time: '07:30', g: 85 }, { time: '17:00', g: 90 }], stock: null, warnDays: 7, remind: true, thaw: true, feeds: [], ...o });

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
  const p = L.prune(s, NOW); assert.equal(p.feeds.length, 1); assert.equal(L.stock(p, NOW).g, L.stock(s, NOW).g);
  assert.equal(L.prune(p, NOW), p);
});
test('muistutukset: annettu ateria ohitetaan, menneitä ei ajasteta, määrä mahtuu iOS:n rajaan', () => {
  const s = base(); let n = L.notifications(s, NOW);
  assert.equal(n[0].at, new Date('2026-11-16T17:00:00+02:00').getTime()); assert.match(n[0].body, /Iltaruoka: 90 g/);
  n = L.notifications({ ...s, feeds: [{ slot: 1, day: '2026-11-16', c: NOW, g: 90 }] }, NOW);
  assert.equal(n[0].at, new Date('2026-11-17T07:30:00+02:00').getTime());
  const max = L.notifications(base({ meals: L.MEAL_TIMES[4].map(time => ({ time, g: 50 })), food: { type: 'raaka' }, stock: { g: 9e4, t: NOW } }), NOW);
  assert.ok(max.length <= 60); assert.equal(new Set(max.map(x => x.id)).size, max.length); assert.ok(max.every(x => x.at > NOW));
  assert.deepEqual(L.notifications({ ...s, remind: false }, NOW), []);
});
test('sulatusmuistutus vain raakaruoalle', () => {
  assert.ok(!L.notifications(base(), NOW).some(x => /sulamaan/.test(x.body)));
  const t = L.notifications(base({ food: { type: 'raaka' } }), NOW).find(x => /sulamaan/.test(x.body));
  assert.equal(new Date(t.at).getHours(), 19); assert.match(t.body, /175 g/);
});
test('ruoka vähissä -muistutus tulee, kun raja alittuu', () => {
  const s = base({ stock: { g: 175 * 10, t: NOW } }), n = L.notifications(s, NOW).find(x => /loppuu/.test(x.body));
  assert.equal(L.ymd(n.at), '2026-11-20'); // 10 pv jäljellä nyt, 20.11. enää 6
});
test('kesäajan vaihto: ruoka-aika pysyy samassa kellonajassa', () => {
  const n = L.notifications(base(), new Date('2027-03-27T20:00:00+02:00').getTime());
  assert.equal(n[0].at, new Date('2027-03-28T07:30:00+03:00').getTime());
});
test('Annettu-nappi: kirjaa oikean aterian kerran, eilisen eiliselle, eikä tunnus muutu', () => {
  const s = base({ ready: true }), x = L.notifications(s, NOW)[0], five = x.at + 5 * 6e4;
  assert.deepEqual(x.extra, { day: '2026-11-16', slot: 1 });
  assert.deepEqual(L.feedFromNotif(s, x.extra, five), { slot: 1, g: 90, day: '2026-11-16', t: five });
  const late = L.feedFromNotif(s, x.extra, x.at + 20 * H); assert.equal(late.day, '2026-11-16'); assert.equal(late.t, x.at);
  assert.equal(L.feedFromNotif({ ...s, feeds: [{ slot: 1, day: '2026-11-16', g: 90 }] }, x.extra, five), null);
  assert.equal(L.feedFromNotif(s, { day: '2026-11-16', slot: 3 }, five), null); assert.equal(L.feedFromNotif(s, undefined, five), null);
  assert.equal(L.notifications(s, NOW + H)[0].id, x.id); assert.ok(x.id < 2 ** 31);
});
test('widget: tämän päivän ateriat, kellonaika ja antaja', () => {
  const s = base({ feeds: [{ slot: 0, day: '2026-11-16', t: NOW - 4 * H, g: 85, by: 'b' }, { slot: 1, day: '2026-11-15', t: NOW - 20 * H, g: 90 }] });
  assert.deepEqual(L.widget(s, NOW, f => f.by === 'b' ? 'Annika' : ''), { dog: 'Mauno', day: '2026-11-16', meals: [{ name: 'Aamuruoka', time: '07.30' }, { name: 'Iltaruoka', time: '17.00' }], done: { 0: '08.00 Annika' } });
});
