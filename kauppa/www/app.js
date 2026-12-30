/* Mauno – käyttöliittymä. Tiedot pysyvät tässä laitteessa, ellei käyttäjä jaa niitä perheelle. */
'use strict';
(async () => {
const L = window.Logic, KEY = 'mauno-v1', API = 'https://mauno.tahto.supply';
const $ = id => document.getElementById(id), app = $('app');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const nf = (n, d = 1) => Number(n).toLocaleString('fi-FI', { maximumFractionDigits: d });
const hm = t => new Date(t).toLocaleTimeString('fi-FI', { hour: '2-digit', minute: '2-digit' });
const dot = s => s.replace(':', '.');
const date = t => { const d = new Date(t); return `${d.getDate()}.${d.getMonth() + 1}.`; };
const clone = o => JSON.parse(JSON.stringify(o));

/* ---------- puhelimen toiminnot (Capacitor); selaimessa korvataan kevyesti ---------- */
const cap = window.Capacitor, native = !!cap?.isNativePlatform?.(), plug = n => native ? cap.Plugins?.[n] : null;
const Prefs = plug('Preferences'), Notif = plug('LocalNotifications'), Widget = cap?.isPluginAvailable?.('Widget') ? plug('Widget') : null;
const load = async () => { const v = Prefs ? (await Prefs.get({ key: KEY })).value : localStorage.getItem(KEY); return v ? JSON.parse(v) : null; };
const write = async v => { if (Prefs) await Prefs.set({ key: KEY, value: v }); else localStorage.setItem(KEY, v); };
/** Widget lukee oman avaimensa, joten sen ei tarvitse tuntea koko tilaa. */
async function updateWidget() {
  if (!Widget) return;
  const data = S.ready ? JSON.stringify(L.widget(S, Date.now(), f => S.fam && f.by && f.by !== S.fam.me ? who(f.by) : '')) : null;
  if (data) await Prefs.set({ key: 'widget', value: data }); else await Prefs.remove({ key: 'widget' });
  await Widget.refresh(data ? { data } : {});
}
/** Kertoo palvelimelle, mihin puhelimeen perheen ilmoitukset lähetetään. Tunnus voi vaihtua, joten tarkistetaan joka käynnistyksellä. */
async function sharePush() {
  if (!Widget || !S.fam || cap.getPlatform() !== 'android') return;
  const fam = S.fam, { token } = await Widget.pushToken(); if (!token || token === fam.push) return;
  await call('push', { token }, fam.token); if (S.fam?.token === fam.token) { S.fam.push = token; persist(); }
}

const EMPTY = { dog: { name: '', kg: null, age: 'aikuinen', active: false, photo: '' }, food: { type: 'kuiva', name: '', kcal100: null, dl: null },
  meals: L.MEAL_TIMES[2].map(time => ({ time, g: 0 })), stock: null, warnDays: 7, remind: true, thaw: true, feeds: [], fam: null, used: null, start: null, ready: false };
let S = clone(EMPTY), loadFailed = false;
try { const d = await load(); if (d) S = { ...clone(EMPTY), ...d }; } catch (e) { console.warn(e); loadFailed = true; }

let queue = Promise.resolve();
/** Tallentaa tilan ja ajastaa ilmoitukset uudelleen. Kirjoitukset jonossa, jotta vanha tila ei jää viimeiseksi. */
function save() { syncSoon(); return persist(); }
function persist() {
  const v = JSON.stringify(S);
  queue = queue.then(() => write(v)).catch(e => { console.warn(e); toast('Tallennus epäonnistui. Yritä uudelleen.'); }).then(() => updateWidget().catch(console.warn)).then(schedule).catch(e => console.warn(e));
  return queue;
}
let scheduling = Promise.resolve();
const schedule = () => scheduling = scheduling.catch(() => {}).then(doSchedule);
async function doSchedule() {
  if (!Notif) return;
  await Notif.registerActionTypes({ types: [{ id: 'ateria', actions: [{ id: 'annettu', title: 'Annettu', foreground: true }] }] });
  // Annetun aterian muistutus pois näkyvistä
  const now = Date.now(), done = S.meals.flatMap((m, i) => L.doneFeed(S, L.ymd(now), i) ? [L.notifId(L.at(now, 0, ...m.time.split(':').map(Number)), i)] : []);
  if (done.length) await Notif.removeDeliveredNotificationsById({ ids: done });
  const { notifications: old } = await Notif.getPending();
  const on = S.ready && S.remind && (await Notif.checkPermissions()).display === 'granted', list = on ? L.notifications(S, Date.now()) : [], keep = new Set(list.map(n => n.id));
  // Perutaan vain tarpeettomat. Samat tunnukset korvautuvat, joten muistutukset eivät ole hetkeäkään poissa.
  const gone = old.filter(n => !keep.has(n.id)); if (gone.length) await Notif.cancel({ notifications: gone.map(n => ({ id: n.id })) });
  if (list.length) await Notif.schedule({ notifications: list.map(n => ({ id: n.id, title: n.title, body: n.body, channelId: 'ruoka', ...(n.extra && { extra: n.extra, actionTypeId: 'ateria' }), isExactNotification: false, schedule: { at: new Date(n.at), allowWhileIdle: true } })) });
}
async function askPermission() {
  if (!Notif || !S.remind) return;
  const p = await Notif.requestPermissions();
  if (cap.getPlatform() === 'android') await Notif.createChannel({ id: 'ruoka', name: 'Ruokamuistutukset', importance: 4, visibility: 1 });
  if (p.display !== 'granted') { S.remind = false; toast('Muistutukset jäivät pois. Voit sallia ne puhelimen asetuksista.'); }
}

/* ---------- perhe ---------- */
let syncing = null, again = false, offline = false, syncTimer;
async function call(name, body = {}, token = S.fam?.token) {
  let r; try { r = await fetch(`${API}/api/${name}`, { method: 'POST', headers: { 'content-type': 'application/json', ...(token && { authorization: `Bearer ${token}` }) }, body: JSON.stringify(body), signal: AbortSignal.timeout(12000) }); }
  catch { throw Object.assign(new Error('verkko'), { code: 'verkko' }); }
  const d = await r.json().catch(() => ({})); if (!r.ok) throw Object.assign(new Error(d.error), { code: d.error || 'virhe' }); return d;
}
const NET = 'Ei yhteyttä. Tarkista verkko ja yritä uudelleen.';
const syncSoon = () => { if (!S.fam) return; clearTimeout(syncTimer); syncTimer = setTimeout(sync, 200); };
/** Vaihtaa muutokset perheen kanssa. Palauttaa true, kun kaikki on perillä. */
function sync() { if (!S.fam) return Promise.resolve(false); if (syncing) { again = true; return syncing; } return syncing = run().finally(() => { syncing = null; if (again) { again = false; syncSoon(); } }); }
async function run() {
  const token = S.fam.token;
  try {
    for (let i = 0; i < 20; i++) {
      const sent = S.ready ? Sync.diff(S) : [], res = await call('sync', { since: S.fam.rev, push: sent }, token);
      if (S.fam?.token !== token) return false; // perheestä poistuttiin sillä välin
      const before = JSON.stringify(S), lost = Sync.merge(S, sent, res), first = !S.ready;
      if (first && S.dog.name) { S.ready = true; try { await askPermission(); } catch (e) { console.warn(e); } }
      S = L.prune(S, Date.now()); const was = offline; offline = false;
      if (before !== JSON.stringify(S)) persist();
      if (first && S.ready) { render(); toast('Olet perheessä. Näet nyt samat ruokinnat.'); } else if (before !== JSON.stringify(S) || was) refresh();
      for (const f of lost) if (f.slot != null && f.by !== S.fam.me) toast(`${who(f.by)} oli jo antanut: ${L.mealName(S, f.slot).toLowerCase()} klo ${hm(f.t)}`);
      if (!S.ready || !Sync.diff(S).length) { sharePush().catch(console.warn); return true; }
    }
  } catch (e) {
    if (e.code === 'ei-perhetta' && S.fam?.token === token) { S.fam = null; if (S.ready) S.left = true; else { S = clone(EMPTY); toast('Et ole enää perheessä.'); } D = null; app.oninput = null; view = 'home'; closeModal(); persist(); render(); return false; }
    if (e.code !== 'verkko') console.warn('sync', e.code); if (!offline) { offline = true; refresh(); }
  }
  return false;
}
const who = id => S.fam?.members.find(m => m.id === id)?.name || 'Joku';
const byTxt = f => !S.fam || !f.by ? '' : ` · ${f.by === S.fam.me ? 'sinä' : esc(who(f.by))}`;
const nameField = () => input('Oma nimesi', 'me', '', 'maxlength="30" autocomplete="given-name" placeholder="esim. Äiti" required');
function invite() {
  if (S.fam) return sendInvite();
  modal('Kutsu perheenjäsen', `<p>Näette kumpikin, onko ${esc(S.dog.name)} jo syönyt ja kuka ruoan antoi. Tiliä ei tarvita.</p>${nameField()}<p class="note">Koiran tiedot, kirjaukset ja nimesi tallentuvat silloin myös palvelimelle EU:hun.</p>`, 'Tee kutsu', v => {
    if (!v.me.trim()) return false;
    (async () => { try { const r = await call('perhe', { name: v.me }, null);
      S.feeds = S.feeds.map(f => f.slot == null ? f : { ...f, id: `${f.day}:${f.slot}` }); S.fam = { token: r.token, me: r.me, rev: 0, seen: {}, members: [{ id: r.me, name: v.me.trim(), gone: 0 }] };
      await persist(); render(); await sendInvite(); } catch (e) { toast(NET); } })(); });
}
async function sendInvite() {
  try {
    if (!await sync()) throw 0;
    const { code } = await call('kutsu'), url = `${API}/k/${code}`, text = `Liity perheeseen Mauno-sovelluksessa, niin näet, onko ${S.dog.name} jo syönyt: ${url}`, Share = plug('Share');
    modal('Kutsu on valmis', '<p>Lähetä linkki perheenjäsenelle. Hän asentaa Maunon, avaa linkin ja on mukana.</p><p class="note">Linkki toimii viikon ja yhdelle puhelimelle. Samalla tavalla saat tiedot omaan uuteen puhelimeesi.</p>', 'Lähetä linkki', () => {
      if (Share) Share.share({ text, dialogTitle: 'Lähetä kutsu' }).catch(() => {}); else if (navigator.share) navigator.share({ text }).catch(() => {}); else navigator.clipboard.writeText(text).then(() => toast('Linkki kopioitu')); });
  } catch { toast(NET); }
}
const codeOf = t => /(?:^|k\/)([\w-]{16,64})\s*$/.exec(String(t).trim())?.[1];
function join(code) {
  if (S.fam) return toast('Olet jo perheessä. Poistu siitä ensin asetuksista.');
  modal('Liity perheeseen', `${code ? '' : input('Kutsulinkki', 'link', '', 'autocomplete="off" placeholder="https://…" required')}${nameField()}${S.ready ? `<p class="note">Tämän puhelimen tiedot koirasta ${esc(S.dog.name)} korvataan perheen tiedoilla.</p>` : ''}`, 'Liity', v => {
    const c = code || codeOf(v.link); if (!c) { toast('Linkki ei näytä oikealta.'); return false; } if (!v.me.trim()) return false;
    (async () => { try { const r = await call('liity', { code: c, name: v.me }, null);
      S = { ...clone(EMPTY), fam: { token: r.token, me: r.me, rev: 0, seen: {}, members: [] } }; D = null; step = 0; view = 'home'; app.oninput = null; await persist(); render(); await sync(); }
      catch (e) { toast(e.code === 'kutsu' ? 'Kutsu on vanhentunut tai jo käytetty. Pyydä uusi.' : e.code === 'taynna' ? 'Perhe on täynnä.' : NET); } })(); });
}
const waiting = () => { app.innerHTML = '<h1>Haetaan perheen tietoja…</h1><p class="note">Tähän tarvitaan verkkoyhteys.</p><div class="nav"><button class="line" id="cancel">Peruuta</button><button class="pri" id="retry">Yritä uudelleen</button></div>'; $('retry').onclick = () => sync().then(ok => { if (!ok) toast(NET); }); $('cancel').onclick = () => { call('poistu').catch(() => {}); S = clone(EMPTY); persist(); render(); }; };
const famCard = () => !S.fam ? `<section class="card" id="fam"><h2>Perhe</h2><p class="note">Näette kaikki, onko koira syönyt ja kuka ruoan antoi.</p><button class="pri" data-act="invite">Kutsu perheenjäsen</button><button class="line" data-act="join">Sain kutsun</button></section>`
  : `<section class="card" id="fam"><h2>Perhe</h2>${S.fam.members.filter(m => !m.gone).map(m => `<div class="row"><span>${esc(m.name)}${m.id === S.fam.me ? ' (sinä)' : ''}</span>${m.id === S.fam.me ? '' : `<button class="line" data-kick="${esc(m.id)}" aria-label="Poista ${esc(m.name)}">Poista</button>`}</div>`).join('')}<button class="pri" data-act="invite">Kutsu perheenjäsen</button><button class="line danger" data-act="leave">Poistu perheestä</button></section>`;
const kick = id => modal(`Poistetaanko ${who(id)} perheestä?`, '<p>Hän ei enää näe uusia ruokintoja. Hänen vanhat kirjauksensa jäävät.</p>', 'Poista', () => { call('poistu', { id }).then(sync).then(() => { if (view === 'settings') settings(); }).catch(() => toast(NET)); });

/* ---------- ilmoituspalkki ja ikkuna ---------- */
let timer, undo = null;
function toast(txt, fn) { $('toastTxt').textContent = txt; undo = fn || null; $('toastUndo').hidden = !fn; $('toast').hidden = false; clearTimeout(timer); timer = setTimeout(() => { $('toast').hidden = true; }, 6000); }
$('toastUndo').onclick = () => { const f = undo; undo = null; $('toast').hidden = true; f?.(); };
let back = null;
function modal(title, html, ok, onOk, extra) {
  back = document.activeElement; $('toast').hidden = true;
  $('modalForm').innerHTML = `<h2 id="modalTitle">${esc(title)}</h2>${html}<div class="acts"><button type="button" class="line" id="mNo">Peruuta</button><button class="pri">${esc(ok)}</button></div>`;
  $('modal').hidden = false; $('mNo').onclick = closeModal; extra?.($('modalForm'));
  ($('modalForm').querySelector('input') || $('mNo')).focus();
  $('modalForm').onsubmit = e => { e.preventDefault(); const f = Object.fromEntries(new FormData(e.target)); if (onOk(f) !== false) closeModal(); };
}
function closeModal() { $('modal').hidden = true; back?.focus?.(); }
$('modal').onclick = e => { if (e.target === $('modal')) closeModal(); };
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('modal').hidden) closeModal(); });

