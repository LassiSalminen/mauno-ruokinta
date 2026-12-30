process.env.TZ = 'Europe/Helsinki';
const test = require('node:test'), assert = require('node:assert'), Y = require('../www/sync.js'), L = require('../www/logic.js');
const NOW = new Date('2026-11-16T12:00:00+02:00').getTime();
const pet = o => ({ id: '0', dog: { name: 'Mauno', kg: 12.5, photo: 'data:oma' }, food: { type: 'kuiva' }, meals: [{ time: '07:30', g: 85 }], stock: { g: 5000, t: NOW - 100 * L.DAY }, warnDays: 7, feeds: [], ...o });
const base = (o, more = []) => ({ pets: [pet(o), ...more], fam: { me: 'a', rev: 0, seen: {}, members: [] }, ready: true });
const f = (id, g) => ({ id, slot: 0, g, c: NOW, t: NOW, day: '2026-11-16' });
/** Pieni palvelimen malli samoilla säännöillä kuin palvelin/src/index.js */
function server() { const items = {}; let rev = 0; return (s, by, sent = Y.diff(s)) => { if (sent.length) rev++; for (const x of sent) { const o = items[x.key]; if (!o || o.rev === x.base || (o.json === null && x.json !== null && /(^|\/)f:/.test(x.key))) items[x.key] = { key: x.key, json: x.json, rev, by: o?.json != null ? o.by : by }; }
  return Y.merge(s, sent, { rev, members: [], items: Object.values(items).filter(i => i.rev > s.fam.rev || sent.some(x => x.key === i.key)) }); }; }
test('samaa ateriaa ei synny kahdesti: ensimmäinen jää voimaan ja toinen saa tiedon', () => {
  const go = server(), a = base(), b = base(); go(a, 'a'); go(b, 'b');
  a.pets[0].feeds.push(f('2026-11-16:0', 85)); b.pets[0].feeds.push(f('2026-11-16:0', 90)); assert.equal(go(a, 'a').length, 0);
  const lost = go(b, 'b'); assert.equal(lost[0].by, 'a'); assert.equal(b.pets[0].feeds.length, 1); assert.equal(b.pets[0].feeds[0].g, 85); assert.deepEqual(Y.diff(b), []);
});
test('kumoaminen, uusi kirjaus ja muokkaus kulkevat; muokkaus ei vaihda antajaa', () => {
  const go = server(), a = base(), b = base(); a.pets[0].feeds.push(f('2026-11-16:0', 85)); go(a, 'a'); go(b, 'b'); assert.equal(b.pets[0].feeds[0].by, 'a');
  b.pets[0].feeds[0].g = 60; go(b, 'b'); go(a, 'a'); assert.equal(a.pets[0].feeds[0].g, 60); assert.equal(a.pets[0].feeds[0].by, 'a');
  a.pets[0].feeds = []; go(a, 'a'); go(b, 'b'); assert.equal(b.pets[0].feeds.length, 0); b.pets[0].feeds.push(f('2026-11-16:0', 85)); go(b, 'b'); go(a, 'a'); assert.equal(a.pets[0].feeds[0].by, 'b');
});
test('lähetyksen aikana tehty muutos ei katoa', () => {
  const go = server(), a = base(); go(a, 'a'); a.pets[0].feeds.push(f('x', 10)); const sent = Y.diff(a); a.pets[0].feeds[0].g = 20; go(a, 'a', sent); assert.equal(a.pets[0].feeds[0].g, 20); go(a, 'a'); assert.deepEqual(Y.diff(a), []);
});
test('kuva jää omaan puhelimeen', () => { const go = server(), a = base(), b = base({ dog: { name: '', photo: 'data:toinen' } }); assert.ok(!JSON.stringify(Y.diff(a)).includes('data:')); go(a, 'a'); b.ready = false; b.fam.rev = 0; Y.merge(b, [], { rev: 1, members: [], items: Y.diff(a).concat([{ key: 'dog', json: '{"name":"Mauno","kg":13}', rev: 1, by: 'a' }]) }); assert.equal(b.pets[0].dog.photo, 'data:toinen'); assert.equal(b.pets[0].dog.kg, 13); });
test('vanhojen siivous ei lähetä poistoja eikä muuta ruokamäärää', () => {
  const go = server(), old = NOW - 90 * L.DAY; let a = base({ feeds: [{ id: 'v', slot: null, g: 500, c: old, t: old, day: L.ymd(old) }] }); go(a, 'a'); const g = L.stock(a.pets[0], NOW).g; a = L.prune(a, NOW);
  assert.equal(a.pets[0].feeds.length, 0); assert.equal(L.stock(a.pets[0], NOW).g, g); assert.deepEqual(Y.diff(a), []);
});

