process.env.TZ = 'Europe/Helsinki';
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../../src/logic.js');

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

test('energia: 180 g raakaruokaa ei ole sama kuin 180 g kuivaruokaa', () => {
  const c = L.cfgOf({ cfg: { kcalKib: 360, kcalRaw: 180, kcalWet: 90 } });
  assert.equal(L.feedEq(c, { g: 180 }), 180);
  assert.equal(L.feedEq(c, { g: 180, raw: 4 }), 90);
  assert.equal(L.feedEq(c, { g: 400, wet: true, cans: 1 }), 100);
  const st = { cfg: { ...c, setupDone: true }, feeds: [{ t: at('2026-11-16', '07:40'), g: 80, slot: 0 }, { t: at('2026-11-16', '17:10'), g: 100, raw: 2, slot: 1 }] };
  assert.equal(L.foodToday(st, at('2026-11-16', '18:00')), 130);
  assert.equal(L.kcalToday(st, at('2026-11-16', '18:00')), 468);
});

test('nappulapäivä: lihapullat korvataan kuivaruoalla eikä huomiseksi sulateta', () => {
  const st = base({ rawBase: { freezer: 20, fridge: 0, t: 0 } });
  const now = at('2026-11-16', '17:30');
  assert.equal(L.rawNeed(st, now), 4); // tänään 2 + huomenna 2
  st.cfg = { ...st.cfg, dayTypes: { '2026-11-17': 'kuiva' } };
  assert.equal(L.rawNeed(st, now), 2); // huominen on nappulapäivä
  st.cfg.dayTypes['2026-11-16'] = 'kuiva';
  assert.equal(L.rawNeed(st, now), 0);
  const sl = L.slotsFor(L.cfgOf(st), now);
  assert.equal(sl[1].p.type, 'kuiva');
  assert.ok(sl[1].swapped);
  assert.equal(sl[1].g, Math.round(100 * 160 / 370));
  assert.equal(L.reminders(st, now).filter(r => r.key.startsWith('thaw')).length, 0);
  assert.deepEqual(Object.keys(L.pruneDayTypes({ '2026-10-01': 'kuiva', '2026-11-15': 'kuiva' }, now)), ['2026-11-15']);
});

test('seka-ateria: lihapullat + nappula samalla aterialla', () => {
  const c = { ...cfg, kcalKib: 370, kcalRaw: 160, plan: [{ type: 'kuiva', unit: 'dl', dl: 2 }, { type: 'seka', n: 2, unit: 'g', g: 40 }] };
  const sl = L.slotsOf(L.cfgOf({ cfg: c }));
  assert.equal(sl[1].g, 140);
  assert.equal(sl[1].eq, Math.round(100 * 160 / 370 + 40));
  assert.ok(L.hasRawC(c) && L.hasKibC(c));
  assert.equal(L.rawPerDayC(c), 2);
  assert.equal(L.kibPerDayC(c), 120);
  const f = { t: at('2026-11-16', '17:10'), g: 140, raw: 2, kib: 40, slot: 1 };
  const st = base({ cfg: { ...c, setupDone: true }, base: { g: 5000, t: 0 }, rawBase: { freezer: 20, fridge: 4, t: 0 }, feeds: [f] });
  assert.equal(L.stockG(st), 4960);
  assert.equal(L.rawState(st, at('2026-11-16', '18:00')).fr, 2);
  assert.equal(L.foodToday(st, at('2026-11-16', '18:00')), Math.round(100 * 160 / 370 + 40));
  // nappulapäivänä seka-ateria muuttuu kokonaan kuivaruoaksi
  const kib = L.slotsFor({ ...c, dayTypes: { '2026-11-16': 'kuiva' } }, at('2026-11-16', '12:00'))[1];
  assert.equal(kib.p.type, 'kuiva');
  assert.ok(Math.abs(kib.g - sl[1].eq) <= 2); // desilitroiksi pyöristettynä (aamun yksikkö dl)
});

test('ruokatietokanta: taulukon luku, suositus ja energia ravintotiedoista', () => {
  const t = L.parseTable('5 kg: 90–110\n10 kg: 150-180\n15kg 200 - 240\n20,5: 260');
  assert.deepEqual(t.map(r => r.kg), [5, 10, 15, 20.5]);
  assert.deepEqual(L.recommend({ table: t }, 13), { min: 180, max: 216 });
  assert.equal(L.recommend({ table: [] }, 13), null);
  assert.equal(L.kcalFromAnalysis({ protein: 25, fat: 14, moisture: 10, ash: 8.5, fiber: 3 }), 345); // Brit Care Sensitive
  assert.equal(L.tableText([{ kg: 10, min: 150, max: 180 }]), '10 kg: 150–180');
});