const field = (label, name, val, unit = '', extra = '') => `<label class="f">${label}<span class="unit" style="display:block"><input name="${name}" inputmode="decimal" autocomplete="off" value="${esc(val ?? '')}" ${extra}>${unit ? `<span>${unit}</span>` : ''}</span></label>`;
const input = (label, name, val, extra = '') => `<label class="f">${label}<input name="${name}" value="${esc(val ?? '')}" ${extra}></label>`;
const chips = (name, opts, sel) => `<div class="chips" data-chips="${name}">${opts.map(([v, l]) => `<button type="button" class="chip" data-v="${v}" aria-pressed="${String(v) === String(sel)}">${l}</button>`).join('')}</div>`;
const check = (name, on, txt) => `<label class="chk"><input type="checkbox" name="${name}" ${on ? 'checked' : ''}><span>${txt}</span></label>`;
const comma = v => v == null ? '' : String(v).replace('.', ',');
const gTxt = g => `${nf(g, 0)} g${S.food.dl ? ` · ${nf(g / S.food.dl)} dl` : ''}`;
const ava = (dog, cls = '') => dog.photo ? `<img src="${esc(dog.photo)}" alt="">` : '🐶';

/* ---------- etusivu ---------- */
let view = 'home', shownDay = L.ymd(Date.now());
function render() { if (!S.ready) return S.fam ? waiting() : wizard(); view === 'home' ? home() : settings(); }
function home() {
  const now = Date.now(), day = shownDay = L.ymd(now), T = L.TYPES[S.food.type], given = L.givenG(S, day), total = L.dayG(S), st = L.stock(S, now);
  const next = S.meals.findIndex((_, i) => !L.doneFeed(S, day, i));
  const meals = S.meals.map((m, i) => { const f = L.doneFeed(S, day, i), [h, mm] = m.time.split(':').map(Number), late = !f && now > L.at(now, 0, h, mm) + 36e5;
    return `<button class="meal ${f ? 'done' : ''} ${late ? 'late' : ''}" data-meal="${i}"><span class="ic">${f ? '✅' : T.ic}</span><span class="t">${L.mealName(S, i)}<small>${f ? `Annettu klo ${hm(f.t)}${byTxt(f)}` : `Klo ${dot(m.time)}${late ? ', ei vielä kirjattu' : ''}`}</small></span><span class="g">${gTxt(f ? f.g : L.mealG(m, day)).replace(' · ', '<br>')}</span></button>`; }).join('');
  const extra = L.feedsOf(S, day).filter(f => f.slot == null || f.slot >= S.meals.length);
  const WD = ['su', 'ma', 'ti', 'ke', 'to', 'pe', 'la'], since = L.firstDay(S, now), week = Array.from({ length: 7 }, (_, k) => { const t = L.at(now, k - 6, 12, 0), d = L.ymd(t); if (d < since) return `<div>${WD[new Date(t).getDay()]}<b class="off" aria-label="ei vielä käytössä">–</b></div>`; const n = S.meals.filter((_, i) => L.doneFeed(S, d, i)).length;
    return `<div>${WD[new Date(t).getDay()]}<b class="${n === S.meals.length ? 'ok' : ''}">${n}/${S.meals.length}</b></div>`; }).join('');
  app.innerHTML = `<header class="top"><div class="ava">${ava(S.dog)}</div><div><h1>${esc(S.dog.name)}</h1><p class="note">${next < 0 ? 'Kaikki ruoat annettu tänään' : `Seuraavaksi ${L.mealName(S, next).toLowerCase()} klo ${dot(S.meals[next].time)}`}</p></div><button class="icon" data-go="settings" aria-label="Asetukset">⚙️</button></header>
    ${st?.low ? `<div class="alert"><span>${st.days < 1 ? 'Ruoka on lopussa.' : `Ruoka loppuu noin ${st.days} päivässä.`}</span><button data-act="bag">Lisää ruokaa</button></div>` : ''}
    ${S.left ? '<div class="alert" role="alert"><span><b>Et ole enää perheessä.</b><br>Muut eivät näe kirjauksiasi, etkä sinä heidän. Tiedot jäivät tähän puhelimeen.</span><button data-act="seen">Selvä</button></div>' : ''}
    ${S.fam && offline ? '<p class="note" role="status">📴 Ei yhteyttä. Kirjaukset lähtevät perheelle, kun verkko palaa.</p>' : ''}
    ${meals}
    ${!S.fam && !S.noFam ? '<section class="card"><h2>Ruokitteko koiraa yhdessä?</h2><p class="note">Kutsu perhe mukaan, niin kaikki näkevät, onko koira jo syönyt.</p><div class="acts"><button class="line" data-act="noFam">Ei nyt</button><button class="pri" data-act="invite">Kutsu</button></div></section>' : ''}
    <section class="card"><div class="row"><h2>Tänään annettu</h2><b>${nf(given, 0)} / ${nf(total, 0)} g</b></div><div class="bar"><i style="width:${Math.min(100, total ? given / total * 100 : 0)}%"></i></div>
      ${extra.map(f => `<div class="row"><span>Lisäannos klo ${hm(f.t)} · ${gTxt(f.g)}${byTxt(f)}</span><button class="line" data-del="${esc(f.id)}">Poista</button></div>`).join('')}
      <button class="line" data-act="extra">＋ Kirjaa lisäannos</button></section>
    <section class="card"><h2>Ruokaa jäljellä</h2>
      ${st ? `<div class="row"><span class="big">${nf(st.g / 1000)} kg</span>${st.days != null ? `<span>noin ${st.days} päivää</span>` : ''}</div>${st.days ? `<p class="note">Loppuu arviolta ${date(st.end)}</p>` : ''}`
        : '<p class="note">Kerro, paljonko ruokaa on, niin näet milloin se loppuu.</p>'}
      <div class="acts"><button class="${st ? '' : 'pri'}" data-act="bag">＋ Uusi pakkaus</button>${st ? '<button class="line" data-act="fix">Korjaa määrä</button>' : ''}</div></section>
    <section class="card"><h2>Viimeiset 7 päivää</h2><div class="week">${week}</div></section>`;
}
const rid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
function addFeed(f, txt) { const now = Date.now(), x = { id: rid(), c: now, t: now, day: L.ymd(now), ...f, ...(S.fam && { by: S.fam.me }) }; if (x.slot != null) x.id = `${x.day}:${x.slot}`; S.feeds.push(x); save(); render(); toast(txt, () => delFeed(x.id, 'Kirjaus peruttu')); }
function delFeed(id, txt) { S.feeds = S.feeds.filter(f => f.id !== id); save(); render(); toast(txt); }
function meal(i) {
  // Keskiyön jälkeen vanha näkymä ei saa kirjata eilistä: piirretään uusi päivä ja annetaan käyttäjän painaa uudestaan.
  if (L.ymd(Date.now()) !== shownDay) return render();
  const f = L.doneFeed(S, shownDay, i), name = L.mealName(S, i);
  if (!f) return addFeed({ slot: i, g: L.mealG(S.meals[i], shownDay) }, `${name} annettu`);
  modal(`${name} on jo annettu`, `<div class="two">${field('Määrä', 'g', f.g, 'g')}${input('Kellonaika', 'time', hm(f.t).replace('.', ':'), 'type="time" required')}</div><button type="button" class="line danger" id="mDel">Poista kirjaus</button>`, 'Tallenna',
    v => { const g = Math.round(L.num(v.g) || 0); if (!(g > 0)) { toast('Anna määrä grammoina.'); return false; }
      const [h, m] = v.time.split(':').map(Number); const x = S.feeds.find(q => q.id === f.id); if (!x) { render(); return; } x.g = g; x.t = L.at(x.t, 0, h, m); save(); render(); },
    el => { el.querySelector('#mDel').onclick = () => { closeModal(); delFeed(f.id, 'Kirjaus poistettu'); }; });
}
const ACT = {
  widget: async () => { const r = await Widget.add().catch(() => null); if (!r?.ok) toast('Paina kotinäyttöä pitkään, valitse Widgetit ja etsi Mauno.'); },
  seen: () => { S.left = false; save(); render(); },
  invite, join: () => join(), noFam: () => { S.noFam = true; save(); render(); },
  leave: () => modal('Poistutaanko perheestä?', '<p>Tähän puhelimeen jää kopio tiedoista, mutta et enää näe muiden kirjauksia.</p>', 'Poistu', () => { call('poistu').then(() => { S.fam = null; persist(); render(); toast('Poistuit perheestä.'); }).catch(() => toast(NET)); }),
  extra: () => modal('Lisäannos', field('Paljonko annoit?', 'g', '', 'g'), 'Kirjaa', v => { const g = Math.round(L.num(v.g) || 0); if (!(g > 0)) { toast('Anna määrä grammoina.'); return false; } addFeed({ slot: null, g }, 'Lisäannos kirjattu'); }),
  bag: () => modal('Uusi pakkaus', `${field('Paljonko ruokaa tuli lisää?', 'kg', comma(S.bagKg), 'kg')}<p class="note">Lisätään jäljellä olevan ruoan päälle.</p>`, 'Lisää', v => { const kg = L.num(v.kg); if (!(kg > 0)) { toast('Anna määrä kiloina.'); return false; }
    S.bagKg = kg; S.stock = { g: (L.stock(S, Date.now())?.g || 0) + kg * 1000, t: Date.now() }; save(); render(); toast(`${nf(kg)} kg lisätty`); }),
  fix: () => modal('Paljonko ruokaa on nyt?', `${field('Jäljellä', 'kg', comma(Math.round(L.stock(S, Date.now()).g / 100) / 10), 'kg')}<p class="note">Arvio riittää.</p>`, 'Tallenna', v => { const kg = L.num(v.kg); if (kg == null || kg < 0) { toast('Anna määrä kiloina.'); return false; }
    S.stock = { g: kg * 1000, t: Date.now() }; save(); render(); }),
};

