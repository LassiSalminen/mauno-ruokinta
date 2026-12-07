process.env.TZ = 'Europe/Helsinki';
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../../src/logic.js');
const DB = require('../../data/ruoat.json');
L.useFoods(DB.ruoat);

const at = (d, hm) => new Date(`${d}T${hm}:00`).getTime();
// Aamulla 80 g kuivaa (slot 0), illalla 2 lihapullaa (slot 1)
const cfg = { setupDone: true, dogName: 'Mauno', meals: 2, mealTimes: ['07:30', '17:00'], dailyG: 180, alertDays: 7, thawH: 12, pullaG: 50,
  plan: [{ type: 'kuiva', unit: 'g', g: 80 }, { type: 'raaka', n: 2 }] };
const base = (over = {}) => ({ cfg, base: null, rawBase: null, feeds: [], rawlog: [], items: [], ...over });

test('rawNeed: loppupäivä + huominen − jääkaapissa', () => {
  const now = at('2026-11-16', '12:00');
  const st = base({ rawBase: { freezer: 20, fridge: 2, t: now - 3600e3 } });
  assert.equal(L.rawNeed(st, now), 2); // ilta 2 + huominen 2 − 2
  st.rawlog = [{ t: now - 60e3, kind: 'thaw', n: 2 }];
  assert.equal(L.rawNeed(st, now), 0);
  const rs = L.rawState(st, now);
  assert.equal(rs.fz, 18); assert.equal(rs.fr, 4); assert.equal(rs.thawing, 2); assert.equal(rs.ready, 2);
});

test('rawNeed: kun ilta on syöty, tarvitaan vain huominen', () => {
  const now = at('2026-11-16', '19:00');
  const st = base({ rawBase: { freezer: 20, fridge: 2, t: at('2026-11-16', '06:00') },
    feeds: [{ t: at('2026-11-16', '17:05'), g: 100, raw: 2, slot: 1 }] });
  assert.equal(L.rawState(st, now).fr, 0);
  assert.equal(L.rawNeed(st, now), 2);
});

test('stockG vähentää vain kuivaruoan', () => {
  const st = base({ base: { g: 5000, t: 0 }, feeds: [{ t: 5, g: 80 }, { t: 6, g: 100, raw: 2 }, { t: 7, g: 400, wet: true }] });
  assert.equal(L.stockG(st), 4920);
});

test('reminders: sulatus klo 17–21, ei ennen', () => {
  const st = base({ rawBase: { freezer: 20, fridge: 0, t: 0 } });
  assert.equal(L.reminders(st, at('2026-11-16', '16:30')).filter(r => r.key.startsWith('thaw')).length, 0);
  const r = L.reminders(st, at('2026-11-16', '17:30')).find(r => r.key.startsWith('thaw'));
  assert.equal(r.key, 'thaw-2026-11-16');
  assert.equal(r.body, '🧊 Ota 4 lihapullaa sulamaan huomiseksi');
  assert.equal(L.reminders(st, at('2026-11-16', '21:10')).filter(r => r.key.startsWith('thaw')).length, 0);
});

test('reminders: ateria yli 60 min myöhässä', () => {
  const st = base({ rawBase: { freezer: 20, fridge: 10, t: 0 }, feeds: [{ t: at('2026-11-16', '07:40'), g: 80, slot: 0 }] });
  assert.equal(L.reminders(st, at('2026-11-16', '17:50')).filter(r => r.key.startsWith('late')).length, 0);
  const late = L.reminders(st, at('2026-11-16', '18:05')).filter(r => r.key.startsWith('late'));
  assert.deepEqual(late.map(r => [r.key, r.body]), [['late-2026-11-16-1', '🍽️ Iltaruoka on kirjaamatta']]);
});

