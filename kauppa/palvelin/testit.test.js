// Ajaa palvelinta oikeassa workerd-ympäristössä: node --test testit.test.js (palvelin käynnissä portissa 8797)
import test from 'node:test'; import assert from 'node:assert';
const U = process.env.MAUNO || 'http://127.0.0.1:8797';
const call = async (n, b, t) => { const r = await fetch(`${U}/api/${n}`, { method: 'POST', headers: t ? { authorization: `Bearer ${t}` } : {}, body: JSON.stringify(b ?? {}) }); return { s: r.status, ...(await r.json()) }; };
const x = (key, v, base = 0) => ({ key, json: v === null ? null : JSON.stringify(v), base });
test('perhe, kutsu, yhteinen ateria, poistuminen', async () => {
  const a = await call('perhe', { name: ' Lassi ' }); assert.equal(a.s, 200);
  let r = await call('sync', { since: 0, push: [x('dog', { name: 'Mauno' })] }, a.token); assert.equal(r.rev, 1);
  const { code } = await call('kutsu', {}, a.token), b = await call('liity', { code, name: 'Annika' }); assert.equal(b.s, 200);
  assert.equal((await call('liity', { code, name: 'Kolmas' })).s, 404, 'kutsu toimii vain kerran');
  assert.match(await (await fetch(`${U}/k/${code}`)).text(), new RegExp(`koira://k/${code}`));
  // Molemmat kirjaavat saman aterian täsmälleen yhtä aikaa
  const k = 'f:2026-11-16:0', [p, q] = await Promise.all([call('sync', { since: 1, push: [x(k, { g: 1 })] }, a.token), call('sync', { since: 1, push: [x(k, { g: 2 })] }, b.token)]);
  assert.equal(p.items.find(i => i.key === k).json, q.items.find(i => i.key === k).json);
  r = await call('sync', { since: 0 }, b.token); assert.equal(r.items.length, 2); assert.deepEqual(r.members.map(m => m.name).sort(), ['Annika', 'Lassi']);
  const cur = r.items.find(i => i.key === k);
  r = await call('sync', { since: r.rev, push: [x(k, null, 0)] }, b.token); assert.equal(r.items[0].json, cur.json, 'vanhentunut poisto hylätään');
  r = await call('sync', { since: r.rev, push: [x(k, null, cur.rev)] }, b.token); assert.equal(r.items[0].json, null);
  r = await call('sync', { since: r.rev, push: [x(k, { g: 3 })] }, b.token); assert.equal(r.items[0].json, '{"g":3}'); assert.equal(r.items[0].by, b.me);
  // Toinen perhe ei näe eikä voi poistaa
  const c = await call('perhe', { name: 'Muu' }); assert.equal((await call('sync', { since: 0 }, c.token)).items.length, 0); await call('poistu', { id: a.me }, c.token); assert.equal((await call('sync', {}, a.token)).s, 200);
  await call('poistu', { id: b.me }, a.token); assert.equal((await call('sync', {}, b.token)).s, 401);
  const inv = await call('kutsu', {}, a.token); await call('poistu', {}, a.token); assert.equal((await call('sync', {}, a.token)).s, 401); assert.equal((await call('liity', { code: inv.code, name: 'X' })).s, 404, 'tyhjän perheen kutsu ei toimi');
});
test('huonot pyynnöt hylätään', async () => {
  assert.equal((await call('sync', {})).s, 401); assert.equal((await call('perhe', { name: ' ' })).s, 400); assert.equal((await call('constructor', {})).s, 404); assert.equal((await call('liity', { code: 'x'.repeat(20), name: 'A' })).s, 404);
  const a = await call('perhe', { name: 'A' }); for (const p of [[{ key: 'paha', json: '1', base: 0 }], [{ key: 'dog', json: '{', base: 0 }], [{ key: 'dog', json: '"' + 'a'.repeat(3000) + '"', base: 0 }], [null]]) assert.equal((await call('sync', { push: p }, a.token)).s, 400);
  assert.equal((await fetch(`${U}/tietosuoja`)).status, 200); await call('poistu', {}, a.token);
});
test('usea lemmikki: omat avaimet, poistettu lemmikki ei palaa vanhalla versiolla, kirjaus voi palata', async () => {
  const a = await call('perhe', { name: 'A' }); let r = await call('sync', { push: [x('dog', { name: 'M' }), x('kissa1/dog', { name: 'K' }), x('kissa1/f:2026-11-16:0', { g: 1 }), x('f:2026-11-16:0', { g: 2 })] }, a.token); assert.equal(r.items.length, 4);
  const v = r.rev; r = await call('sync', { since: v, push: [x('kissa1/dog', null, v), x('kissa1/f:2026-11-16:0', null, v)] }, a.token); assert.equal(r.items.length, 2);
  r = await call('sync', { since: r.rev, push: [x('kissa1/dog', { name: 'K' }, v), x('kissa1/f:2026-11-16:0', { g: 3 }, v)] }, a.token); assert.deepEqual(r.items.map(i => [i.key, i.json]).sort(), [['kissa1/dog', null], ['kissa1/f:2026-11-16:0', '{"g":3}']]);
  for (const key of ['K/dog', 'a/b/dog', '../dog', 'kissa1/paha']) assert.equal((await call('sync', { push: [x(key, 1)] }, a.token)).s, 400); await call('poistu', {}, a.token);
});