/* ---------- lomakkeen osat: samat aloituksessa ja asetuksissa ---------- */
let D = null, step = 0;
let D0 = '';
const START = () => { D = clone(S); D0 = clone(S); D.auto = !S.ready; D.unit = 'kcal100'; };
const dogForm = () => `${input('Nimi', 'name', D.dog.name, 'maxlength="30" autocomplete="off" placeholder="esim. Musti"')}
  <div><p class="note" style="margin-bottom:6px">Ikä</p>${chips('age', [['pentu', 'Pentu'], ['aikuinen', 'Aikuinen'], ['seniori', 'Seniori']], D.dog.age)}</div>
  ${field('Paino', 'kg', comma(D.dog.kg), 'kg')}${D.dog.age === 'pentu' ? '' : check('active', D.dog.active, 'Liikkuu paljon joka päivä')}`;
const foodForm = () => `${chips('type', Object.entries(L.TYPES).map(([k, t]) => [k, `${t.ic}<br>${t.name}`]), D.food.type)}
  <div>${field('Energia pakkauksen kyljestä (vapaaehtoinen)', 'kcal', comma(D.food.kcal100 && (D.unit === 'kcalkg' ? D.food.kcal100 * 10 : D.food.kcal100)), '')}<div style="margin-top:8px">${chips('unit', [['kcal100', 'kcal / 100 g'], ['kcalkg', 'kcal / kg']], D.unit)}</div></div>
  <p class="note" id="kcalNote"></p>
  ${D.food.type === 'kuiva' ? `${field('1 dl ruokaa painaa (vapaaehtoinen)', 'dl', comma(D.food.dl), 'g')}<p class="note">Täytä, jos mittaat ruoan desilitroina.</p>` : ''}`;
