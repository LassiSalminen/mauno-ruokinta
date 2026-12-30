/* Ruokalista: pohja tiedostosta www/ruoat.json, lisäykset tietokannasta. Rivi: [ean, merkki, nimi, k|c, laji, kcal/100 g, arvio, puuttuvan tunnus]. */
import base from '../../www/ruoat.json';
const TYPES = { kuiva: 'Kuivaruoka', marka: 'Märkäruoka', raaka: 'Raakaruoka' }, KINDS = { k: 'Koira', c: 'Kissa' };
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ean = v => /^\d{8,14}$/.test(v) ? v : '';
const sha = async s => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
export async function list(db) {
  const r = await db.prepare('SELECT ean, brand, name, kind, type, kcal, alias FROM foods ORDER BY brand, name').all();
  return base.concat(r.results.map(f => [f.ean, f.brand, f.name, f.kind, f.type, f.kcal, 0, f.alias || '']));
}
/** Käyttäjä ei löytänyt ruokaansa. Sama nimi eri käyttäjiltä kasvattaa yhtä riviä. Ilmoittajasta ei tallenneta mitään. */
export async function missing(db, b) {
  const name = typeof b.name === 'string' ? b.name.trim().replace(/\s+/g, ' ').slice(0, 60) : '', kind = b.kind === 'c' ? 'c' : 'k'; if (name.length < 2) return null;
  const id = [...(await sha(`${kind}:${name.toLowerCase()}`))].slice(0, 8).map(x => x.toString(16).padStart(2, '0')).join('');
  await db.prepare("INSERT INTO missing (id, name, kind, ean, at) SELECT ?1, ?2, ?3, ?4, ?5 WHERE EXISTS (SELECT 1 FROM missing WHERE id = ?1) OR (SELECT count(*) FROM missing) < 5000 ON CONFLICT (id) DO UPDATE SET n = n + 1, at = excluded.at, ean = CASE WHEN missing.ean = '' THEN excluded.ean ELSE missing.ean END").bind(id, name, kind, ean(b.ean), Date.now()).run();
  return id;
}
async function allowed(req, env) {
  if (!env.YLLAPITO || env.YLLAPITO.length < 8) return false;
  let given = ''; try { given = new TextDecoder().decode(Uint8Array.from(atob((req.headers.get('authorization') || '').replace(/^Basic /, '')), c => c.charCodeAt(0))); } catch { return false; }
  const [a, b] = await Promise.all([sha(given.slice(given.indexOf(':') + 1)), sha(env.YLLAPITO)]); let d = 0; a.forEach((x, i) => { d |= x ^ b[i]; }); return d === 0;
}
const opts = (o, sel) => Object.entries(o).map(([k, v]) => `<option value="${k}"${k === sel ? ' selected' : ''}>${v}</option>`).join('');
const form = (m = {}) => `<form method="post" class="c">${m.id ? `<b>${esc(m.name)}</b><small>${KINDS[m.kind]} · kysytty ${m.n} ${m.n === 1 ? 'kerran' : 'kertaa'}${m.ean ? ` · viivakoodi ${esc(m.ean)}` : ''} · <a target="_blank" rel="noreferrer" href="https://www.google.com/search?q=${encodeURIComponent(`${m.name} ${KINDS[m.kind]} kcal/100 g`)}">hae tiedot</a></small><input type="hidden" name="alias" value="${esc(m.id)}">` : '<b>Lisää ruoka</b>'}
  <input name="brand" placeholder="Merkki" required maxlength="40"><input name="name" placeholder="Tuotteen nimi" required maxlength="80" value="${esc(m.name)}"><input name="ean" placeholder="Viivakoodi (ei pakollinen)" inputmode="numeric" value="${esc(m.ean)}">
  <div class="r"><select name="kind" aria-label="Laji">${opts(KINDS, m.kind)}</select><select name="type" aria-label="Ruoan tyyppi">${opts(TYPES)}</select></div>
  <input name="kcal" placeholder="Energia, kcal / 100 g" inputmode="decimal" required>
  <div class="r"><button name="act" value="add">Tallenna</button>${m.id ? '<button name="act" value="hide" class="l" formnovalidate>Ohita</button>' : ''}</div></form>`;
