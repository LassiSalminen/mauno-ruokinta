/* Push Androidille Firebasen kautta (FCM HTTP v1). Salaisuus FCM_KEY = palvelutilin avain JSON-tekstinä.
   Ilman salaisuutta push on pois päältä ja muu toimii normaalisti. */
const b64 = b => btoa(typeof b === 'string' ? b : String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '');
let cached = null;
async function access(key, now = Math.floor(Date.now() / 1000)) {
  if (cached?.mail === key.client_email && cached.until > now) return cached.token;
  const der = Uint8Array.from(atob(key.private_key.replace(/-----[^-]+-----|\s/g, '')), c => c.charCodeAt(0));
  const k = await crypto.subtle.importKey('pkcs8', der, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
  const body = `${b64(JSON.stringify({ alg: 'RS256', typ: 'JWT' }))}.${b64(JSON.stringify({ iss: key.client_email, scope: 'https://www.googleapis.com/auth/firebase.messaging', aud: key.token_uri, iat: now, exp: now + 3600 }))}`;
  const jwt = `${body}.${b64(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', k, new TextEncoder().encode(body)))}`;
  const r = await fetch(key.token_uri, { method: 'POST', body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: jwt }) });
  if (!r.ok) throw new Error(`Google-tunnus ${r.status}`);
  const d = await r.json(); cached = { mail: key.client_email, token: d.access_token, until: now + d.expires_in - 120 }; return cached.token;
}
/** Kertoo muille perheenjäsenille uudet ja perutut kirjaukset. Vanhentunut laitetunnus unohdetaan. */
export async function notify(env, me, events) {
  if (!env.FCM_KEY || !events.length) return;
  const db = env.DB, to = (await db.prepare('SELECT id, push FROM members WHERE family = ? AND gone = 0 AND id <> ? AND push IS NOT NULL').bind(me.family, me.id).all()).results;
  if (!to.length) return;
  const key = JSON.parse(env.FCM_KEY), token = await access(key), base = env.FCM_URL || 'https://fcm.googleapis.com';
  await Promise.all(to.flatMap(m => events.map(async data => {
    const r = await fetch(`${base}/v1/projects/${key.project_id}/messages:send`, { method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: JSON.stringify({ message: { token: m.push, android: { priority: 'high', ttl: '7200s' }, data: { ...data, name: me.name } } }) });
    if (r.status === 404) await db.prepare('UPDATE members SET push = NULL WHERE id = ? AND push = ?').bind(m.id, m.push).run(); else if (!r.ok) console.error('push', r.status, await r.text());
  })));
}
/** Vain tuoreista kirjauksista: verkottomuuden jälkeen saapuvat vanhat eivät soita puhelinta. */
export function events(push, results, before, now) {
  const old = new Map(before.map(x => [x.key, x.json])), out = [];
  push.forEach((x, i) => {
    const [, pet, part] = /^(?:([a-z0-9]+)\/)?(.*)$/.exec(x.key);
    if (!results[i].meta.changes) return;
    // Hoidosta kerrotaan vain laji. Lääkkeen nimeä ei lähetetä ilmoituspalveluun.
    if (part.startsWith('c:')) {
      const c = JSON.parse(x.json ?? 'null'), b = JSON.parse(old.get(x.key) ?? 'null');
      if (c?.last && c.last.t !== b?.last?.t && Math.abs(now - c.last.t) < 2 * 36e5) out.push({ type: 'care', pet: pet || '0', id: part.slice(2), kind: String(c.kind), time: String(c.time), at: String(c.last.t) });
      return;
    }
    if (!part.startsWith('f:')) return;
    const was = old.get(x.key) ?? null, f = JSON.parse(x.json ?? was ?? 'null');
    if (!f || !(Math.abs(now - f.t) < 2 * 36e5) || (was !== null) === (x.json !== null)) return;
    out.push({ type: x.json === null ? 'undo' : 'feed', pet: pet || '0', day: String(f.day), slot: String(f.slot ?? -1), at: String(f.t), g: String(f.g), ...(f.cups && { cups: String(f.cups) }) });
  });
  return out.slice(0, 5);
}