const mealForm = () => `<div><p class="note" style="margin-bottom:6px">Montako kertaa päivässä?</p>${chips('n', [1, 2, 3, 4].map(n => [n, n]), D.meals.length)}</div>
  ${field('Ruokaa päivässä', 'dayG', L.dayG(D) || '', 'g')}<p class="note" id="dayNote"></p>
  ${D.meals.map((m, i) => `<div class="mrow"><b>${L.mealName(D, i)}</b><input type="time" name="time${i}" value="${m.time}" aria-label="${L.mealName(D, i)}: kellonaika" required><span class="unit"><input inputmode="decimal" name="g${i}" value="${m.g || ''}" aria-label="${L.mealName(D, i)}: grammaa"><span>g</span></span></div>`).join('')}
  ${check('remind', D.remind, 'Muistuta ruoka-aikoina')}
  ${D.food.type === 'raaka' ? check('thaw', D.thaw, 'Muistuta klo 19 ottamaan huomisen ruoka sulamaan') : ''}`;
/** Ehdotettu päiväannos: päivitetään vain, kunnes käyttäjä muuttaa määrää itse. */
function suggest() { if (!D.auto) return; const g = L.suggestDayG(D.dog, D.food); const parts = g ? L.splitDay(g, D.meals.length) : null; D.meals.forEach((m, i) => { m.g = parts ? parts[i] : 0; }); }
function notes() {
  if ($('kcalNote')) { const k = D.food.kcal100; $('kcalNote').textContent = !k ? `Jos jätät tyhjäksi, käytetään tyypillistä arvoa ${L.TYPES[D.food.type].kcal} kcal / 100 g.` : k < 20 || k > 900 ? 'Tarkista luku ja yksikkö. Arvo näyttää epätavalliselta.' : ''; }
  if ($('dayNote')) { const g = L.suggestDayG(D.dog, D.food); $('dayNote').textContent = g ? `Laskettu arvio on ${g} g painon ja ruoan energian mukaan. Seuraa koiran painoa ja noudata eläinlääkärin ohjetta.` : 'Pennun tarve muuttuu nopeasti. Katso määrä ruokapakkauksen taulukosta.'; }
}
function valid(part) {
  if (part === 'dog') return !!D.dog.name && D.dog.kg > 0 && D.dog.kg <= 120;
  if (part === 'food') return D.food.kcal100 == null || (D.food.kcal100 >= 20 && D.food.kcal100 <= 900);
  return D.meals.every(m => m.g > 0 && m.g <= 5000 && /^\d\d:\d\d$/.test(m.time));
}
/** Mitä puuttuu, kun nappi on harmaana. */
function missing(part) {
  if (valid(part)) return '';
  if (part === 'dog') return !D.dog.name && !(D.dog.kg > 0) ? 'Kirjoita koiran nimi ja paino.' : !D.dog.name ? 'Kirjoita koiran nimi.' : D.dog.kg > 120 ? 'Tarkista paino: enintään 120 kg.' : 'Kirjoita koiran paino kiloina.';
  if (part === 'food') return 'Tarkista ruoan energia, tai jätä se tyhjäksi.';
  return D.meals.some(m => m.g > 5000) ? 'Tarkista määrä: yhdellä aterialla enintään 5000 g.' : D.meals.some(m => !(m.g > 0)) ? 'Kirjoita, montako grammaa koira syö.' : 'Kirjoita aterioiden kellonajat.';
}
const PARTS = ['dog', 'food', 'meal'];
const readyAll = () => PARTS.every(valid);
/** Kytkee kentät luonnokseen D. `redraw` piirtää näkymän uudelleen, `check` päivittää napin tilan. */
function bind(redraw, checkBtn) {
  const set = {
    name: v => { D.dog.name = v.trim().slice(0, 30); }, kg: v => { D.dog.kg = L.num(v); suggest(); }, active: (_, e) => { D.dog.active = e.checked; suggest(); },
    kcal: v => { const x = L.num(v); D.food.kcal100 = x > 0 ? (D.unit === 'kcalkg' ? x / 10 : x) : null; suggest(); }, dl: v => { const x = L.num(v); D.food.dl = x > 0 ? x : null; },
    dayG: v => { D.auto = false; const p = L.splitDay(Math.max(0, Math.round(L.num(v) || 0)), D.meals.length); D.meals.forEach((m, i) => { m.g = p[i]; const el = app.querySelector(`[name=g${i}]`); if (el) el.value = p[i] || ''; }); },
    remind: (_, e) => { D.remind = e.checked; }, thaw: (_, e) => { D.thaw = e.checked; }, warn: v => { D.warnDays = Math.min(60, Math.max(1, Math.round(L.num(v) || 7))); },
  };
  app.oninput = e => { const n = e.target.name, m = /^(time|g)(\d)$/.exec(n || '');
    if (m) { const x = D.meals[+m[2]]; if (m[1] === 'time') x.time = e.target.value; else { D.auto = false; x.g = Math.max(0, Math.round(L.num(e.target.value) || 0)); app.querySelector('[name=dayG]').value = L.dayG(D) || ''; } }
    else set[n]?.(e.target.value, e.target);
    if (['kg', 'active', 'kcal'].includes(n) && D.auto && app.querySelector('[name=dayG]')) { app.querySelector('[name=dayG]').value = L.dayG(D) || ''; D.meals.forEach((x, i) => { app.querySelector(`[name=g${i}]`).value = x.g || ''; }); }
    notes(); checkBtn(); };
  app.querySelectorAll('[data-chips]').forEach(box => box.onclick = e => { const b = e.target.closest('[data-v]'); if (!b) return; const v = b.dataset.v, k = box.dataset.chips;
    if (k === 'age') { D.dog.age = v; if (D.auto && !S.ready) setMeals(v === 'pentu' ? 3 : 2); }
    if (k === 'type' && v !== D.food.type) { D.food = { ...D.food, type: v, kcal100: null, dl: null }; }
    if (k === 'unit') D.unit = v;
    if (k === 'n') setMeals(+v);
    suggest(); redraw(); app.querySelector(`[data-chips=${k}] [data-v="${v}"]`)?.focus(); });
  notes(); checkBtn();
}
function setMeals(n) {
  const g = L.dayG(D), p = L.splitDay(g, n), old = D.meals.map(m => m.time), t = [...L.MEAL_TIMES[n]];
  if (S.ready && n > 1 && old.length > 1) { t[0] = old[0]; t[n - 1] = old[old.length - 1]; } // omat aamu- ja ilta-ajat säilyvät
  D.meals = (t.every((x, i) => !i || t[i - 1] < x) ? t : L.MEAL_TIMES[n]).map((time, i) => ({ time, g: p[i] }));
}