const cat = (id = 'kissa1') => pet({ id, dog: { name: 'Misu', kind: 'kissa', kg: 4, o: 5 } });
test('toinen lemmikki kulkee perheelle, ja ensimmäinen käyttää entisiä avaimia', () => {
  const go = server(), a = base({}, [cat()]), b = { pets: [], fam: { me: 'b', rev: 0, seen: {}, members: [] }, ready: false }; assert.ok(Y.diff(a).some(x => x.key === 'dog') && Y.diff(a).some(x => x.key === 'kissa1/dog'));
  a.pets[1].feeds.push(f('2026-11-16:0', 40)); go(a, 'a'); go(b, 'b'); b.ready = true; assert.deepEqual(b.pets.map(p => p.dog.name), ['Mauno', 'Misu']); assert.equal(b.pets[1].feeds[0].g, 40); assert.equal(b.pets[0].feeds.length, 0); assert.deepEqual(Y.diff(b), []);
  // Sama ateria eri lemmikeille ei sekoitu
  b.pets[0].feeds.push(f('2026-11-16:0', 85)); go(b, 'b'); go(a, 'a'); assert.equal(a.pets[0].feeds[0].g, 85); assert.equal(a.pets[1].feeds[0].g, 40);
});
test('poistettu lemmikki poistuu kaikilta, vaikka toinen muuttaisi sitä samaan aikaan', () => {
  for (const id of ['kissa1', '0']) for (const first of ['poisto', 'muutos']) {
    const go = server(), a = base({}, [cat()]); go(a, 'a'); const b = JSON.parse(JSON.stringify(a)), p = b.pets.find(x => x.id === id); p.dog.kg = 5; p.feeds.push(f('2026-11-16:0', 40)); a.pets = a.pets.filter(x => x.id !== id);
    const A = () => go(a, 'a'), B = () => go(b, 'b'); for (const x of first === 'poisto' ? [A, B] : [B, A]) x(); for (let i = 0; i < 4; i++) { A(); B(); }
    for (const s of [a, b]) { assert.equal(s.pets.length, 1, `${id} ${first}`); assert.notEqual(s.pets[0].id, id); assert.deepEqual(Y.diff(s), []); }
  }
});
test('lähetyksen aikana poistettu lemmikki ei palaa', () => { const go = server(), a = base({}, [cat()]); go(a, 'a'); a.pets[1].dog.kg = 5; const sent = Y.diff(a); a.pets.pop(); go(a, 'a', sent); assert.equal(a.pets.length, 1); go(a, 'a'); assert.deepEqual(Y.diff(a), []); assert.equal(a.pets.length, 1); });

test('hoitomuistutus kulkee ja poistuu; lapsen puhelin lähettää vain ateriat', () => {
  const go = server(), a = base(), b = base(), c = { id: 'aaaa', kind: 'laake', name: 'X', next: '2026-11-16', time: '09:00', every: '1d' }; go(a, 'a'); go(b, 'b'); a.pets[0].care = [c]; go(a, 'a'); go(b, 'b'); assert.deepEqual(b.pets[0].care, [c]); assert.deepEqual(Y.diff(b), []);
  b.pets[0].care = [L.careDone(c, NOW, 'b')]; go(b, 'b'); go(a, 'a'); assert.equal(a.pets[0].care[0].next, '2026-11-17'); a.pets[0].care = []; go(a, 'a'); go(b, 'b'); assert.equal(b.pets[0].care.length, 0);
  b.fam.child = true; b.pets[0].dog.kg = 99; b.pets[0].meals = []; b.pets[0].feeds.push(f('2026-11-16:0', 85)); assert.deepEqual(Y.diff(b).map(x => x.key), ['f:2026-11-16:0']);
});