test('reminders: päivittäinen varastomuistutus klo 10 jälkeen', () => {
  const now = at('2026-11-16', '10:05');
  const st = base({ base: { g: 300, t: 0 }, rawBase: { freezer: 3, fridge: 1, t: 0 },
    feeds: [{ t: at('2026-11-16', '07:40'), g: 80, slot: 0 }],
    items: [{ id: 'a', name: 'Namit', icon: '🍬', unit: 'pss', qty: 1, low: 1 }, { id: 'b', name: 'Luut', unit: 'kpl', qty: 5, low: 1 }] });
  assert.equal(L.reminders(st, at('2026-11-16', '09:50')).filter(r => r.key.startsWith('daily')).length, 0);
  const d = L.reminders(st, now).find(r => r.key.startsWith('daily'));
  assert.equal(d.key, 'daily-2026-11-16');
  assert.match(d.body, /Kuivaruoka riittää n\. 2 pv/);
  assert.match(d.body, /lihapullat riittävät n\. 2 pv/);
  assert.match(d.body, /Namit vähissä: 1 pss/);
  assert.doesNotMatch(d.body, /Luut/);
});

test('reminders: ei mitään ennen käyttöönottoa', () => {
  assert.deepEqual(L.reminders({ cfg: { setupDone: false } }, at('2026-11-16', '18:00')), []);
});

const SM = 'smaak-kana-kalkkuna', MUSH = 'mush-sensitive-nauta', JAUHE = 'smaak-kalkkunan-jauheliha', BRIT = 'brit-care-gf-sensitive-peura';

test('ruoat.json: jokaisella ruoalla on perustiedot ja arvioidut kentät ovat olemassa', () => {
  assert.ok(DB.ruoat.length >= 5);
  for (const f of DB.ruoat) {
    assert.ok(f.id && f.nimi && ['kuiva', 'raaka', 'markä'].includes(f.tyyppi), f.id);
    assert.ok(f.kcal_100g > 0, f.id);
    for (const k of f.arvioita) assert.ok(k in f, `${f.id}: ${k}`);
  }
});

test('kcal-tavoite: kerroin × paino^0,75', () => {
  assert.equal(L.kcalTarget(L.cfgOf({ cfg: { weightKg: 12.5 } })), DB._info.energiantarve.mauno_kcal_pv); // 632
  assert.equal(L.kcalTarget(L.cfgOf({ cfg: { weightKg: 12.5, kcalK: 110 } })), 731);
  assert.equal(L.DEF.pullaG, undefined); // kiinteä 50 g poistettu
});

test('aterian kcal: kuivaruoka grammoista, raakaruoka kpl × kpl_paino_g', () => {
  const c = L.cfgOf({ cfg: { kibFood: BRIT, plan: [{ type: 'kuiva', unit: 'g', g: 87 }, { type: 'raaka', n: 11, food: SM }] } });
  const sl = L.slotsOf(c);
  assert.deepEqual(sl.map(s => [s.g, s.kcal]), [[87, 317], [165, 310]]);
  assert.equal(sl[1].food.id, SM);
});

test('pullan paino: ruoasta, puuttuessa käyttäjän tallentama arvo', () => {
  const p = { type: 'raaka', n: 2, food: MUSH };
  assert.equal(L.kplGOf(L.cfgOf({}), L.foodById(SM)), 15);
  assert.ok(L.needsKplG(L.cfgOf({}), p));
  const c = L.cfgOf({ cfg: { kplG: { [MUSH]: 25 } } });
  assert.ok(!L.needsKplG(c, p));
  assert.equal(L.slotGOf(c, p), 50);
  assert.equal(L.slotKcalOf(c, p), 87.5);
});

test('kirjauksen kcal: raaka, seka ja tallennettu arvo; päivän summa', () => {
  const c = L.cfgOf({ cfg: { kibFood: BRIT } });
  assert.equal(L.feedKcal(c, { g: 150, raw: 10, food: SM }), 282);
  assert.equal(L.feedKcal(c, { g: 190, raw: 10, kib: 40, food: SM, kibFood: BRIT }), Math.round(282 + 145.6));
  assert.equal(L.feedKcal(c, { g: 80, kibFood: BRIT }), 291);
  assert.equal(L.feedKcal(c, { g: 80, kcal: 300 }), 300);
  const st = { cfg: { ...c, setupDone: true }, feeds: [{ t: at('2026-11-16', '07:40'), g: 80, kibFood: BRIT }, { t: at('2026-11-16', '17:10'), g: 150, raw: 10, food: SM }] };
  assert.equal(L.kcalToday(st, at('2026-11-16', '18:00')), 291 + 282);
});