/* ---------- aloitus: kolme vaihetta ---------- */
function wizard() {
  if (!D) START();
  const W = [['Kuka syö?', dogForm], ['Mitä ruokaa?', foodForm], [`Paljonko ${esc(D.dog.name)} syö?`, mealForm]], [title, form] = W[step];
  app.innerHTML = `<div class="steps" role="img" aria-label="Vaihe ${step + 1} / 3">${W.map((_, i) => `<i class="${i <= step ? 'on' : ''}"></i>`).join('')}</div><h1>${title}</h1>${form()}${step ? '' : '<button class="line" id="joinBtn">Sain kutsun perheeltä</button>'}
    <p class="miss" id="miss" role="status"></p><div class="nav">${step ? '<button class="line" id="prev">Takaisin</button>' : ''}<button class="pri" id="next">${step === 2 ? 'Valmis' : 'Jatka'}</button></div>`;
  bind(wizard, () => { $('next').disabled = !valid(PARTS[step]); $('miss').textContent = missing(PARTS[step]); });
  if (!step) $('joinBtn').onclick = () => join();
  if (step) $('prev').onclick = () => { step--; wizard(); };
  $('next').onclick = async () => { if (step < 2) { step++; suggest(); wizard(); scrollTo(0, 0); return; } $('next').disabled = true; await commit(); toast('Valmista! Paina ateriaa, kun olet antanut ruoan.'); };
}
async function commit() {
  if (!readyAll()) return;
  const had = S.remind && S.ready, mine = {};
  // Vain itse muutetut kohdat: perheenjäsen on voinut muuttaa muita sillä välin.
  for (const k of ['dog', 'food', 'meals', 'warnDays', 'remind', 'thaw']) if (JSON.stringify(D[k]) !== JSON.stringify(D0[k])) mine[k] = D[k];
  // Tavallinen määrä muuttui kesken päivän: jo annettu otetaan huomioon tämän päivän lopuissa annoksissa.
  if (mine.meals && S.ready && JSON.stringify(mine.meals.map(m => m.g)) !== JSON.stringify(S.meals.map(m => m.g))) mine.meals = L.rebalance(S, mine.meals, L.ymd(Date.now()));
  S = { ...S, ...mine, start: S.start || (S.ready ? null : L.ymd(Date.now())), ready: true }; D = null; step = 0; view = 'home'; app.oninput = null; loadFailed = false;
  if (S.remind && !had) try { await askPermission(); } catch (e) { console.warn(e); }
  save(); render(); scrollTo(0, 0);
}

