/* Nomps – perhejaon palvelin (Cloudflare Workers + D1).
   Perheen tiedot ovat avain–arvo-pareja, joilla on versionumero. Muutos hyväksytään vain, jos lähettäjä on nähnyt
   nykyisen version. Avaimen alussa voi olla lemmikin tunnus (<id>/dog). Aterian avain on f:<päivä>:<ateria>, joten kaksi puhelinta ei voi kirjata samaa ateriaa kahdesti. */
import { notify, events } from './push.js';
import { list, missing, admin } from './ruoat.js';
import tietosuoja from '../../tietosuoja.html';
import kayttoehdot from '../../www/kayttoehdot.html';
import tilausehdot from '../../www/tilausehdot.html';
const PAGES = { '/tietosuoja': tietosuoja, '/kayttoehdot': kayttoehdot, '/tilausehdot': tilausehdot };
const DAY = 864e5, INVITE_MS = 7 * DAY, KEEP_FEEDS = 400 * DAY, KEEP_FAMILY = 730 * DAY;
const KEY = /^(?:[a-z0-9]{4,12}\/)?(dog|food|meals|stock|warn|f:[\w:-]{1,40}|c:[a-z0-9]{4,20})$/, MAX_BODY = 256 * 1024, MAX_ITEMS = 500, MAX_JSON = 2000, MAX_MEMBERS = 20;
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'authorization, content-type', 'access-control-allow-methods': 'POST, OPTIONS', 'access-control-max-age': '86400' };
const json = (data, status = 200) => Response.json(data, { status, headers: { ...CORS, 'cache-control': 'no-store' } });
const fail = (status, error) => json({ error }, status);
const rnd = n => { const b = crypto.getRandomValues(new Uint8Array(n)); return btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, ''); };
const sha = async s => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].map(x => x.toString(16).padStart(2, '0')).join('');
const cleanName = v => typeof v === 'string' ? v.trim().slice(0, 30) : '';

/** Lapsen puhelin saa kirjata ja perua vain aterioita. */
const CHILD_KEY = /^(?:[a-z0-9]{4,12}\/)?f:\d{4}-\d\d-\d\d:\d$/;
async function addMember(db, family, name, child = 0) {
  const id = rnd(9), token = rnd(32);
  return { id, token, stmt: db.prepare('INSERT INTO members (id, family, token, name, child) VALUES (?, ?, ?, ?, ?)').bind(id, family, await sha(token), name, child) };
}
const changes = (db, family, since, keys) => db.prepare('SELECT key, json, rev, by FROM items WHERE family = ?1 AND (rev > ?2 OR key IN (SELECT value FROM json_each(?3))) ORDER BY rev').bind(family, since, JSON.stringify(keys));