test('energiaosuus: kalkkunan jauheliha yli 15 % → varoitus', () => {
  const now = at('2026-11-16', '18:00');
  const st = { cfg: { weightKg: 12.5, setupDone: true }, feeds: [{ t: at('2026-11-16', '12:00'), g: 50, rawg: true, food: JAUHE }] };
  assert.deepEqual(L.shareWarnings(st, now), []); // 75 kcal = 12 %
  st.feeds[0].g = 100; // 150 kcal = 24 %
  const w = L.shareWarnings(st, now);
  assert.equal(w.length, 1);
  assert.equal(w[0].food.id, JAUHE);
  assert.equal(Math.round(w[0].share * 100), 24);
  assert.equal(w[0].maxG, 63);
  // grammoina kirjattu raakaruoka ei vähennä pullavarastoa eikä kuivaruokasäkkiä
  assert.equal(L.kibGOfF(st.feeds[0]), 0);
  assert.equal(L.rawState({ ...st, rawBase: { freezer: 10, fridge: 2, t: 0 } }, now).fr, 2);
});

test('nappulapäivä: pullat korvataan energialtaan vastaavalla kuivaruoalla eikä huomiseksi sulateta', () => {
  const c = { ...cfg, kibFood: BRIT, plan: [{ type: 'kuiva', unit: 'g', g: 80 }, { type: 'raaka', n: 2, food: SM }] };
  const st = base({ cfg: c, rawBase: { freezer: 20, fridge: 0, t: 0 } });
  const now = at('2026-11-16', '17:30');
  assert.equal(L.rawNeed(st, now), 4);
  st.cfg = { ...c, dayTypes: { '2026-11-17': 'kuiva' } };
  assert.equal(L.rawNeed(st, now), 2);
  st.cfg.dayTypes['2026-11-16'] = 'kuiva';
  assert.equal(L.rawNeed(st, now), 0);
  const sl = L.slotsFor(L.cfgOf(st), now);
  assert.equal(sl[1].p.type, 'kuiva');
  assert.ok(sl[1].swapped);
  assert.equal(sl[1].g, Math.round(30 * 1.88 / 364 * 100)); // 2 × 15 g × 188 kcal → kuivaruokana
  assert.equal(L.reminders(st, now).filter(r => r.key.startsWith('thaw')).length, 0);
  assert.deepEqual(Object.keys(L.pruneDayTypes({ '2026-10-01': 'kuiva', '2026-11-15': 'kuiva' }, now)), ['2026-11-15']);
});

test('seka-ateria: pullat + nappula samalla aterialla', () => {
  const c = { ...cfg, kibFood: BRIT, plan: [{ type: 'kuiva', unit: 'dl', dl: 2 }, { type: 'seka', n: 2, food: SM, unit: 'g', g: 40 }] };
  const sl = L.slotsOf(L.cfgOf({ cfg: c }));
  assert.equal(sl[1].g, 70);
  assert.equal(sl[1].kcal, Math.round(30 * 1.88 + 40 * 3.64));
  assert.ok(L.hasRawC(c) && L.hasKibC(c));
  assert.equal(L.rawPerDayC(c), 2);
  assert.equal(L.kibPerDayC(c), 120);
  const f = { t: at('2026-11-16', '17:10'), g: 70, raw: 2, kib: 40, food: SM, slot: 1 };
  const st = base({ cfg: { ...c, setupDone: true }, base: { g: 5000, t: 0 }, rawBase: { freezer: 20, fridge: 4, t: 0 }, feeds: [f] });
  assert.equal(L.stockG(st), 4960);
  assert.equal(L.rawState(st, at('2026-11-16', '18:00')).fr, 2);
});

test('ravintoarvot vs. FEDIAF per 1000 kcal', () => {
  const fed = DB.fediaf_min_per_1000kcal;
  const j = Object.fromEntries(L.nutrientCheck(L.foodById(JAUHE), fed).map(r => [r.key, r.ok]));
  assert.equal(j.kalsium_pct, false);
  assert.equal(j.ca_p, false);
  assert.equal(j.proteiini_pct, true);
  const b = Object.fromEntries(L.nutrientCheck(L.foodById(BRIT), fed).map(r => [r.key, r.ok]));
  assert.ok(b.proteiini_pct && b.kalsium_pct && b.ca_p);
  assert.equal(Math.round(L.per1000(L.foodById(SM), 'proteiini_pct')), 91);
});