/* ---------- asetukset ---------- */
function settings() {
  if (!D) START();
  app.innerHTML = `<header class="top"><button class="icon" data-go="home" aria-label="Takaisin">←</button><div><h1>Asetukset</h1></div></header>
    <section class="card"><h2>Koira</h2><button class="ava big" id="pick" aria-label="Vaihda kuva">${ava(D.dog)}</button>${dogForm()}</section>
    <section class="card"><h2>Ruoka</h2>${foodForm()}</section>
    <section class="card"><h2>Ateriat</h2>${mealForm()}${field('Varoita, kun ruokaa on alle', 'warn', D.warnDays, 'pv')}</section>
    <p class="miss" id="miss" role="status"></p><button class="pri" id="ok">Tallenna</button>
    ${famCard()}
    ${Widget ? `<section class="card"><h2>Kotinäyttö</h2><p class="note">${cap.getPlatform() === 'ios' ? 'Näet widgetistä suoraan, onko koira syönyt. Paina kotinäyttöä tai lukitusnäyttöä pitkään, valitse muokkaus ja etsi Mauno.</p>' : 'Näet widgetistä suoraan, onko koira syönyt.</p><button class="line" data-act="widget">Lisää widget</button>'}</section>` : ''}
    <section class="card"><h2>Tietosi</h2><p class="note">${S.fam ? 'Tiedot ovat perheenne puhelimissa ja palvelimella EU:ssa. Kun viimeinen poistuu perheestä, ne poistetaan palvelimelta.' : 'Tiedot ovat vain tässä puhelimessa. Sovellus ei lähetä niitä minnekään.'}</p><button class="line danger" id="wipe">Poista kaikki tiedot</button></section>
    <p class="note" style="text-align:center">Mauno 0.7.0</p>`;
  bind(settings, () => { $('ok').disabled = !readyAll(); $('miss').textContent = PARTS.map(missing).filter(Boolean).join(' '); });
  $('ok').onclick = async () => { $('ok').disabled = true; await commit(); toast('Tallennettu'); };
  $('pick').onclick = () => $('file').click();
  $('wipe').onclick = () => modal('Poistetaanko kaikki tiedot?', '<p>Koiran tiedot, ateriat ja kirjaukset poistuvat tästä puhelimesta. Tätä ei voi perua.</p>' + (S.fam ? '<p>Poistut samalla perheestä. Muut pitävät tietonsa.</p>' : ''), 'Poista', () => {
    (S.fam ? call('poistu') : Promise.resolve()).then(() => { S = clone(EMPTY); D = null; step = 0; view = 'home'; app.oninput = null; persist(); render(); }).catch(() => toast(NET)); });
}
$('file').onchange = e => { const f = e.target.files[0]; e.target.value = ''; if (!f || !D) return; const r = new FileReader();
  r.onload = () => { const im = new Image(); im.onload = () => { const c = document.createElement('canvas'), m = Math.min(im.width, im.height); c.width = c.height = 240; c.getContext('2d').drawImage(im, (im.width - m) / 2, (im.height - m) / 2, m, m, 0, 0, 240, 240); D.dog.photo = c.toDataURL('image/jpeg', .82); settings(); };
    im.onerror = () => toast('Kuvaa ei voitu lukea.'); im.src = r.result; }; r.readAsDataURL(f); };

