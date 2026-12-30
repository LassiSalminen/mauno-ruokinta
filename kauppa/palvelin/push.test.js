import test from 'node:test'; import assert from 'node:assert'; import http from 'node:http';
import { generateKeyPairSync, createVerify } from 'node:crypto'; import { notify, events } from './src/push.js';
test('push lähtee muille allekirjoitettuna, ja vanhentunut laitetunnus unohtuu', async () => {
  const { publicKey, privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 }), got = [], sql = [];
  const srv = http.createServer((q, r) => { let b = ''; q.on('data', x => b += x).on('end', () => { got.push({ url: q.url, auth: q.headers.authorization, b }); if (q.url === '/token') return r.end('{"access_token":"T","expires_in":3600}'); r.statusCode = b.includes('vanha') ? 404 : 200; r.end('{}'); }); });
  await new Promise(r => srv.listen(0, r)); const U = `http://127.0.0.1:${srv.address().port}`;
  const env = { FCM_URL: U, FCM_KEY: JSON.stringify({ project_id: 'p', client_email: 'a@b', token_uri: `${U}/token`, private_key: privateKey.export({ type: 'pkcs8', format: 'pem' }) }), DB: { prepare: q => ({ bind: (...a) => ({ all: async () => ({ results: [{ id: 'b', push: 'uusi' }, { id: 'c', push: 'vanha' }] }), run: async () => sql.push([q, a]) }) }) } };
  await notify(env, { id: 'a', family: 'f', name: 'Lassi' }, [{ type: 'feed', day: '2026-11-16', slot: '0', at: '1', g: '85' }]); srv.close();
  const jwt = new URLSearchParams(got[0].b).get('assertion').split('.'); assert.ok(createVerify('RSA-SHA256').update(`${jwt[0]}.${jwt[1]}`).verify(publicKey, jwt[2], 'base64url'));
  const m = got.filter(x => x.url.startsWith('/v1/projects/p/')); assert.equal(m.length, 2); assert.equal(m[0].auth, 'Bearer T'); assert.equal(JSON.parse(m[0].b).message.data.name, 'Lassi'); assert.equal(sql.length, 1); assert.equal(sql[0][1][1], 'vanha');
});
test('ilmoitus vain uusista ja perutuista, ei muokkauksista, hylätyistä eikä vanhoista', () => {
  const now = 1e12, f = (t = now) => JSON.stringify({ t, slot: 0, day: 'd', g: 1 }), ok = { meta: { changes: 1 } }, no = { meta: { changes: 0 } }, x = (key, json) => ({ key, json });
  const e = events([x('f:1', f()), x('f:2', f()), x('f:3', null), x('f:4', f()), x('f:5', f(now - 9e7)), x('dog', '{}')], [ok, ok, ok, no, ok, ok], [x('f:2', f()), x('f:3', f())], now); assert.deepEqual(e.map(v => v.type), ['feed', 'undo']);
  assert.equal(events([x('f:9', JSON.stringify({ t: now, slot: null, day: 'd', g: 50, cups: 0.5 }))], [ok], [], now)[0].cups, '0.5'); assert.equal('cups' in e[0], false);
  const m = events([x('kissa1/f:1', f()), x('kissa1/dog', '{}'), x('f:1', f())], [ok, ok, ok], [], now); assert.deepEqual(m.map(v => v.pet), ['kissa1', '0']);
});
test('hoidon merkinnästä kerrotaan kerran, eikä lääkkeen nimeä lähetetä', () => {
  const now = 1e12, ok = { meta: { changes: 1 } }, c = (last, o) => JSON.stringify({ id: 'aaaa', kind: 'laake', name: 'Salainen', time: '09:00', ...(last && { last: { t: last } }), ...o }), e = (json, was) => events([{ key: 'kissa1/c:aaaa', json }], [ok], was ? [{ key: 'kissa1/c:aaaa', json: was }] : [], now);
  assert.deepEqual(e(c(now), c()), [{ type: 'care', pet: 'kissa1', id: 'aaaa', kind: 'laake', time: '09:00', at: String(now) }]); assert.equal(e(c(now, { time: '10:00' }), c(now)).length, 0); assert.equal(e(c()).length, 0); assert.equal(e(null, c(now)).length, 0); assert.equal(e(c(now - 9e7), c()).length, 0);
});