const API = {
  /** Uusi perhe. Tiedot lähetetään heti perään sync-kutsulla. */
  async perhe(db, b) {
    const name = cleanName(b.name); if (!name) return fail(400, 'nimi');
    const family = rnd(12), m = await addMember(db, family, name);
    await db.batch([db.prepare('INSERT INTO families (id, seen) VALUES (?, ?)').bind(family, Date.now()), m.stmt]);
    return json({ token: m.token, me: m.id });
  },
  /** Liittyminen kutsulinkillä. Kutsu toimii viikon ja vain kerran. */
  async liity(db, b) {
    if (typeof b.code !== 'string' || b.code.length > 64) return fail(404, 'kutsu');
    const code = await sha(b.code), inv = await db.prepare('SELECT family, child, name FROM invites WHERE code = ? AND expires > ?').bind(code, Date.now()).first();
    if (!inv) return fail(404, 'kutsu');
    const name = inv.child ? inv.name : cleanName(b.name); if (!name) return fail(400, 'nimi');
    const n = await db.prepare('SELECT count(*) AS n FROM members WHERE family = ? AND gone = 0').bind(inv.family).first();
    if (n.n >= MAX_MEMBERS) return fail(409, 'taynna');
    const used = await db.prepare('DELETE FROM invites WHERE code = ? RETURNING family').bind(code).first();
    if (!used) return fail(404, 'kutsu');
    const m = await addMember(db, inv.family, name, inv.child); await m.stmt.run();
    return json({ token: m.token, me: m.id, name, child: !!inv.child });
  },
  /** Ruokaa ei löytynyt listalta. */
  async puuttuu(db, b) { const id = await missing(db, b); return id ? json({ id }) : fail(400, 'nimi'); },
  async kutsu(db, b, me) {
    if (me.child) return fail(403, 'lapsi');
    const child = b.child === true, name = child ? cleanName(b.name) : null; if (child && !name) return fail(400, 'nimi');
    const code = (child ? 'lapsi-' : '') + rnd(16); // alusta sovellus tietää, ettei lapselta kysytä mitään
    await db.prepare('INSERT INTO invites (code, family, expires, child, name) VALUES (?, ?, ?, ?, ?)').bind(await sha(code), me.family, Date.now() + INVITE_MS, child ? 1 : 0, name).run();
    return json({ code });
  },
  async sync(db, b, me, env, ctx) {
    const since = Number.isSafeInteger(b.since) && b.since >= 0 ? b.since : 0, all = Array.isArray(b.push) ? b.push : [];
    if (all.length > MAX_ITEMS) return fail(413, 'liikaa');
    for (const x of all) if (!x || !KEY.test(x.key) || !Number.isSafeInteger(x.base) || !(x.json === null || (typeof x.json === 'string' && x.json.length <= MAX_JSON && isJson(x.json)))) return fail(400, 'tieto');
    // Kielletyt muutokset jätetään tekemättä, ja vastaus palauttaa niiden oikean arvon.
    const push = me.child ? all.filter(x => CHILD_KEY.test(x.key)) : all;
    const now = Date.now(), rev = '(SELECT rev FROM families WHERE id = ?1)', st = [db.prepare('UPDATE families SET rev = rev + ?2, seen = ?3 WHERE id = ?1').bind(me.family, push.length ? 1 : 0, now)];
    // Hyväksytään, kun tietoa ei ole, lähettäjä on nähnyt nykyisen version tai poistettu kirjaus tehdään uudestaan.
    // `by` on kirjauksen tekijä: pelkkä muokkaus ei vaihda sitä.
    st.push(db.prepare("SELECT key, json FROM items WHERE family = ? AND key IN (SELECT value FROM json_each(?))").bind(me.family, JSON.stringify(push.map(x => x.key))));
    for (const x of push) st.push(db.prepare(`INSERT INTO items (family, key, json, rev, by, at) VALUES (?1, ?2, ?3, ${rev}, ?4, ?5)
      ON CONFLICT (family, key) DO UPDATE SET by = CASE WHEN items.json IS NULL THEN excluded.by ELSE items.by END, json = excluded.json, rev = excluded.rev, at = excluded.at
      WHERE (items.rev = ?6 AND (?7 = 0 OR items.by = ?4 OR items.json IS NULL)) OR (items.json IS NULL AND excluded.json IS NOT NULL AND (items.key LIKE 'f:%' OR items.key LIKE '%/f:%'))`).bind(me.family, x.key, x.json, me.id, now, x.base, me.child));
    st.push(changes(db, me.family, since, all.map(x => x.key)), db.prepare('SELECT id, name, gone, child FROM members WHERE family = ?').bind(me.family), db.prepare('SELECT rev FROM families WHERE id = ?').bind(me.family));
    const r = await db.batch(st), [items, members, fam] = r.slice(-3);
    if (push.length) ctx.waitUntil(notify(env, me, events(push, r.slice(2, 2 + push.length), r[1].results, now)).catch(e => console.error(e)));
    return json({ rev: fam.results[0].rev, items: items.results, members: members.results });
  },
  /** Puhelimen laitetunnus ilmoituksia varten. */
  async push(db, b, me) { const t = typeof b.token === 'string' && b.token.length < 1000 ? b.token : null; await db.prepare('UPDATE members SET push = ? WHERE id = ?').bind(t, me.id).run(); return json({ ok: true }); },
  /** Poistuminen, tai kadonneen puhelimen poistaminen perheestä. Kun viimeinen aikuinen lähtee, kaikki poistuu palvelimelta. */
  async poistu(db, b, me) {
    const id = typeof b.id === 'string' ? b.id : me.id; if (me.child && id !== me.id) return fail(403, 'lapsi');
    await db.prepare("UPDATE members SET gone = 1, push = NULL, token = 'x' || id WHERE id = ? AND family = ?").bind(id, me.family).run();
    const left = await db.prepare('SELECT 1 FROM members WHERE family = ? AND gone = 0 AND child = 0').bind(me.family).first();
    if (!left) await db.batch(wipe(db, me.family));
    return json({ ok: true });
  },
};
const isJson = s => { try { JSON.parse(s); return true; } catch { return false; } };
const wipe = (db, f) => ['items', 'invites', 'members'].map(t => db.prepare(`DELETE FROM ${t} WHERE family = ?`).bind(f)).concat(db.prepare('DELETE FROM families WHERE id = ?').bind(f));

