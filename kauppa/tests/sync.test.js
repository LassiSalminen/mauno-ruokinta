process.env.TZ = 'Europe/Helsinki';
const test = require('node:test'), assert = require('node:assert'), Y = require('../www/sync.js'), L = require('../www/logic.js');
const NOW = new Date('2026-11-16T12:00:00+02:00').getTime();
const base = o => ({ dog: { name: 'Mauno', kg: 12.5, photo: 'data:oma' }, food: { type: 'kuiva' }, meals: [{ time: '07:30', g: 85 }], stock: { g: 5000, t: NOW - 100 * L.DAY }, warnDays: 7, feeds: [], fam: { me: 'a', rev: 0, seen: {}, members: [] }, ready: true, ...o });
const f = (id, g) => ({ id, slot: 0, g, c: NOW, t: NOW, day: '2026-11-16' });
/** Pieni palvelimen malli samoilla säännöillä kuin palvelin/src/index.js */
function server() { const items = {}; let rev = 0; return (s, by, sent = Y.diff(s)) => { if (sent.length) rev++; for (const x of sent) { const o = items[x.key]; if (!o || o.rev === x.base || (o.json === null && x.json !== null)) items[x.key] = { key: x.key, json: x.json, rev, by: o?.json != null ? o.by : by }; }
  return Y.merge(s, sent, { rev, members: [], items: Object.values(items).filter(i => i.rev > s.fam.rev || sent.some(x => x.key === i.key)) }); }; }
test('samaa ateriaa ei synny kahdesti: ensimmäinen jää voimaan ja toinen saa tiedon', () => {
  const go = server(), a = base(), b = base(); go(a, 'a'); go(b, 'b');
  a.feeds.push(f('2026-11-16:0', 85)); b.feeds.push(f('2026-11-16:0', 90)); assert.equal(go(a, 'a').length, 0);
  const lost = go(b, 'b'); assert.equal(lost[0].by, 'a'); assert.equal(b.feeds.length, 1); assert.equal(b.feeds[0].g, 85); assert.deepEqual(Y.diff(b), []);
});
test('kumoaminen, uusi kirjaus ja muokkaus kulkevat; muokkaus ei vaihda antajaa', () => {
  const go = server(), a = base(), b = base(); a.feeds.push(f('2026-11-16:0', 85)); go(a, 'a'); go(b, 'b'); assert.equal(b.feeds[0].by, 'a');
  b.feeds[0].g = 60; go(b, 'b'); go(a, 'a'); assert.equal(a.feeds[0].g, 60); assert.equal(a.feeds[0].by, 'a');
  a.feeds = []; go(a, 'a'); go(b, 'b'); assert.equal(b.feeds.length, 0); b.feeds.push(f('2026-11-16:0', 85)); go(b, 'b'); go(a, 'a'); assert.equal(a.feeds[0].by, 'b');
});
test('lähetyksen aikana tehty muutos ei katoa', () => {
  const go = server(), a = base(); go(a, 'a'); a.feeds.push(f('x', 10)); const sent = Y.diff(a); a.feeds[0].g = 20; go(a, 'a', sent); assert.equal(a.feeds[0].g, 20); go(a, 'a'); assert.deepEqual(Y.diff(a), []);
});
test('kuva jää omaan puhelimeen', () => { const go = server(), a = base(), b = base({ ready: false, dog: { name: '', photo: 'data:toinen' } }); assert.ok(!JSON.stringify(Y.diff(a)).includes('data:')); go(a, 'a'); b.fam.rev = 0; Y.merge(b, [], { rev: 1, members: [], items: Y.diff(a).concat([{ key: 'dog', json: '{"name":"Mauno","kg":13}', rev: 1, by: 'a' }]) }); assert.equal(b.dog.photo, 'data:toinen'); assert.equal(b.dog.kg, 13); });
test('vanhojen siivous ei lähetä poistoja eikä muuta ruokamäärää', () => {
  const go = server(), old = NOW - 90 * L.DAY; let a = base({ feeds: [{ id: 'v', slot: null, g: 500, c: old, t: old, day: L.ymd(old) }] }); go(a, 'a'); const g = L.stock(a, NOW).g; a = L.prune(a, NOW);
  assert.equal(a.feeds.length, 0); assert.equal(L.stock(a, NOW).g, g); assert.deepEqual(Y.diff(a), []);
});