/** Lassin sivu puuttuvien ruokien täydentämiseen. Suojattu salasanalla (salaisuus YLLAPITO). */
export async function admin(req, env) {
  const db = env.DB, H = { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-frame-options': 'DENY', 'referrer-policy': 'same-origin', 'x-robots-tag': 'noindex', 'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'" };
  if (!await allowed(req, env)) return new Response(env.YLLAPITO ? 'Väärä salasana' : 'Aseta ensin salaisuus YLLAPITO.', { status: 401, headers: { ...H, 'content-type': 'text/plain; charset=utf-8', 'www-authenticate': 'Basic realm="Ruokalista", charset="UTF-8"' } });
  let err = '';
  if (req.method === 'POST') {
    if (req.headers.get('origin') !== new URL(req.url).origin) return new Response('Kielletty', { status: 403, headers: H });
    const f = await req.formData(), g = k => String(f.get(k) || '').trim(), alias = /^[0-9a-f]{16}$/.test(g('alias')) ? g('alias') : null, kcal = parseFloat(g('kcal').replace(',', '.'));
    if (g('act') === 'add') {
      if (!g('brand') || !g('name') || !KINDS[g('kind')] || !TYPES[g('type')]) err = 'Täytä merkki ja nimi.'; else if (!(kcal >= 20 && kcal <= 900)) err = 'Tarkista energia: 20–900 kcal / 100 g. Jos pussissa lukee kcal/kg, jaa se kymmenellä.';
      else await db.batch([db.prepare('INSERT INTO foods (ean, brand, name, kind, type, kcal, alias) VALUES (?, ?, ?, ?, ?, ?, ?)').bind(ean(g('ean')), g('brand').slice(0, 40), g('name').slice(0, 80), g('kind'), g('type'), Math.round(kcal), alias), db.prepare('UPDATE missing SET done = 1 WHERE id = ?').bind(alias)]);
    } else if (g('act') === 'hide') await db.prepare('UPDATE missing SET done = 1 WHERE id = ?').bind(alias).run();
    else if (g('act') === 'del') await db.batch([db.prepare('UPDATE missing SET done = 0 WHERE id = (SELECT alias FROM foods WHERE id = ?)').bind(+g('id')), db.prepare('DELETE FROM foods WHERE id = ?').bind(+g('id'))]);
    if (!err) return new Response(null, { status: 303, headers: { location: '/yllapito' } });
  }
  const [m, own] = await db.batch([db.prepare('SELECT * FROM missing WHERE done = 0 ORDER BY n DESC, at DESC LIMIT 50'), db.prepare('SELECT * FROM foods ORDER BY id DESC LIMIT 200')]);
  return new Response(`<!DOCTYPE html><html lang="fi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Ruokalista</title><style>body{font:17px/1.5 system-ui,sans-serif;max-width:560px;margin:0 auto;padding:20px 16px;color:#17181a;background:#f2f3ef}.c{background:#fff;border-radius:16px;padding:16px;margin:12px 0;display:grid;gap:8px}input,select,button{font:inherit;min-height:46px;padding:8px 12px;border:2px solid #d9dbd4;border-radius:12px;width:100%;box-sizing:border-box;background:#fff}button{background:#f4c430;color:#17181a;border-color:#f4c430;font-weight:700}.l{background:#fff;color:#17181a;border-color:#d9dbd4}.r{display:flex;gap:8px}small{color:#595d61}.e{background:#fde6d8;padding:12px;border-radius:12px}</style></head><body>
<h1>Ruokalista</h1>${err ? `<p class="e" role="alert">${esc(err)}</p>` : ''}<h2>Puuttuvat (${m.results.length})</h2>${m.results.map(form).join('') || '<p>Ei puuttuvia ruokia.</p>'}${form()}
<h2>Itse lisätyt (${own.results.length})</h2>${own.results.map(f => `<form method="post" class="c"><b>${esc(f.brand)} ${esc(f.name)}</b><small>${KINDS[f.kind]} · ${TYPES[f.type]} · ${esc(f.kcal)} kcal / 100 g</small><input type="hidden" name="id" value="${f.id}"><button name="act" value="del" class="l">Poista</button></form>`).join('')}</body></html>`, { status: err ? 400 : 200, headers: H });
}