const page = (title, body, script = '', lang = 'fi') => new Response(`<!DOCTYPE html><html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${title}</title>
<style>body{font:18px/1.6 system-ui,sans-serif;max-width:560px;margin:0 auto;padding:40px 20px;color:#2b2620;background:#e6e0d6}h1{line-height:1.2}a.b{display:block;text-align:center;background:#3a332b;color:#fff;text-decoration:none;font-weight:800;border-radius:14px;padding:16px;margin:24px 0}</style></head><body>${body}<p style="color:#5f574d;font-size:15px;margin-top:40px"><b>Nomps</b> by <b>Concentric</b></p>${script}</body></html>`,
  { headers: { 'content-type': 'text/html; charset=utf-8', 'referrer-policy': 'no-referrer', 'x-content-type-options': 'nosniff', 'x-frame-options': 'DENY' } });

/** Kutsusivu puhelimen kielellä: otsikko, tervetuloa, selitys, kohdat 1 ja 2, nappi, ohje kun nappi ei toimi (2), kopiointi (3), voimassaolo. */
const INVITE = {
  fi: ['Kutsu perheeseen', 'Tervetuloa mukaan', 'Näet Nomps-sovelluksesta, onko ruoka jo annettu ja kuka sen antoi.', 'Asenna Nomps tähän puhelimeen, jos sitä ei vielä ole.', 'Tule takaisin tälle sivulle ja paina nappia.', 'Avaa Nomps ja liity', 'Eikö nappi tee mitään?', 'Silloin Nomps ei ole vielä tässä puhelimessa. Asenna se ensin. Voit myös kopioida kutsun ja liittää sen Nompsissa kohtaan ”Sain kutsun perheeltä”.', 'Kopioi kutsu', 'Kopioitu', 'Kopioi osoite selaimen osoiteriviltä', 'Kutsu toimii viikon ja yhdelle puhelimelle.'],
  en: ['Family invitation', 'Welcome', 'Nomps shows whether the pet has been fed and who did it.', 'Install Nomps on this phone if you don’t have it yet.', 'Come back to this page and press the button.', 'Open Nomps and join', 'Nothing happens?', 'Nomps isn’t on this phone yet. Install it first. You can also copy the invitation and paste it in Nomps under “I got an invite from my family”.', 'Copy invitation', 'Copied', 'Copy the address from the browser’s address bar', 'The invitation works for one week and one phone.'],
  sv: ['Inbjudan till familjen', 'Välkommen', 'I Nomps ser du om djuret redan har fått mat och vem som gav den.', 'Installera Nomps på den här telefonen om du inte redan har appen.', 'Kom tillbaka till den här sidan och tryck på knappen.', 'Öppna Nomps och gå med', 'Händer ingenting?', 'Då finns Nomps inte på telefonen än. Installera appen först. Du kan också kopiera inbjudan och klistra in den i Nomps under ”Jag har fått en inbjudan”.', 'Kopiera inbjudan', 'Kopierad', 'Kopiera adressen från webbläsarens adressfält', 'Inbjudan gäller i en vecka och för en telefon.'],
  nb: ['Invitasjon til familien', 'Velkommen', 'I Nomps ser du om dyret allerede har fått mat, og hvem som ga den.', 'Installer Nomps på denne telefonen hvis du ikke har appen ennå.', 'Kom tilbake til denne siden og trykk på knappen.', 'Åpne Nomps og bli med', 'Skjer det ingenting?', 'Da er ikke Nomps på telefonen ennå. Installer appen først. Du kan også kopiere invitasjonen og lime den inn i Nomps under «Jeg har fått en invitasjon».', 'Kopier invitasjonen', 'Kopiert', 'Kopier adressen fra adressefeltet i nettleseren', 'Invitasjonen gjelder i én uke og for én telefon.'],
  da: ['Invitation til familien', 'Velkommen', 'I Nomps kan du se, om dyret allerede har fået mad, og hvem der gav den.', 'Installer Nomps på denne telefon, hvis du ikke har appen endnu.', 'Kom tilbage til denne side, og tryk på knappen.', 'Åbn Nomps, og vær med', 'Sker der ikke noget?', 'Så er Nomps ikke på telefonen endnu. Installer appen først. Du kan også kopiere invitationen og indsætte den i Nomps under “Jeg har fået en invitation”.', 'Kopiér invitationen', 'Kopieret', 'Kopiér adressen fra browserens adressefelt', 'Invitationen gælder i en uge og til én telefon.'],
};
const langOf = h => h.toLowerCase().split(',').map(x => x.trim().slice(0, 2)).map(x => x === 'no' || x === 'nn' ? 'nb' : x).find(x => Object.hasOwn(INVITE, x)) || (h ? 'en' : 'fi');
const invite = (code, header) => {
  const l = langOf(header), t = INVITE[l];
  return page(`${t[0]} – Nomps`, `<h1>${t[1]} 🐾</h1><p>${t[2]}</p><p><b>1.</b> ${t[3]}<br><b>2.</b> ${t[4]}</p><a class="b" href="com.maunoapp.koira://k/${code}">${t[5]}</a><p><b>${t[6]}</b> ${t[7]}</p><button id="c" style="font:inherit;font-weight:700;width:100%;min-height:52px;border:2px solid #d0c8bb;border-radius:14px;background:none;color:inherit">${t[8]}</button><p>${t[11]}</p>`, `<script>c.onclick=()=>navigator.clipboard.writeText(location.href).then(()=>{c.textContent=${JSON.stringify(t[9])}},()=>{c.textContent=${JSON.stringify(t[10])}})</script>`, l);
};