app.addEventListener('click', e => { const b = e.target.closest('[data-meal],[data-act],[data-go],[data-del],[data-kick]'); if (!b) return; const d = b.dataset;
  if (d.meal != null) meal(+d.meal); else if (d.act) ACT[d.act](); else if (d.kick) kick(d.kick); else if (d.del) delFeed(d.del, 'Lisäannos poistettu'); else { D = null; app.oninput = null; view = d.go; render(); scrollTo(0, 0); } });
// Android: takaisin-ele sulkee ikkunan tai palaa etusivulle, vasta sitten sovellus sulkeutuu
plug('App')?.addListener('backButton', () => { if (!$('modal').hidden) return closeModal(); if (S.ready && view !== 'home') { D = null; view = 'home'; return render(); } if (!S.ready && step) { step--; return wizard(); } cap.Plugins.App.exitApp(); });

const refresh = () => { if (S.ready && view === 'home' && $('modal').hidden) home(); else if (view === 'settings' && $('fam')) $('fam').outerHTML = famCard(); };
setInterval(refresh, 60000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) { refresh(); if (S.ready) schedule().catch(console.warn); sync(); } });
setInterval(() => { if (!document.hidden) sync(); }, 20000);
addEventListener('online', () => sync());
if (S.ready) { const p = L.prune(S, Date.now()); if (p !== S) { S = p; save(); } else schedule().catch(console.warn); }
render();
// Kutsulinkki com.maunoapp.koira://k/<koodi>
plug('App')?.addListener('appUrlOpen', ({ url }) => { const c = /:\/\/k\//.test(url) && codeOf(url); if (c && $('modal').hidden) return join(c); const g = /:\/\/anna\/([\d-]{10})\/(\d)$/.exec(url); if (g) given({ day: g[1], slot: +g[2] }); });
sync();
Notif?.addListener('localNotificationActionPerformed', ({ actionId, notification }) => {
  if (actionId === 'annettu') given(notification?.extra);
});
/** Annettu-nappi muistutuksesta tai widgetistä */
function given(x) {
  const f = L.feedFromNotif(S, x, Date.now()), name = L.mealName(S, x?.slot);
  if (f) addFeed(f, `${name} annettu`); else if (S.ready) toast(`${name} on jo kirjattu`);
}
if (loadFailed) toast('Tallennettuja tietoja ei voitu lukea.');
})();