test('lihapullavarasto ruoittain: vanha muoto oletusruoalle, merkinnät ruoan mukaan', () => {
  const c = { ...cfg, plan: [{ type: 'kuiva', g: 80 }, { type: 'raaka', n: 12, food: SM }] };
  const t0 = at('2026-11-16', '08:00'), now = at('2026-11-16', '12:00');
  const st = base({ cfg: c, rawBase: { freezer: 60, fridge: 12, t: t0 }, rawlog: [
    { t: t0 + 1, kind: 'add', n: 10, food: 'smaak-kana-urheilu' }, { t: t0 + 2, kind: 'thaw', n: 2, food: 'smaak-kana-urheilu' },
    { t: t0 + 3, kind: 'thaw', n: 12 }] });
  const rs = L.rawState(st, now);
  assert.equal(rs.def, SM);
  assert.deepEqual([rs.foods[SM].fz, rs.foods[SM].fr], [48, 24]);
  assert.deepEqual([rs.foods['smaak-kana-urheilu'].fz, rs.foods['smaak-kana-urheilu'].fr], [8, 2]);
  assert.deepEqual([rs.fz, rs.fr], [56, 26]);
  assert.deepEqual(L.rawNeedBy(st, now), {}); // 12 + 12 tarvitaan, jääkaapissa 24
  const st2 = base({ cfg: c, rawBase: { byFood: { [SM]: { fz: 30, fr: 5 } }, t: t0 } });
  assert.deepEqual(L.rawNeedBy(st2, now), { [SM]: 19 });
  assert.equal(L.rawNeed(st2, now), 19);
  assert.equal(L.rawPerDayOf(c, SM), 12);
});

test('ulkoilu ja kakat: viimeksi, tänään ja loppupäivän arvio', () => {
  const now = at('2026-11-16', '12:00');
  const st = base({ cfg: { ...cfg, walkMin: 100 }, notes: [
    { t: at('2026-11-16', '07:30'), kind: 'walk', min: 30, km: 1.5 }, { t: at('2026-11-16', '07:30'), kind: 'poop' },
    { t: at('2026-11-15', '20:00'), kind: 'walk', min: 60 }, { t: at('2026-11-16', '09:00'), text: 'muistiinpano' }] });
  const a = L.activity(st, now);
  assert.equal(a.lastPoop.t, at('2026-11-16', '07:30'));
  assert.deepEqual([a.poopsToday, a.walksToday, a.minToday, a.kmToday, a.target, a.left, a.walksLeft, a.perWalk], [1, 1, 30, 1.5, 100, 70, 2, 35]);
  const late = L.activity(st, at('2026-11-16', '20:30'));
  assert.deepEqual([late.walksLeft, late.perWalk], [1, 70]);
});

test('mergeFoods: muokkaus, oma ruoka ja piilotus; ruoat.json ennallaan', () => {
  const before = JSON.stringify(DB.ruoat);
  const m = L.mergeFoods(DB.ruoat, [
    { id: BRIT, kcal_100g: 370 },
    { id: MUSH, kpl_paino_g: 28 },
    { id: JAUHE, hidden: true },
    { id: 'oma-1', custom: true, nimi: 'Oma pulla', tyyppi: 'raaka', yksikko: 'kpl', kcal_100g: 200, kpl_paino_g: 20, taysravinto: true }]);
  assert.equal(JSON.stringify(DB.ruoat), before);
  assert.equal(m.length, DB.ruoat.length); // −1 piilotettu, +1 oma
  const brit = m.find(f => f.id === BRIT), mush = m.find(f => f.id === MUSH);
  assert.equal(brit.kcal_100g, 370); assert.equal(brit.muokattu, true);
  assert.equal(mush.kpl_paino_g, 28); assert.ok(!mush.arvioita.includes('kpl_paino_g')); assert.ok(mush.arvioita.includes('rasva_pct'));
  assert.ok(!m.find(f => f.id === JAUHE));
  assert.equal(m.find(f => f.id === 'oma-1').oma, true);
  L.useFoods(m);
  assert.equal(L.kplGOf({}, L.foodById(MUSH)), 28);
  L.useFoods(DB.ruoat);
});