export default {
  async fetch(req, env, ctx) {
    const url = new URL(req.url), inv = /^\/k\/([\w-]{16,64})$/.exec(url.pathname);
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
    if (url.pathname === '/yllapito' && (req.method === 'GET' || req.method === 'POST')) {
      if (env.RAJA && !(await env.RAJA.limit({ key: `y:${req.headers.get('cf-connecting-ip')}` })).success) return fail(429, 'hitaammin');
      return admin(req, env);
    }
    if (req.method === 'GET') {
      if (url.pathname === '/ruoat') return Response.json(await list(env.DB), { headers: { ...CORS, 'cache-control': 'public, max-age=3600' } });
      if (inv) return invite(inv[1], req.headers.get('accept-language') || '');
      if (Object.hasOwn(PAGES, url.pathname)) return new Response(PAGES[url.pathname], { headers: { 'content-type': 'text/html; charset=utf-8' } });
      return new Response('Nomps', { status: url.pathname === '/' ? 200 : 404 });
    }
    const name = /^\/api\/(\w+)$/.exec(url.pathname)?.[1], fn = Object.hasOwn(API, name || '') && API[name];
    if (req.method !== 'POST' || !fn) return fail(404, 'ei');
    if (Number(req.headers.get('content-length')) > MAX_BODY) return fail(413, 'liikaa');
    const raw = await req.text(); if (raw.length > MAX_BODY) return fail(413, 'liikaa');
    let body; try { body = JSON.parse(raw || '{}'); } catch { return fail(400, 'json'); }
    if (!body || typeof body !== 'object') return fail(400, 'json');
    const token = /^Bearer ([\w-]{20,100})$/.exec(req.headers.get('authorization') || '')?.[1], open = name === 'perhe' || name === 'liity' || name === 'puuttuu';
    if (env.RAJA && !(await env.RAJA.limit({ key: open ? `ip:${req.headers.get('cf-connecting-ip')}` : `t:${token}` })).success) return fail(429, 'hitaammin');
    let me = null;
    if (!open) { me = token && await env.DB.prepare('SELECT id, family, name, child FROM members WHERE token = ? AND gone = 0').bind(await sha(token)).first(); if (!me) return fail(401, 'ei-perhetta'); }
    try { return await fn(env.DB, body, me, env, ctx); } catch (e) { console.error(e); return fail(500, 'virhe'); }
  },
  /** Siivous joka yö: vanhat kutsut, yli 400 päivän kirjaukset ja kaksi vuotta käyttämättä olleet perheet. */
  async scheduled(_, env) {
    const now = Date.now(), db = env.DB;
    await db.batch([db.prepare('DELETE FROM invites WHERE expires < ?').bind(now), db.prepare("DELETE FROM items WHERE (key LIKE 'f:%' OR key LIKE '%/f:%') AND at < ?").bind(now - KEEP_FEEDS)]);
    const old = await db.prepare('SELECT id FROM families WHERE seen < ? LIMIT 50').bind(now - KEEP_FAMILY).all();
    for (const f of old.results) await db.batch(wipe(db, f.id));
  },
};
