/* Nomps – käyttöliittymä. Tiedot pysyvät tässä laitteessa, ellei käyttäjä jaa niitä perheelle. */
'use strict';
(async () => {
const L = window.Logic, KEY = 'mauno-v1', API = 'https://nomps.concentricapp.com';
const $ = id => document.getElementById(id), app = $('app');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const { T, LANG, LOC, SEP, COUNTRY, dayMonth } = Kielet;
const nf = (n, d = 1) => Number(n).toLocaleString(LOC, { maximumFractionDigits: d });
const hm = t => new Date(t).toLocaleTimeString(LOC, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
const dot = s => s.replace(':', SEP);
const date = t => { const d = new Date(t); return dayMonth(d.getDate(), d.getMonth() + 1); };
const KLO = t => T('Klo {0}', t);
const clone = o => JSON.parse(JSON.stringify(o));

/* ---------- puhelimen toiminnot (Capacitor); selaimessa korvataan kevyesti ---------- */
const cap = window.Capacitor, native = !!cap?.isNativePlatform?.(), plug = n => native ? cap.Plugins?.[n] : null;
const Prefs = plug('Preferences'), Notif = plug('LocalNotifications'), Widget = cap?.isPluginAvailable?.('Widget') ? plug('Widget') : null;
const load = async () => { const v = Prefs ? (await Prefs.get({ key: KEY })).value : localStorage.getItem(KEY); return v ? JSON.parse(v) : null; };
const write = async v => { if (Prefs) await Prefs.set({ key: KEY, value: v }); else localStorage.setItem(KEY, v); };
/** Widget lukee oman avaimensa, joten sen ei tarvitse tuntea koko tilaa. */
async function updateWidget() {
  if (!Widget) return;
  const data = S.ready && S.pets.length ? JSON.stringify(L.widget(S, Date.now(), f => S.fam && f.by && f.by !== S.fam.me ? who(f.by) : '')) : null;
  if (data) await Prefs.set({ key: 'widget', value: data }); else await Prefs.remove({ key: 'widget' });
  await Widget.refresh(data ? { data } : {});
}
/** Kertoo palvelimelle, mihin puhelimeen perheen ilmoitukset lähetetään. Tunnus voi vaihtua, joten tarkistetaan joka käynnistyksellä. */
async function sharePush() {
  if (!Widget || !S.fam || cap.getPlatform() !== 'android') return;
  const fam = S.fam, { token } = await Widget.pushToken(); if (!token || token === fam.push) return;
  await call('push', { token }, fam.token); if (S.fam?.token === fam.token) { S.fam.push = token; persist(); }
}

const KEEP_DAYS = 365;
const EMPTY = { pets: [], remind: true, fam: null, ready: false };
let S = clone(EMPTY), loadFailed = false;
try { const d = await load(); if (d) S = { ...clone(EMPTY), ...L.migrate(d) }; } catch (e) { console.warn(e); loadFailed = true; }
/** Valittu lemmikki. Kun lemmikkejä on yksi, se on aina valittuna; muuten null tarkoittaa kaikkien näkymää. */
let cur = null;
const many = () => S.pets.length > 1, byId = id => S.pets.find(p => p.id === id), P = () => many() ? byId(cur) : S.pets[0];
const stockOf = p => L.stock(p, Date.now(), S.pets), names = (pets = S.pets) => L.list(pets.map(p => p.dog.name));
const eaten = () => many() ? T('ovatko {0} jo syöneet', names()) : T('onko {0} jo syönyt', names());

let queue = Promise.resolve();
/** Tallentaa tilan ja ajastaa ilmoitukset uudelleen. Kirjoitukset jonossa, jotta vanha tila ei jää viimeiseksi. */
function save() { syncSoon(); return persist(); }
function persist() {
  const v = JSON.stringify(S);
  queue = queue.then(() => write(v)).catch(e => { console.warn(e); toast(T('Tallennus epäonnistui. Yritä uudelleen.')); }).then(() => updateWidget().catch(console.warn)).then(schedule).catch(e => console.warn(e));
  return queue;
}
let scheduling = Promise.resolve();
const schedule = () => scheduling = scheduling.catch(() => {}).then(doSchedule);
async function doSchedule() {
  if (!Notif) return;
  await Notif.registerActionTypes({ types: [{ id: 'ateria', actions: [{ id: 'annettu', title: T('Annettu'), foreground: true }] }] });
  // Annetun aterian muistutus pois näkyvistä
  const now = Date.now(), done = S.pets.flatMap(p => p.meals.flatMap((m, i) => { const t = L.at(now, 0, ...m.time.split(':').map(Number)); return L.doneFeed(p, L.ymd(now), i) ? [L.notifId(t, i, p.id), L.lateId(t, i, p.id)] : []; }));
  for (const p of S.pets) for (const c of p.care || []) if (c.last?.d === L.ymd(now)) done.push(L.careId(c, c.last.d, p.id));
  if (done.length) await Notif.removeDeliveredNotificationsById({ ids: done });
  const { notifications: old } = await Notif.getPending();
  const on = S.ready && (await Notif.checkPermissions()).display === 'granted', list = on ? L.notifications({ ...S, free: !pro() }, Date.now()) : [], keep = new Set(list.map(n => n.id));
  // Perutaan vain tarpeettomat. Samat tunnukset korvautuvat, joten muistutukset eivät ole hetkeäkään poissa.
  const gone = old.filter(n => !keep.has(n.id)); if (gone.length) await Notif.cancel({ notifications: gone.map(n => ({ id: n.id })) });
  if (list.length) await Notif.schedule({ notifications: list.map(n => ({ id: n.id, title: n.title, body: n.body, channelId: 'ruoka', ...(n.extra && { extra: n.extra, actionTypeId: 'ateria' }), isExactNotification: false, schedule: { at: new Date(n.at), allowWhileIdle: true } })) });
}
async function askPermission() {
  if (!Notif) return;
  const p = await Notif.requestPermissions();
  if (cap.getPlatform() === 'android') await Notif.createChannel({ id: 'ruoka', name: T('Ruokamuistutukset'), importance: 4, visibility: 1 });
  if (p.display !== 'granted') toast(T('Ilmoitukset jäivät pois. Voit sallia ne puhelimen asetuksista.'));
}

/* ---------- perhe ---------- */
let syncing = null, again = false, offline = false, syncTimer;
async function call(name, body = {}, token = S.fam?.token) {
  let r; try { r = await fetch(`${API}/api/${name}`, { method: 'POST', headers: { 'content-type': 'application/json', ...(token && { authorization: `Bearer ${token}` }) }, body: JSON.stringify(body), signal: AbortSignal.timeout(12000) }); }
  catch { throw Object.assign(new Error('verkko'), { code: 'verkko' }); }
  const d = await r.json().catch(() => ({})); if (!r.ok) throw Object.assign(new Error(d.error), { code: d.error || 'virhe' }); return d;
}
const NET = T('Ei yhteyttä. Tarkista verkko ja yritä uudelleen.');
const syncSoon = () => { if (!S.fam) return; clearTimeout(syncTimer); syncTimer = setTimeout(sync, 200); };
/** Vaihtaa muutokset perheen kanssa. Palauttaa true, kun kaikki on perillä. */
function sync() { if (!S.fam) return Promise.resolve(false); if (syncing) { again = true; return syncing; } return syncing = run().finally(() => { syncing = null; if (again) { again = false; syncSoon(); } }); }
async function run() {
  const token = S.fam.token;
  try {
    for (let i = 0; i < 20; i++) {
      const sent = S.ready ? Sync.diff(S) : [], res = await call('sync', { since: S.fam.rev, push: sent }, token);
      if (S.fam?.token !== token) return false; // perheestä poistuttiin sillä välin
      const old = S.fam.members.map(m => m.id), before = JSON.stringify(S), lost = Sync.merge(S, sent, res), first = !S.ready;
      if (first && S.pets.length) { S.ready = true; try { await askPermission(); } catch (e) { console.warn(e); } }
      S = L.prune(S, Date.now(), KEEP_DAYS); const was = offline; offline = false;
      if (before !== JSON.stringify(S)) persist();
      if (first && S.ready) { render(); toast(T('Olet perheessä. Näet nyt samat ruokinnat.')); } else if (before !== JSON.stringify(S) || was) refresh();
      for (const f of lost) if (f.slot != null && f.by !== S.fam.me) { const p = byId(f.pet); if (p) toast(many() ? T('{0} oli jo antanut: {1}, {2} klo {3}', who(f.by), p.dog.name, L.mealName(p, f.slot).toLowerCase(), hm(f.t)) : T('{0} oli jo antanut: {1} klo {2}', who(f.by), L.mealName(p, f.slot).toLowerCase(), hm(f.t))); }
      const fresh = old.length ? S.fam.members.filter(m => !m.gone && !old.includes(m.id)) : []; if (fresh.length) toast(T('{0} liittyi perheeseen 🎉', L.list(fresh.map(m => m.name))));
      if (!S.ready || !Sync.diff(S).length) { sharePush().catch(console.warn); return true; }
    }
  } catch (e) {
    if (e.code === 'ei-perhetta' && S.fam?.token === token) { const kid = S.fam.child; S.fam = null; if (S.ready && !kid) S.left = true; else { S = clone(EMPTY); toast(T('Et ole enää perheessä.')); } D = null; app.oninput = null; view = 'home'; cur = null; closeModal(); persist(); render(); return false; }
    if (e.code !== 'verkko') console.warn('sync', e.code); if (!offline) { offline = true; refresh(); }
  }
  return false;
}
const who = id => S.fam?.members.find(m => m.id === id)?.name || T('Joku');
const byTxt = f => !S.fam || !f.by ? '' : ` · ${f.by === S.fam.me ? T('sinä') : esc(who(f.by))}`;
const nameField = () => input(T('Oma nimesi'), 'me', '', `maxlength="30" autocomplete="given-name" placeholder="${T('esim. Äiti')}" required`);
const inviteChild = () => invite(true);
function invite(kid) {
  kid = kid === true; if (S.fam && !kid) { toast(T('Tehdään kutsua…')); return sendInvite(); }
  modal(kid ? T('Lisää lapsen puhelin') : T('Kutsu perheenjäsen'), `${kid ? `<p>${T('Lapsi näkee lemmikit ja voi merkitä ruoan annetuksi. Muuta hän ei voi muuttaa.')}</p>${input(T('Lapsen nimi tai lempinimi'), 'kid', '', 'maxlength="30" autocomplete="off" required')}` : `<p>${T('Näette kumpikin, {0} ja kuka ruoan antoi. Tiliä ei tarvita.', esc(eaten()))}</p>`}${S.fam ? '' : nameField()}${kid ? `<label class="chk"><input type="checkbox" name="ok" required><span>${T('Olen lapsen huoltaja. Nimen ja ruokintakirjaukset saa tallentaa.')}</span></label>` : ''}<p class="note">${T('Lemmikkien tiedot, kirjaukset ja nimesi tallentuvat silloin myös palvelimelle EU:hun.')}</p>`, T('Tee kutsu'), v => {
    const name = kid ? v.kid.trim() : ''; if ((kid && !name) || (!S.fam && !v.me.trim())) return false; if (S.fam) return sendInvite(name);
    return (async () => { try { const r = await call('perhe', { name: v.me }, null);
      for (const p of S.pets) p.feeds = p.feeds.map(f => f.slot == null ? f : { ...f, id: `${f.day}:${f.slot}` }); S.fam = { token: r.token, me: r.me, rev: 0, seen: {}, members: [{ id: r.me, name: v.me.trim(), gone: 0 }] };
      await persist(); render(); return sendInvite(name); } catch (e) { toast(NET); return false; } })(); });
}
async function sendInvite(kid) {
  try {
    if (!await sync()) throw 0;
    const { code } = await call('kutsu', kid ? { child: true, name: kid } : {}); if (kid && !code.startsWith(KID)) { toast(T('Lapsen kutsu ei onnistu juuri nyt. Yritä myöhemmin uudelleen.')); return false; }
    const url = `${API}/k/${code}`, text = kid ? T('{0}, avaa tämä omalla puhelimellasi, niin näet, {1}: {2}', kid, eaten(), url) : T('Liity perheeseen Nomps-sovelluksessa, niin näet, {0}: {1}', eaten(), url), Share = plug('Share');
    modal(T('Kutsu on valmis'), kid ? `<p>${T('Asenna Nomps lapsen puhelimeen, lähetä linkki sinne ja avaa se. Lapsen ei tarvitse kirjoittaa mitään.')}</p><p class="note">${T('Linkki toimii viikon ja yhdelle puhelimelle.')}</p>` : `<p>${T('Lähetä linkki perheenjäsenelle. Hän asentaa Nompsin, avaa linkin ja on mukana.')}</p><p class="note">${T('Linkki toimii viikon ja yhdelle puhelimelle. Samalla tavalla saat tiedot omaan uuteen puhelimeesi.')}</p>`, T('Lähetä linkki'), () => {
      // Ikkuna sulkeutuu vasta, kun linkki on lähetetty, joten peruttu jako ei hukkaa kutsua.
      const me = modalNo, copy = !Share && !navigator.share;
      (Share ? Share.share({ text, dialogTitle: T('Lähetä kutsu') }) : copy ? navigator.clipboard.writeText(text) : navigator.share({ text })).then(() => { if (me === modalNo) closeModal(); toast(copy ? T('Linkki kopioitu') : T('Näet täällä, kun {0} on liittynyt.', kid || T('perheenjäsen'))); }, () => {}); return false; }, el => { el.querySelector('#mNo').textContent = T('Sulje'); });
    return true;
  } catch { toast(NET); return false; }
}
/** Kutsun koodi linkistä, koko viestistä tai pelkästä koodista. */
const KID = 'lapsi-', codeOf = t => (/\/k\/([\w-]{16,64})/.exec(t) || /^\s*([\w-]{16,64})\s*$/.exec(t))?.[1];
function join(code) {
  if (S.fam) return toast(T('Olet jo perheessä. Poistu siitä ensin asetuksista.'));
  const kid = code?.startsWith(KID);
  modal(kid ? T('Tästä tulee lapsen puhelin') : T('Liity perheeseen'), `${code ? '' : input(T('Kutsulinkki'), 'link', '', 'autocomplete="off" placeholder="https://…" required')}${kid ? `<p>${T('Näet lemmikit ja voit painaa nappia, kun annat ruoan.')}</p>` : code ? nameField() : nameField().replace(' required', '')}${S.ready ? `<p class="note">${T('Tämän puhelimen tiedot ({0}) korvataan perheen tiedoilla.', esc(names()))}</p>` : ''}`, T('Liity'), v => {
    const c = code || codeOf(v.link); if (!c) { toast(T('Linkki ei näytä oikealta.')); return false; } if (!c.startsWith(KID) && !v.me.trim()) { toast(T('Kirjoita oma nimesi.')); return false; }
    return (async () => { try { const r = await call('liity', { code: c, name: v.me || '' }, null);
      S = { ...clone(EMPTY), fam: { token: r.token, me: r.me, rev: 0, seen: {}, members: [], ...(r.child && { child: true }) } }; D = null; step = 0; view = 'home'; cur = null; app.oninput = null; await persist(); render(); sync(); }
      catch (e) { toast(e.code === 'kutsu' ? T('Kutsu on vanhentunut tai jo käytetty. Pyydä uusi.') : e.code === 'taynna' ? T('Perhe on täynnä.') : NET); return false; } })(); });
}
const waiting = () => { app.innerHTML = `<h1>${T('Haetaan perheen tietoja…')}</h1><p class="note">${T('Tähän tarvitaan verkkoyhteys.')}</p><div class="nav"><button class="line" id="cancel">${T('Peruuta')}</button><button class="pri" id="retry">${T('Yritä uudelleen')}</button></div>`; $('retry').onclick = () => sync().then(ok => { if (!ok) toast(NET); }); $('cancel').onclick = () => { call('poistu').catch(() => {}); S = clone(EMPTY); persist(); render(); }; };
const famCard = () => !S.fam ? `<section class="card" id="fam"><h2>${T('Perhe')}</h2><p class="note">${T('Näette kaikki, onko ruoka jo annettu ja kuka sen antoi.')}</p><button class="pri" data-act="invite">${T('Kutsu perheenjäsen')}</button><button class="line" data-act="inviteChild">${T('Lisää lapsen puhelin')}</button><button class="line" data-act="join">${T('Sain kutsun')}</button></section>`
  : `<section class="card" id="fam"><h2>${T('Perhe')}</h2>${S.fam.members.filter(m => !m.gone).map(m => `<div class="row"><span>${m.id === S.fam.me ? T('{0} (sinä)', esc(m.name)) : m.child ? T('{0} (lapsi)', esc(m.name)) : esc(m.name)}</span>${m.id === S.fam.me ? '' : `<button class="line" data-kick="${esc(m.id)}" aria-label="${T('Poista {0}', esc(m.name))}">${T('Poista')}</button>`}</div>`).join('')}${S.fam.members.filter(m => !m.gone).length < 2 ? `<p class="note">${T('Kukaan muu ei ole vielä liittynyt. Kutsu toimii viikon ja yhdelle puhelimelle.')}</p>` : ''}<button class="pri" data-act="invite">${T('Kutsu perheenjäsen')}</button><button class="line" data-act="inviteChild">${T('Lisää lapsen puhelin')}</button><button class="line danger" data-act="leave">${T('Poistu perheestä')}</button></section>`;
const kick = id => modal(T('Poistetaanko {0} perheestä?', who(id)), `<p>${T('Hän ei enää näe uusia ruokintoja. Hänen vanhat kirjauksensa jäävät.')}</p>`, T('Poista'), () => { call('poistu', { id }).then(sync).then(() => { if (view === 'settings') settings(); }).catch(() => toast(NET)); });

/* ---------- ilmoituspalkki ja ikkuna ---------- */
let timer, undo = null;
function toast(txt, fn) { $('toastTxt').textContent = txt; undo = fn || null; $('toastUndo').hidden = !fn; $('toast').hidden = false; clearTimeout(timer); timer = setTimeout(() => { $('toast').hidden = true; }, 6000); }
document.documentElement.lang = LANG; $('toastUndo').textContent = T('Kumoa');
$('toastUndo').onclick = () => { const f = undo; undo = null; $('toast').hidden = true; f?.(); };
let back = null, busy = false, modalNo = 0;
function modal(title, html, ok, onOk, extra) {
  const me = ++modalNo; busy = false; back = document.activeElement; $('toast').hidden = true;
  $('modalForm').innerHTML = `<h2 id="modalTitle">${esc(title)}</h2>${html}<div class="acts"><button type="button" class="line" id="mNo">${T('Peruuta')}</button><button class="pri">${esc(ok)}</button></div>`;
  $('modal').hidden = false; $('mNo').onclick = dismiss; extra?.($('modalForm'));
  ($('modalForm').querySelector('input') || $('mNo')).focus();
  $('modalForm').onsubmit = e => { e.preventDefault(); if (busy) return; const r = onOk(Object.fromEntries(new FormData(e.target))); if (!r?.then) { if (r !== false) closeModal(); return; }
    // Verkkoa odottaessa ikkuna pysyy auki, joten virheen jälkeen kirjoitettu ei katoa.
    const b = $('modalForm').querySelector('.acts .pri'), t = b.textContent; busy = b.disabled = $('mNo').disabled = true; b.textContent = T('Hetki…');
    r.catch(() => false).then(done => { if (me !== modalNo) return; busy = b.disabled = $('mNo').disabled = false; b.textContent = t; if (done !== false) closeModal(); }); };
}
function closeModal() { busy = false; modalNo++; $('modal').hidden = true; back?.focus?.(); }
const dismiss = () => { if (!busy) closeModal(); };
$('modal').onclick = e => { if (e.target === $('modal')) dismiss(); };
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('modal').hidden) dismiss(); });

const field = (label, name, val, unit = '', extra = '') => `<label class="f">${label}<span class="unit" style="display:block"><input name="${name}" inputmode="decimal" autocomplete="off" value="${esc(val ?? '')}" ${extra}>${unit ? `<span>${unit}</span>` : ''}</span></label>`;
const input = (label, name, val, extra = '') => `<label class="f">${label}<input name="${name}" value="${esc(val ?? '')}" ${extra}></label>`;
const chips = (name, opts, sel) => `<div class="chips" data-chips="${name}">${opts.map(([v, l]) => `<button type="button" class="chip" data-v="${v}" aria-pressed="${String(v) === String(sel)}">${l}</button>`).join('')}</div>`;
const check = (name, on, txt) => `<label class="chk"><input type="checkbox" name="${name}" ${on ? 'checked' : ''}><span>${txt}</span></label>`;
const comma = v => v == null ? '' : String(v).replace('.', ',');
/** Kupit näkyvät kuppeina, ja grammat vain, kun kupin paino tiedetään. */
const gTxt = (p, { g, cups, est }) => cups ? `${L.cupTxt(cups)}${est ? '' : ` · ${nf(g, 0)} g`}` : `${nf(g, 0)} g${p.food.dl ? ` · ${nf(g / p.food.dl)} dl` : ''}`;
const ava = dog => dog.photo ? `<img src="${esc(dog.photo)}" alt="">` : L.isCat(dog) ? '🐱' : '🐶';

/* ---------- etusivu ---------- */
let view = 'home', shownDay = L.ymd(Date.now());
function render() {
  if (DOCS[view] && !S.fam?.child) return docView();
  if (!S.ready) return S.fam ? waiting() : wizard();
  if (S.fam?.child) return childView();
  if (view === 'add' || !S.pets.length) return wizard();
  if (cur && !P()) cur = null;
  if (view === 'settings') return settings();
  if (view === 'premium') return premium();
  if (view === 'history' && P()) return historyView();
  P() ? home() : all();
}
/** Seuraava ateria, jonka aika ei ole vielä ohi. */
const nextMeal = (p, day) => p.meals.map((m, i) => i).filter(i => !L.doneFeed(p, day, i) && mealAt(p.meals[i]) + 36e5 >= Date.now()).sort((a, b) => p.meals[a].time < p.meals[b].time ? -1 : 1)[0] ?? -1;
const status = (p, day) => { const n = nextMeal(p, day), now = Date.now(); return n < 0 ? (p.meals.every((_, i) => L.doneFeed(p, day, i)) ? T('Kaikki ruoat annettu tänään') : p.meals.some((m, i) => !L.doneFeed(p, day, i) && isLate(p, m, now)) ? T('Ruokaa ei ole vielä kirjattu') : T('Huomenna uusi päivä')) : T('Seuraavaksi {0} klo {1}', L.mealName(p, n).toLowerCase(), dot(p.meals[n].time)); };
const mealAt = m => L.at(Date.now(), 0, ...m.time.split(':').map(Number));
/** Ennen sovelluksen käyttöönottoa olleita aterioita ei moitita kirjaamatta jääneiksi. */
const isLate = (p, m, now) => now > mealAt(m) + 36e5 && !(p.began > mealAt(m));
/** `mini`: kaikkien näkymän pieni nappi, jossa määrä on ajan perässä. */
const mealBtns = (p, day, now, mini) => p.meals.map((m, i) => { const f = L.doneFeed(p, day, i), late = !f && isLate(p, m, now);
  return `<button class="meal ${f ? 'done' : ''} ${late ? 'late' : ''}" data-meal="${i}" data-pet="${esc(p.id)}"${many() ? ` aria-label="${esc(f ? T('{0}, {1}, annettu klo {2}', p.dog.name, L.mealName(p, i), hm(f.t)) : T('{0}, {1}, klo {2}, ei vielä annettu', p.dog.name, L.mealName(p, i), dot(m.time)))}"` : ''}><span class="ic">${f ? '✅' : L.TYPES[p.food.type].ic}</span><span class="t">${L.mealName(p, i)}<small>${mini ? (f ? `${KLO(hm(f.t))}${byTxt(f)}` : `${late ? T('Ei kirjattu') : KLO(dot(m.time))} · ${m.cups ? L.cupTxt(m.cups).replace(' ', '\u00a0') : `${nf(L.mealG(m, day), 0)}\u00a0g`}`) : f ? `${T('Annettu klo {0}', hm(f.t))}${byTxt(f)}` : late ? T('Klo {0}, ei vielä kirjattu', dot(m.time)) : KLO(dot(m.time))}</small></span>${mini ? '' : `<span class="g">${gTxt(p, f || L.portion(p, i, day)).replace(' · ', '<br>')}</span>`}</button>`; }).join('');
const lowBar = (p, who = '') => { const st = stockOf(p); return st?.low ? `<div class="alert"><span>${st.days < 1 ? who ? T('{0}: ruoka on lopussa.', esc(who)) : T('Ruoka on lopussa.') : who ? T('{0}: ruoka loppuu noin {1} päivässä.', esc(who), st.days) : T('Ruoka loppuu noin {0} päivässä.', st.days)}</span><button data-act="bag" data-pet="${esc(p.id)}">${T('Lisää ruokaa')}</button></div>` : ''; };
const famBars = () => `${S.left ? `<div class="alert" role="alert"><span><b>${T('Et ole enää perheessä.')}</b><br>${T('Muut eivät näe kirjauksiasi, etkä sinä heidän. Tiedot jäivät tähän puhelimeen.')}</span><button data-act="seen">${T('Selvä')}</button></div>` : ''}
    ${S.fam && offline ? `<p class="note" role="status">${T('📴 Ei yhteyttä. Kirjaukset lähtevät perheelle, kun verkko palaa.')}</p>` : ''}`;
const famAsk = () => !S.fam && !S.noFam ? `<section class="card"><h2>${T('Ruokitteko yhdessä?')}</h2><p class="note">${T('Kutsu perhe mukaan, niin kaikki näkevät, onko ruoka jo annettu.')}</p><div class="acts"><button class="line" data-act="noFam">${T('Ei nyt')}</button><button class="pri" data-act="invite">${T('Kutsu')}</button></div></section>` : '';
const firstHint = () => S.pets.some(p => p.feeds.length) ? '' : `<p class="note" style="text-align:center">${T('Paina ateriaa, kun olet antanut ruoan.')}</p>`;
const ADD = `<button class="line" data-act="add">${T('＋ Lisää koira tai kissa')}</button>`;
const GEAR = `<button class="icon" data-go="settings" aria-label="${T('Asetukset')}">⚙️</button>`, BACK = `<button class="icon" data-go="home" aria-label="${T('Takaisin')}">←</button>`;
/** Lapsen näkymä: vain lemmikit ja isot napit. Annettu on vihreä, antamatta oleva valkoinen. */
function childView() {
  const now = Date.now(), day = shownDay = L.ymd(now), open = S.pets.some(p => p.meals.some((_, i) => !L.doneFeed(p, day, i)));
  app.innerHTML = `<h1>${!S.pets.length ? T('Ei vielä lemmikkejä') : open ? T('Kuka saa ruokaa?') : T('Kaikki ovat syöneet! 🎉')}</h1>${famBars()}
    ${S.pets.map(p => `<section class="card"><div class="who"><span class="ava">${ava(p.dog)}</span><span><b>${esc(p.dog.name)}</b></span></div>${p.meals.map((m, i) => { const f = L.doneFeed(p, day, i);
      return `<button class="kid ${f ? 'given' : ''}" data-meal="${i}" data-pet="${esc(p.id)}" aria-label="${esc(f ? T('{0}, {1}, annettu klo {2}', p.dog.name, L.mealName(p, i), hm(f.t)) : T('{0}, {1}, klo {2}, ei vielä annettu', p.dog.name, L.mealName(p, i), dot(m.time)))}"><span class="ic">${f ? '✅' : L.TYPES[p.food.type].ic}</span><span class="t">${L.mealName(p, i)}<small>${f ? `${T('Annettu! Klo {0}', hm(f.t))}${byTxt(f)}` : `${KLO(dot(m.time))} · ${gTxt(p, L.portion(p, i, day))}`}</small></span></button>`; }).join('')}</section>`).join('')}
    ${open ? `<p class="note" style="text-align:center">${T('Paina nappia, kun olet antanut ruoan.')}</p>` : ''}<button class="line" data-act="notifs">${T('🔔 Muistutukset')}</button><button class="quiet" data-act="adult">${T('Aikuiselle')}</button>`;
}
function childMeal(p, i) {
  const f = L.doneFeed(p, shownDay, i), name = L.mealName(p, i);
  if (!f) return addFeed(p, { slot: i, ...L.portion(p, i, shownDay) }, T('{0} annettu. Hienoa!', name));
  if (f.by !== S.fam.me) return toast(label(p, T('{0} on jo annettu. Älä anna uudestaan.', name)));
  modal(label(p, T('{0} on jo annettu', name)), `<p>${T('Painoitko vahingossa?')}</p>`, T('En antanut ruokaa'), () => delFeed(p.id, f.id, T('Kirjaus poistettu')));
}
/* ---------- ilmoitukset: jokainen puhelin valitsee omansa ---------- */
const NOTIFS = { meal: [T('Ruoka-ajat'), T('Kun on aika antaa ruoka')], late: [T('Antamatta jäänyt ruoka'), T('Jos ruokaa ei ole kirjattu tunnin kuluttua')], care: [T('Hoito'), T('Lääkkeet, madotus, rokotukset ja kynnet')], stock: [T('Ruoka loppuu'), T('Ajoissa ennen kuin pussi on tyhjä')], news: [T('Perheen kirjaukset'), T('Kun joku muu antaa ruoan tai merkitsee hoidon')] };
const notifRows = () => `${L.KINDS.filter(k => pro() || k !== 'stock').filter(k => k !== 'news' || (S.fam && cap?.getPlatform?.() !== 'ios')).map(k => `<label class="chk"><input type="checkbox" data-notif="${k}" ${L.wants(S, k) ? 'checked' : ''}><span>${NOTIFS[k][0]}<small>${NOTIFS[k][1]}</small></span></label>`).join('')}${pro() || S.fam?.child ? '' : `<button type="button" class="line" data-go="premium">${T('🔒 Muistutus ruoan loppumisesta kuuluu Premiumiin')}</button>`}<p class="miss" id="nBlock" role="status"></p>`;
/** Jos puhelin estää ilmoitukset, valinnoista ei ole apua, joten se kerrotaan. */
async function notifBlock() { if (Notif && $('nBlock') && (await Notif.checkPermissions()).display === 'denied' && $('nBlock')) $('nBlock').textContent = T('Puhelin estää ilmoitukset. Salli ne puhelimen asetuksista: Sovellukset, Nomps, Ilmoitukset.'); }
document.addEventListener('change', async e => { const k = e.target.dataset?.notif; if (!k) return; const on = e.target.checked;
  L.setWant(S, k, on); if (D && k === 'meal') D.remind = D0.remind = on;
  if (on) try { await askPermission(); } catch (x) { console.warn(x); } persist(); notifBlock().catch(console.warn); });
/** Laskutehtävä pitää pienen lapsen poissa aikuisen toiminnoista. */
function adult() {
  const n = () => 6 + Math.floor(Math.random() * 4), a = n(), b = n();
  modal(T('Vain aikuiselle'), input(T('Paljonko on {0} × {1}?', a, b), 'x', '', 'inputmode="numeric" autocomplete="off" required'), T('Jatka'), v => {
    if (Number(v.x) !== a * b) { toast(T('Väärin. Pyydä aikuinen avuksi.')); return; }
    setTimeout(() => modal(T('Lapsen puhelin'), `<p>${T('Voit poistaa perheen tiedot tästä puhelimesta. Aikuinen voi kutsua lapsen myöhemmin uudestaan.')}</p>${PRIVACY}`, T('Poista tiedot'), () => { call('poistu').then(() => { S = clone(EMPTY); cur = null; persist(); render(); }).catch(() => toast(NET)); }), 0); });
}
const PRIVACY = `<a class="link" href="${API}/tietosuoja" target="_blank" rel="noopener">${T('Tietosuojaseloste')}</a>`;

/* ---------- Premium: tilausnäkymä, ehdot, historia ja paino ----------
   Lukot ja ostaminen kytkeytyvät päälle vasta, kun kauppalaskutus on rakennettu. Siihen asti kaikki on auki kaikille. */
const SHOP = window.NOMPS_SHOP === true, pro = () => !SHOP || !!S.pro;
const PLANS = { yksin: { name: T('Yksin'), who: T('Premium omaan puhelimeesi'), kk: 2.99, v: 19.99 }, perhe: { name: T('Perhe'), who: T('Premium kaikille perheen puhelimille'), kk: 4.99, v: 29.99 } };
const eur = x => LANG === 'en' ? `€${x.toFixed(2)}` : `${x.toFixed(2).replace('.', ',')} €`, saved = p => p.kk * 12 - p.v, savePct = p => Math.floor(saved(p) / (p.kk * 12) * 100);
let plan = 'perhe', term = 'v', trail = [], shown = 30;
const show = to => { if (S.ready) D = null; app.oninput = null; shown = 30; view = to; render(); scrollTo(0, 0); };
/** Alanäkymästä palataan sinne, mistä tultiin. */
const go = to => { if (view !== to) trail.push(view === 'add' ? 'home' : view); show(to); }, goBack = () => show(trail.pop() || 'home');
const UP = `<button class="icon" data-act="back" aria-label="${T('Takaisin')}">←</button>`;
const COMPARE = [[T('Lemmikkejä'), '1', T('Kaikki')], [T('Ruokinnan kirjaus ja perhejako'), '✓', '✓'], [T('Ruokalista ja viivakoodi'), '✓', '✓'], [T('Ruoka- ja hoitomuistutukset'), '✓', '✓'], [T('Ilmoitus, kun muu perhe kirjaa'), '✓', '✓'], [T('Muistutus, kun ruoka loppuu'), '–', '✓'], [T('Painon seuranta'), '–', '✓'], [T('Historia'), T('{0} päivää', 30), T('1 vuosi')]];
const yes = v => v === '✓' ? `<span aria-label="${T('kuuluu')}">✓</span>` : v === '–' ? `<span aria-label="${T('ei kuulu')}">–</span>` : v;
function premium() {
  const p = PLANS[plan], opt = (k, title, big, small, badge = '') => `<button type="button" class="plan ${k === 'v' ? 'best' : ''}" data-term="${k}" aria-pressed="${term === k}">${badge}<span><b>${title}</b><small>${small}</small></span><strong>${big}</strong></button>`;
  app.innerHTML = `<header class="top">${UP}<div><h1>Nomps Premium</h1></div></header>
    <p>${T('Kaikki lemmikit, paino ja ruokavarasto samassa paikassa.')}</p>
    <div class="chips" data-plan>${Object.entries(PLANS).map(([k, x]) => `<button type="button" class="chip" data-v="${k}" aria-pressed="${k === plan}">${x.name}</button>`).join('')}</div>
    <p class="note" style="text-align:center">${p.who}</p>
    ${opt('v', T('Vuosi'), `${eur(p.v)}<small>${T('vuodessa')}</small>`, T('Säästät {0} vuodessa', eur(saved(p))), `<em>${T('Säästä {0} %', savePct(p))}</em>`)}
    ${opt('kk', T('Kuukausi'), `${eur(p.kk)}<small>${T('kuukaudessa')}</small>`, T('Vuodessa yhteensä {0}', eur(p.kk * 12)))}
    <button class="pri buy" data-act="buy" ${SHOP ? '' : 'disabled'}>${SHOP ? term === 'v' ? T('Tilaa, {0} vuodessa', eur(p[term])) : T('Tilaa, {0} kuukaudessa', eur(p[term])) : T('Tulossa pian')}</button>
    ${SHOP ? '' : `<p class="alert">${T('Ostaminen avautuu, kun Nomps on sovelluskaupassa. Siihen asti kaikki Premium-ominaisuudet ovat käytössäsi ilmaiseksi.')}</p>`}
    <button class="line" data-act="back">${T('Jatka ilmaisella')}</button>
    <p class="note">${term === 'v' ? T('Tilaus uusiutuu automaattisesti vuoden välein samaan hintaan ({0}), kunnes perut sen. Voit perua milloin vain sovelluskaupan tilauksista, ja Premium toimii maksetun kauden loppuun. Nompsia voi käyttää myös ilman tilausta.', eur(p[term])) : T('Tilaus uusiutuu automaattisesti kuukauden välein samaan hintaan ({0}), kunnes perut sen. Voit perua milloin vain sovelluskaupan tilauksista, ja Premium toimii maksetun kauden loppuun. Nompsia voi käyttää myös ilman tilausta.', eur(p[term]))}</p>
    <section class="card"><table class="cmp"><thead><tr><th><span class="vh">${T('Ominaisuus')}</span></th><th>${T('Ilmainen')}</th><th>Premium</th></tr></thead><tbody>${COMPARE.map(([t, a, b]) => `<tr><th>${t}</th><td>${yes(a)}</td><td>${yes(b)}</td></tr>`).join('')}</tbody></table></section>
    <div class="links">${docLinks()}<a class="link" href="https://play.google.com/store/account/subscriptions" target="_blank" rel="noopener">${T('Hallitse tai peru tilaus')}</a></div>`;
  app.querySelector('[data-plan]').onclick = e => { const b = e.target.closest('[data-v]'); if (b) { plan = b.dataset.v; premium(); app.querySelector(`[data-v=${plan}]`).focus(); } };
  app.querySelectorAll('[data-term]').forEach(b => b.onclick = () => { term = b.dataset.term; premium(); app.querySelector(`[data-term=${term}]`).focus(); });
}
/** Kauppalaskutus liitetään tähän, kun kehittäjätili on olemassa. */
function buy() { toast(T('Ostaminen ei ole vielä käytössä. Mitään ei veloitettu.')); }
const lock = txt => `<button class="promo" data-go="premium"><span><b>${txt}</b><small>${T('Kuuluu Nomps Premiumiin')}</small></span><span aria-hidden="true">›</span></button>`;
/** Etusivun banneri näkyy vasta viikon käytön jälkeen, ja sen voi sulkea pysyvästi. */
const adBar = () => pro() || S.noAd || !(Date.now() - Math.min(...S.pets.map(p => p.began || 0)) > 7 * L.DAY) ? '' : `<div class="promo"><button class="bare" data-go="premium"><b>Nomps Premium</b><small>${T('Vuositilauksella säästät {0} %', savePct(PLANS.perhe))}</small></button><button class="icon" data-act="noAd" aria-label="${T('Sulje mainos')}">✕</button></div>`;
const premCard = () => `<button class="promo" data-go="premium"><span><b>Nomps Premium</b><small>${SHOP ? S.pro ? T('Käytössä') : T('Vuositilauksella säästät {0} %', savePct(PLANS.perhe)) : T('Tulossa. Nyt kaikki on käytössäsi ilmaiseksi.')}</small></span><span aria-hidden="true">›</span></button>`;
const DOCS = { kayttoehdot: T('Käyttöehdot'), tilausehdot: T('Tilausehdot') };
const docLinks = () => Object.entries(DOCS).map(([k, t]) => `<button class="link bare" data-go="${k}">${t}</button>`).join('') + PRIVACY;
/** Ehdot ovat sovelluksen mukana, joten ne aukeavat myös ilman verkkoa. */
async function docView() {
  const v = view; app.innerHTML = `<header class="top">${UP}<div><h1>${DOCS[v]}</h1></div></header><div class="doc card" lang="fi"></div>`;
  try { const d = new DOMParser().parseFromString(await (await fetch(`${v}.html`)).text(), 'text/html'); d.querySelector('h1').remove(); if (view === v) { if (LANG !== 'fi') { const n = document.createElement('p'); n.className = 'note'; n.lang = LANG; n.textContent = T('Ehdot ovat toistaiseksi vain suomeksi.'); app.querySelector('.doc').append(n); } app.querySelector('.doc').append(...d.querySelector('main').childNodes); } } catch (e) { console.warn(e); if (view === v) app.querySelector('.doc').textContent = T('Ehtoja ei voitu avata.'); }
}
const weightChart = w => { if (w.length < 2) return ''; const t = w.map(x => +new Date(`${x[0]}T12:00`)), k = w.map(x => x[1]), lo = Math.min(...k), hi = Math.max(...k), X = i => 8 + (t[i] - t[0]) / (t.at(-1) - t[0]) * 304, Y = i => 82 - (hi > lo ? (k[i] - lo) / (hi - lo) : .5) * 64;
  return `<svg viewBox="0 0 320 92" role="img" aria-label="${T('Paino {0} kilosta {1} kiloon', nf(k[0]), nf(k.at(-1)))}"><polyline points="${w.map((_, i) => `${X(i).toFixed(1)},${Y(i).toFixed(1)}`).join(' ')}" fill="none" stroke="var(--pri)" stroke-width="3" stroke-linejoin="round"/>${w.map((_, i) => `<circle cx="${X(i).toFixed(1)}" cy="${Y(i).toFixed(1)}" r="4.5" fill="var(--pri)"/>`).join('')}</svg><div class="row note"><span>${fin(w[0][0])} ${nf(k[0])} kg</span><span>${fin(w.at(-1)[0])} ${nf(k.at(-1))} kg</span></div>`; };
function historyView() {
  const p = P(), now = Date.now(), since = L.firstDay(p, now), cap = pro() ? KEEP_DAYS : 30, rows = [], w = p.dog.w || []; let more = false;
  for (let k = 0; k < cap; k++) { const d = L.ymd(L.at(now, -k, 12, 0)); if (d < since) break; if (k >= shown) { more = true; break; }
    const fs = L.feedsOf(p, d), n = p.meals.filter((_, i) => L.doneFeed(p, d, i)).length;
    rows.push(`<div class="day"><span><b>${k ? k === 1 ? T('Eilen') : fin(d) : T('Tänään')}</b><small>${fs.map(f => `${hm(f.t)}${byTxt(f).replace(' · ', ' ')}`).join(', ') || T('Ei kirjauksia')}</small></span><b class="${n >= p.meals.length ? 'ok' : ''}">${n}/${p.meals.length}</b></div>`); }
  const old = !pro() && since < L.ymd(L.at(now, -30, 12, 0));
  app.innerHTML = `<header class="top">${UP}<div><h1>${esc(p.dog.name)}</h1><p class="note">${T('Historia ja paino')}</p></div></header>
    ${pro() ? `<section class="card"><div class="row"><h2>${T('Paino')}</h2><b class="big">${nf(p.dog.kg)} kg</b></div>${weightChart(w) || `<p class="note">${T('Punnitse esimerkiksi kerran kuussa, niin näet muutoksen käyränä.')}</p>`}<button class="line" data-act="weigh">${T('＋ Uusi punnitus')}</button></section>` : lock(T('🔒 Seuraa painoa käyränä'))}
    <section class="card"><h2>${T('Ruokinnat')}</h2>${rows.join('')}${more ? `<button class="line" data-act="more">${T('Näytä lisää')}</button>` : ''}</section>${old ? lock(T('🔒 Näytä koko vuoden historia')) : ''}`;
}

/* ---------- hoito: lääkkeet, madotus, rokotukset ja kynnet ---------- */
const fin = day => { const [y, m, d] = day.split('-').map(Number); return dayMonth(d, m, y === new Date().getFullYear() ? '' : y); };
/** Etusivulla näkyy vain se, mikä on ajankohtaista tänään. */
const careBtns = (p, day) => L.careToday(p, day).map(c => { const k = L.CARE[c.kind], due = c.next && c.next <= day;
  return `<button class="care ${due ? '' : 'done'}" data-care="${esc(c.id)}" data-pet="${esc(p.id)}"><span class="ic">${due ? k.ic : '✅'}</span><span class="t">${esc(L.careName(c))}<small>${due ? (c.next < day ? T('Piti tehdä {0}', fin(c.next)) : T('Tänään klo {0}', dot(c.time))) : `${k.done === 'tehty' ? T('Tehty klo {0}', hm(c.last.t)) : T('Annettu klo {0}', hm(c.last.t))}${byTxt(c.last)}`}</small></span>${due ? `<span class="pill">${T('Merkitse')}</span>` : ''}</button>`; }).join('');
const careCard = p => `<section class="card" id="care"><h2>${T('Hoito')}</h2>${(p.care || []).length ? [...p.care].sort((a, b) => (a.next || '9') < (b.next || '9') ? -1 : 1).map(c => `<button class="who" data-careedit="${esc(c.id)}"><span class="cic">${L.CARE[c.kind].ic}</span><span><b class="s">${esc(L.careName(c))}</b><small>${c.next ? c.last ? T('Seuraavaksi {0} klo {1}, viimeksi {2}', fin(c.next), dot(c.time), fin(c.last.d)) : T('Seuraavaksi {0} klo {1}', fin(c.next), dot(c.time)) : c.last ? T('Tehty, viimeksi {0}', fin(c.last.d)) : T('Tehty')}</small></span><span aria-hidden="true">›</span></button>`).join('') : `<p class="note">${T('Muistutukset lääkkeistä, madotuksesta, rokotuksista ja kynsistä.')}</p>`}<button class="line" data-act="care">${T('＋ Lisää muistutus')}</button></section>`;
function careTap(pid, id) {
  const p = byId(pid), c = p?.care?.find(x => x.id === id); if (!c || L.ymd(Date.now()) !== shownDay) return render();
  const k = L.CARE[c.kind], put = x => { const q = byId(pid); if (q) { q.care = (q.care || []).map(y => y.id === id ? x : y); save(); } render(); };
  // Edellinen tila mukaan, jotta vahingossa merkityn voi perua myös myöhemmin.
  if (c.next && c.next <= shownDay) { const { last, next } = c; put({ ...L.careDone(c, Date.now(), S.fam?.me), old: { next, ...(last && { last }) } }); return toast(label(p, k.done === 'tehty' ? T('{0} tehty', L.careName(c)) : T('{0} annettu', L.careName(c))), () => put(c)); }
  modal(label(p, k.done === 'tehty' ? T('{0} on jo tehty', L.careName(c)) : T('{0} on jo annettu', L.careName(c))), `<p>${T('Painoitko vahingossa?')}</p>`, T('Poista merkintä'), () => { const { old, last, ...rest } = c; put({ ...rest, ...(old || { next: shownDay }) }); });
}
function careEdit(id) {
  const p = P(), pid = p.id, c = (p.care || []).find(x => x.id === id), x = c || { kind: 'laake', name: '', next: L.ymd(Date.now()), time: '09:00', every: '1d' };
  const sel = (label, name, opts, v) => `<label class="f">${label}<select name="${name}">${opts.map(([k, t]) => `<option value="${k}" ${k === v ? 'selected' : ''}>${t}</option>`).join('')}</select></label>`;
  modal(c ? T('Muokkaa muistutusta') : T('Uusi muistutus'), `${sel(T('Mitä?'), 'kind', Object.entries(L.CARE).map(([k, t]) => [k, `${t.ic} ${t.name}`]), x.kind)}${input(T('Nimi (vapaaehtoinen)'), 'name', x.name, `maxlength="40" autocomplete="off" placeholder="${T('esim. valmisteen nimi')}"`)}
    <div class="two">${input(T('Seuraava'), 'next', x.next, `type="date" ${c && !c.next ? '' : 'required'}`)}${input(T('Kello'), 'time', x.time, 'type="time" required')}</div>${sel(T('Toistuu'), 'every', Object.entries(L.EVERY), x.every)}<p class="note">${T('Noudata eläinlääkärin ja pakkauksen ohjetta.')}</p>${c ? `<button type="button" class="line danger" id="cDel">${T('Poista muistutus')}</button>` : ''}`, T('Tallenna'),
    v => { const q = byId(pid); if (!q) return render(); const n = { ...(q.care || []).find(y => y.id === id), id: id || rid().slice(-12), kind: v.kind, name: v.name.trim(), next: v.next, time: v.time, every: v.every };
      q.care = (q.care || []).filter(y => y.id !== n.id).concat(n); save(); render(); if (!L.wants(S, 'care')) toast(T('Hoitomuistutukset ovat pois päältä. Saat ne päälle asetuksista.')); else askPermission().then(schedule).catch(console.warn); },
    el => { if (!c) el.querySelector('[name=kind]').onchange = e => { el.querySelector('[name=every]').value = L.CARE[e.target.value].every; };
      if (c) el.querySelector('#cDel').onclick = () => { closeModal(); const q = byId(pid); if (q) { q.care = q.care.filter(y => y.id !== id); save(); } render(); toast(T('Muistutus poistettu'), () => { const r = byId(pid); if (r) { r.care = (r.care || []).concat(c); save(); } render(); }); }; });
}
/** Kaikki lemmikit samassa näkymässä: jokaisen ateriat kirjataan suoraan tästä. */
function all() {
  const now = Date.now(), day = shownDay = L.ymd(now), open = S.pets.reduce((a, p) => a + p.meals.filter((_, i) => !L.doneFeed(p, day, i)).length, 0);
  app.innerHTML = `<header class="top"><div><h1>${T('Tänään')}</h1><p class="note">${open ? open === 1 ? T('{0} ateria antamatta', open) : T('{0} ateriaa antamatta', open) : T('Kaikki ruoat annettu tänään')}</p></div>${GEAR}</header>
    ${S.pets.filter(p => L.bagOwner(p, S.pets) === p).map(p => lowBar(p, names(L.eaters(p, S.pets)))).join('')}${famBars()}
    ${S.pets.map(p => `<section class="card pet"><button class="who" data-open="${esc(p.id)}"><span class="ava">${ava(p.dog)}</span><span><b>${esc(p.dog.name)}</b><small>${status(p, day)}</small></span><span aria-hidden="true">›</span></button><div class="meals">${mealBtns(p, day, now, true)}</div>${careBtns(p, day)}</section>`).join('')}${firstHint()}${adBar()}
    ${famAsk()}${ADD}`;
}
/** Yhden lemmikin näkymä. */
function home() {
  const p = P(), now = Date.now(), day = shownDay = L.ymd(now), cup = L.isCup(p), given = cup ? L.givenCups(p, day) : L.givenG(p, day), total = cup ? L.cupsDay(p) : L.dayG(p), st = stockOf(p), pals = L.eaters(p, S.pets).filter(x => x !== p), weigh = [p, ...pals].some(L.isEst);
  const extra = L.feedsOf(p, day).filter(f => f.slot == null || f.slot >= p.meals.length);
  const WD = [T('su'), T('ma'), T('ti'), T('ke'), T('to'), T('pe'), T('la')], since = L.firstDay(p, now), week = Array.from({ length: 7 }, (_, k) => { const t = L.at(now, k - 6, 12, 0), d = L.ymd(t); if (d < since) return `<div>${WD[new Date(t).getDay()]}<b class="off" aria-label="${T('ei vielä käytössä')}">–</b></div>`; const n = p.meals.filter((_, i) => L.doneFeed(p, d, i)).length;
    return `<div>${WD[new Date(t).getDay()]}<b class="${n === p.meals.length ? 'ok' : ''}">${n}/${p.meals.length}</b></div>`; }).join('');
  app.innerHTML = `<header class="top">${many() ? `<button class="icon" data-go="all" aria-label="${T('Kaikki lemmikit')}">←</button>` : ''}<div class="ava">${ava(p.dog)}</div><div><h1>${esc(p.dog.name)}</h1><p class="note">${status(p, day)}</p></div>${GEAR}</header>
    ${lowBar(p)}${p.news ? `<div class="alert"><span>${T('Ruoan tiedot löytyivät. Tarkista päivän määrä.')}</span><button data-go="settings">${T('Tarkista')}</button></div>` : ''}${famBars()}
    ${mealBtns(p, day, now)}${firstHint()}${careBtns(p, day)}${adBar()}
    ${many() ? '' : famAsk()}
    <section class="card"><div class="row"><h2>${T('Tänään annettu')}</h2><b>${cup ? T('{0} / {1} kuppia', nf(given, 2), nf(total, 2)) : `${nf(given, 0)} / ${nf(total, 0)} g`}</b></div><div class="bar"><i style="width:${Math.min(100, total ? given / total * 100 : 0)}%"></i></div>
      ${extra.map(f => `<div class="row"><span>${T('Lisäannos klo {0}', hm(f.t))} · ${gTxt(p, f)}${byTxt(f)}</span><button class="line" data-del="${esc(f.id)}">${T('Poista')}</button></div>`).join('')}
      <button class="line" data-act="extra">${T('＋ Kirjaa lisäannos')}</button></section>
    <section class="card"><h2>${T('Ruokaa jäljellä')}</h2>${pals.length ? `<p class="note">${T('Yhteinen pakkaus: {0}', esc(names(L.eaters(p, S.pets))))}</p>` : ''}
      ${st ? `<div class="row"><span class="big">${nf(st.g / 1000)} kg</span>${st.days != null ? `<span>${T('noin {0} päivää', st.days)}</span>` : ''}</div>${st.days ? `<p class="note">${T('Loppuu arviolta {0}', date(st.end))}</p>` : ''}`
        : weigh ? `<p class="note">${T('Kerro, paljonko yksi kupillinen painaa, niin näet milloin ruoka loppuu.')}</p><button class="line" data-act="cup">${T('Lisää kupin paino')}</button>` : `<p class="note">${T('Kerro, paljonko ruokaa on, niin näet milloin se loppuu.')}</p>`}
      ${weigh ? '' : `<div class="acts"><button class="${st ? '' : 'pri'}" data-act="bag">${T('＋ Uusi pakkaus')}</button>${st ? `<button class="line" data-act="fix">${T('Korjaa määrä')}</button>` : ''}</div>`}</section>
    ${careCard(p)}
    <section class="card"><h2>${T('Viimeiset 7 päivää')}</h2><div class="week">${week}</div><button class="line" data-go="history">${T('Historia ja paino')}</button></section>${many() ? '' : ADD}`;
}
const rid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const label = (p, txt) => many() ? `${p.dog.name}: ${txt[0].toLowerCase()}${txt.slice(1)}` : txt;
function addFeed(p, f, txt) { const now = Date.now(), x = { id: rid(), c: now, t: now, day: L.ymd(now), ...f, ...(S.fam && { by: S.fam.me }) }; if (x.slot != null) x.id = `${x.day}:${x.slot}`; p.feeds.push(x); save(); render(); toast(label(p, txt), () => delFeed(p.id, x.id, T('Kirjaus peruttu'))); }
function delFeed(pid, id, txt) { const p = byId(pid); if (p) { p.feeds = p.feeds.filter(f => f.id !== id); save(); } render(); toast(txt); }
function meal(pid, i) {
  // Keskiyön jälkeen vanha näkymä ei saa kirjata eilistä: piirretään uusi päivä ja annetaan käyttäjän painaa uudestaan.
  const p = byId(pid); if (!p || L.ymd(Date.now()) !== shownDay) return render();
  if (S.fam?.child) return childMeal(p, i);
  const f = L.doneFeed(p, shownDay, i), name = L.mealName(p, i);
  if (!f) return addFeed(p, { slot: i, ...L.portion(p, i, shownDay) }, T('{0} annettu', name));
  modal(T('{0} on jo annettu', label(p, name)), `<div class="two">${f.cups ? field(T('Kuppeja'), 'g', comma(f.cups)) : field(T('Määrä'), 'g', f.g, 'g')}${input(T('Kellonaika'), 'time', hm(f.t).replace('.', ':'), 'type="time" required')}</div><button type="button" class="line danger" id="mDel">${T('Poista kirjaus')}</button>`, T('Tallenna'),
    v => { const n = amount(v.g, f.cups); if (!n) return false;
      const [h, m] = v.time.split(':').map(Number); const x = byId(pid)?.feeds.find(q => q.id === f.id); if (!x) { render(); return; } if (f.cups) { delete x.est; Object.assign(x, L.cupPortion(byId(pid), n)); } else x.g = n; x.t = L.at(x.t, 0, h, m); save(); render(); },
    el => { el.querySelector('#mDel').onclick = () => { closeModal(); delFeed(pid, f.id, T('Kirjaus poistettu')); }; });
}
/** Käsin kirjoitettu määrä kuppeina tai grammoina, tai null ja ohje. */
function amount(v, cups) { const x = L.num(v) || 0, n = cups ? Math.round(x * 100) / 100 : Math.round(x); if (n > 0 && n <= (cups ? 20 : 5000)) return n; toast(cups ? T('Anna määrä kuppeina, esim. 0,5.') : T('Anna määrä grammoina.')); return null; }
/** Ruokavarasto kuuluu lemmikille, jonka pakkauksesta syödään. */
const setStock = (pid, g, kg) => { const p = byId(pid); if (!p) return render(); const o = L.bagOwner(p, S.pets); if (kg) o.bagKg = kg; o.stock = { g, t: Date.now() }; save(); render(); };
const ACT = {
  widget: async () => { const r = await Widget.add().catch(() => null); if (!r?.ok) toast(T('Paina kotinäyttöä pitkään, valitse Widgetit ja etsi Nomps.')); },
  weigh: () => { const id = P().id; modal(T('Uusi punnitus'), field(T('Paino tänään'), 'kg', '', 'kg'), T('Tallenna'), v => { const p = byId(id), kg = L.num(v.kg); if (!p) return render(); if (!(kg > 0 && kg <= L.maxKg(p.dog))) { toast(T('Tarkista paino.')); return false; }
    const old = p.dog.kg; p.dog = L.addWeight(p.dog, L.ymd(Date.now()), kg); save(); render(); toast(Math.abs(kg / old - 1) >= 0.05 ? T('Paino muuttui selvästi. Tarkista ruoan määrä asetuksista.') : T('Paino tallennettu')); }); },
  more: () => { shown += 60; render(); }, noAd: () => { S.noAd = true; save(); render(); }, buy: () => buy(), back: () => goBack(),
  notifs: () => { modal(T('Muistuta minua'), notifRows(), T('Valmis'), () => {}, el => { el.querySelector('#mNo').hidden = true; }); notifBlock().catch(console.warn); },
  add: () => { if (!pro() && S.pets.length) return go('premium'); D = null; step = 0; view = 'add'; render(); scrollTo(0, 0); },
  seen: () => { S.left = false; save(); render(); },
  invite: () => invite(), inviteChild, adult, care: () => careEdit(), join: () => join(), noFam: () => { S.noFam = true; save(); render(); },
  leave: () => modal(T('Poistutaanko perheestä?'), `<p>${T('Tähän puhelimeen jää kopio tiedoista, mutta et enää näe muiden kirjauksia.')}</p>`, T('Poistu'), () => { call('poistu').then(() => { S.fam = null; persist(); render(); toast(T('Poistuit perheestä.')); }).catch(() => toast(NET)); }),
  cup: () => { const id = P().id; modal(T('Milloin ruoka loppuu?'), `${field(T('Yksi kupillinen painaa'), 'cup', '', 'g')}<p class="note">${T('Punnitse keittiövaa’alla yksi kupillinen ruokaa ilman kuppia.')}</p>${stockOf(P()) || L.bagOwner(P(), S.pets).stock ? '' : field(T('Paljonko ruokaa on nyt? (vapaaehtoinen)'), 'kg', '', 'kg')}`, T('Tallenna'), v => { const g = Math.round(L.num(v.cup) || 0); if (!goodCup(g)) { toast(T('Tarkista paino: 5–1000 g.')); return false; } const p = byId(id); if (p) { for (const q of L.eaters(p, S.pets)) { q.food = { ...q.food, cup: g }; L.settle(q); } const kg = L.num(v.kg); if (kg > 0) setStock(id, kg * 1000, kg); else save(); } render(); }); },
  extra: () => { const id = P().id, cup = L.isCup(P()); modal(T('Lisäannos'), field(cup ? T('Montako kuppia annoit?') : T('Paljonko annoit?'), 'g', '', cup ? '' : 'g'), T('Kirjaa'), v => { const n = amount(v.g, cup); if (!n) return false; const p = byId(id); if (p) addFeed(p, { slot: null, ...(cup ? L.cupPortion(p, n) : { g: n }) }, T('Lisäannos kirjattu')); else render(); }); },
  bag: pid => { const p = byId(pid) || P(), id = p.id, kg0 = L.bagOwner(p, S.pets).bagKg; modal(T('Uusi pakkaus'), `${field(T('Paljonko ruokaa tuli lisää?'), 'kg', comma(kg0), 'kg')}<p class="note">${T('Lisätään jäljellä olevan ruoan päälle.')}</p>`, T('Lisää'), v => { const kg = L.num(v.kg); if (!(kg > 0)) { toast(T('Anna määrä kiloina.')); return false; }
    const q = byId(id); if (!q) return render(); setStock(id, (stockOf(q)?.g || 0) + kg * 1000, kg); toast(T('{0} kg lisätty', nf(kg))); }); },
  fix: () => { const p = P(), id = p.id; modal(T('Paljonko ruokaa on nyt?'), `${field(T('Jäljellä'), 'kg', comma(Math.round(stockOf(p).g / 100) / 10), 'kg')}<p class="note">${T('Arvio riittää.')}</p>`, T('Tallenna'), v => { const kg = L.num(v.kg); if (kg == null || kg < 0) { toast(T('Anna määrä kiloina.')); return false; } setStock(id, kg * 1000); }); },
  remove: () => { const p = P(); modal(T('Poistetaanko {0}?', p.dog.name), `<p>${S.fam ? T('Tiedot ja kirjaukset poistuvat kaikilta perheenjäseniltä. Tätä ei voi perua.') : T('Tiedot ja kirjaukset poistuvat. Tätä ei voi perua.')}</p>`, T('Poista'), () => { S = L.removePet(S, p.id, Date.now()); D = null; app.oninput = null; cur = null; view = 'home'; save(); render(); scrollTo(0, 0); toast(T('{0} poistettu', p.dog.name)); }); },
};

/* ---------- lomakkeen osat: samat aloituksessa ja asetuksissa ---------- */
let D = null, step = 0;
let D0 = '';
const START = p => { D = { ...clone(p || L.newPet()), remind: S.remind }; D0 = clone(D); D.auto = !p; D.unit = 'kcal100'; };
const kissa = () => L.isCat(D.dog);
/** Kenen pakkauksesta tämä lemmikki voi syödä: samaa lajia, ja pakkauksella on jo omistaja. */
const bagOpts = () => S.pets.some(p => D.id && p.dog.bag === D.id) ? [] : S.pets.filter(p => p.id !== D.id && !p.dog.bag && L.isCat(p.dog) === kissa());
const bagPet = () => bagOpts().find(p => p.id === D.dog.bag);
const dogForm = () => `${chips('kind', [['koira', T('🐶 Koira')], ['kissa', T('🐱 Kissa')]], kissa() ? 'kissa' : 'koira')}
  ${input(T('Nimi'), 'name', D.dog.name, `maxlength="30" autocomplete="off" placeholder="${kissa() ? T('esim. Misu') : T('esim. Musti')}"`)}
  <div><p class="note" style="margin-bottom:6px">${T('Ikä')}</p>${chips('age', [['pentu', T('Pentu')], ['aikuinen', T('Aikuinen')], ['seniori', T('Seniori')]], D.dog.age)}</div>
  ${field(T('Paino'), 'kg', comma(D.dog.kg), 'kg', `placeholder="${T('Arvio riittää')}"`)}${D.dog.age === 'pentu' ? '' : check('active', D.dog.active, kissa() ? T('Ulkoilee paljon eikä ole leikattu') : T('Liikkuu paljon joka päivä'))}`;
const foodForm = () => { const o = bagOpts(), b = bagPet(), pick = o.length ? `<div><p class="note" style="margin-bottom:6px">${T('Kenen pakkauksesta?')}</p>${chips('bag', [['', T('Oma ruoka')], ...o.map(p => [p.id, T('Sama kuin {0}', esc(p.dog.name))])], b?.id || '')}</div>` : '';
  return b ? `${pick}<p class="note">${T('{0} Ruoan tiedot ja jäljellä oleva määrä ovat yhteisiä.', L.TYPES[b.food.type].ic)}</p>` : pick + ownFood(); };
/* Ruokalista tulee sovelluksen mukana. Uudempi haetaan palvelimelta enintään kerran päivässä, eikä haussa lähetetä mitään tietoja. */
let foods = [], foodsAt = 0, bundled = [];
/** Oman maan ruoat. Maa on rivin yhdeksäs kohta; Suomen perusriveillä sitä ei ole, ja ylläpidossa lisätyt näkyvät kaikille. */
const own = r => (r[8] || (r.length < 8 ? 'FI' : COUNTRY)) === COUNTRY, ownFirst = rows => [...rows.filter(own), ...rows.filter(r => !own(r))];
const goodRow = r => Array.isArray(r) && r.length >= 6 && L.TYPES[r[4]] && r[5] >= 20 && r[5] <= 900;
async function localFoods() {
  if (!foods.length) try { foods = bundled = ownFirst(await (await fetch('ruoat.json')).json()); const v = Prefs ? (await Prefs.get({ key: 'ruoat' })).value : localStorage.getItem('ruoat'), c = v && JSON.parse(v); if (c && c.rows.length >= foods.length) { foods = ownFirst(c.rows); foodsAt = c.at; } } catch (e) { console.warn(e); }
}
const drawHits = () => { if (D && $('hits')) $('hits').innerHTML = hitRows(); };
async function loadFoods() {
  await localFoods(); const now = Date.now(); if (now - foodsAt < 864e5) return;
  try { const r = await fetch(`${API}/ruoat`, { signal: AbortSignal.timeout(8000) }), d = r.ok && await r.json(); let rows = Array.isArray(d) ? d.filter(goodRow) : []; if (!rows.length) return;
    // Palvelimen lista voi olla sovelluksen omaa vanhempi: silloin oma lista ja palvelimen uudet rivit.
    if (rows.length < bundled.length) { const key = x => x.slice(1, 5).join('|'), has = new Set(bundled.map(key)); rows = bundled.concat(rows.filter(x => !has.has(key(x)))); }
    foods = ownFirst(rows); foodsAt = now; drawHits();
    const v = JSON.stringify({ at: now, rows }); if (Prefs) await Prefs.set({ key: 'ruoat', value: v }); else localStorage.setItem('ruoat', v); } catch { /* ilman verkkoa käytetään edellistä */ }
}
/** Puuttuvana ilmoitettu ruoka on täydennetty: tiedot käyttöön ja kerrotaan siitä. Omia annoksia ei muuteta. */
async function fillFoods() {
  if (S.fam?.child || !S.pets.some(p => p.food.miss)) return; await loadFoods(); let hit = false;
  for (const p of S.pets) { const r = p.food.miss && foods.find(x => x[7] === p.food.miss); if (!r) continue; p.food = { ...L.foodFrom(r), dl: p.food.dl, ...(p.food.cup && { cup: p.food.cup }) }; if (!p.dog.bag) p.news = true; hit = true; }
  if (hit) { save(); refresh(); }
}
/** Ilmoittaa puuttuvan ruoan. Jos verkkoa ei ole, yritetään seuraavalla kerralla uudestaan. */
async function reportFoods() {
  if (S.fam?.child) return;
  for (const p of S.pets) { const f = p.food; if (!f.ask || p.dog.bag) continue;
    try { const { id } = await call('puuttuu', { name: f.name, kind: L.isCat(p.dog) ? 'c' : 'k', ...(f.ean && { ean: f.ean }) }, null), q = byId(p.id); if (!q || q.food.name !== f.name || !q.food.ask) continue; const { ask, ean, ...food } = q.food; for (const e of L.eaters(q, S.pets)) e.food = { ...clone(food), miss: id }; save(); } catch { return; } }
}
/** Ennen hakua näkyvät merkit, jotta lista ei näytä tyhjältä. Merkin nimellä näytetään kaikki sen ruoat. */
const brands = () => [...new Set(foods.filter(r => own(r) && r[3] === (kissa() ? 'c' : 'k')).map(r => r[1]))].sort((a, b) => a.localeCompare(b, LOC));
const hitRows = () => { const typed = (D.q || '').trim(), all = brands(), n = all.includes(typed) ? 60 : 6, near = L.findFoods(foods.filter(own), typed, D.dog, n), h = near.length ? near : L.findFoods(foods, typed, D.dog, n); if (typed.length < 2) return all.length ? `<p class="note">${T('Tai valitse merkki:')}</p><div class="brands">${all.map(b => `<button type="button" class="chip" data-brand="${esc(b)}">${esc(b)}</button>`).join('')}</div>` : '';
  return `${h.map(r => `<button type="button" class="hit" data-food="${foods.indexOf(r)}"><b>${esc(r[1])}</b><small>${esc(r[2])}</small></button>`).join('')}<button type="button" class="hit none" data-nofood="1"><b>${h.length ? T('Mikään näistä ei ole oikea') : T('Ei löytynyt')}</b><small>${T('Käytä nimeä ”{0}”. Me täydennämme tiedot.', esc(typed.slice(0, 60)))}</small></button>`; };
const Scan = plug('CapacitorBarcodeScanner');
async function scan() {
  let code; try { code = (await Scan.scanBarcode({ hint: 17, scanInstructions: T('Näytä pussin viivakoodi'), scanButton: false, scanText: ' ', cameraDirection: 1, scanOrientation: 3, vibrateOnScan: false, cancelButtonAccessibilityLabel: T('Peruuta'), android: { scanningLibrary: 'zxing' } })).ScanResult; } catch { return; } // peruttu tai kameralupa puuttuu
  await localFoods(); if (!L.byEan(foods, code)) await loadFoods(); if (!D || !code) return; const r = L.byEan(foods, code);
  if (r && (r[3] === 'c') === kissa()) return pickFood(r);
  D.ean = /^\d{8,14}$/.test(code) ? code : ''; toast(r ? r[3] === 'c' ? T('Tämä on kissan ruokaa: {0}', `${r[1]} ${r[2]}`) : T('Tämä on koiran ruokaa: {0}', `${r[1]} ${r[2]}`) : T('Tätä viivakoodia ei ole vielä listalla. Kirjoita ruoan nimi.')); app.querySelector('[name=q]')?.focus();
}
let redrawFood = () => {};
function pickFood(r) { D.food = L.foodFrom(r); delete D.dog.guide; D.q = ''; D.ean = ''; suggest(); redrawFood(); }
const foodName = () => D.food.name ? `<div class="row hit on"><span><b>${esc(D.food.name)}</b><small>${D.food.kcal100 ? `${nf(D.food.kcal100, 0)} kcal / 100 g${D.food.est ? ` · ${T('arvio, tarkista pussista')}` : ''}` : T('Täydennämme tiedot myöhemmin.')}</small></span><button type="button" class="line" id="foodX">${T('Vaihda')}</button></div>`
  : `<label class="f">${T('Mikä ruoka?')}<input name="q" value="${esc(D.q || '')}" autocomplete="off" maxlength="60" placeholder="${T('Merkki tai nimi, esim. {0}', kissa() ? 'Whiskas' : { FI: 'Hau-Hau', SE: 'Doggy' }[COUNTRY] || 'Pedigree')}"></label>${D.id ? '' : `<p class="note">${T('Et tarvitse nimeä nyt. Voit lisätä sen myöhemmin.')}</p>`}${Scan ? `<button type="button" class="line" id="scan">${T('📷 Skannaa viivakoodi')}</button>` : ''}<div id="hits" class="hits">${hitRows()}</div>`;
/** Kun ruokaa ei ole listalla, päivän määrä luetaan pussin ruokintataulukosta. */
const guideForm = () => D.food.name && (D.food.ask || D.food.miss || L.guideG(D.dog)) ? `<div>${field(T('Pussin ohje, kun paino on {0} kg', nf(D.dog.kg)), 'guide', L.guideG(D.dog) || '', T('g / päivä'))}<p class="note" style="margin-top:8px">${T('Katso ruokintataulukko pussin kyljestä. Jos siinä lukee esimerkiksi 150–180 g, kirjoita 165. Voit myös jättää tyhjäksi, niin laskemme arvion.')}</p></div>` : '';
const ownFood = () => `${chips('type', Object.entries(L.TYPES).map(([k, t]) => [k, `${t.ic}<br>${t.name}`]), D.food.type)}${foodName()}${guideForm()}
  <details id="own" ${D.own ? 'open' : ''}><summary>${T('Täytä tiedot itse')}</summary><div>${field(T('Energia pakkauksen kyljestä (vapaaehtoinen)'), 'kcal', comma(D.food.kcal100 && (D.unit === 'kcalkg' ? D.food.kcal100 * 10 : D.food.kcal100)), '')}<div style="margin-top:8px">${chips('unit', [['kcal100', 'kcal / 100 g'], ['kcalkg', 'kcal / kg']], D.unit)}</div></div>
  <p class="note" id="kcalNote"></p>
  ${D.food.type === 'kuiva' ? `${field(T('1 dl ruokaa painaa (vapaaehtoinen)'), 'dl', comma(D.food.dl), 'g')}<p class="note">${T('Täytä, jos mittaat ruoan desilitroina.')}</p>` : ''}</details>`;
const goodCup = g => g >= 5 && g <= 1000;
/** Kuivaruoka annetaan aluksi mittakupilla, muut grammoina. Käyttäjän oma valinta voittaa. */
function setMode() {
  const cup = D.food.type === 'kuiva' && (D.mode ? D.mode === 'kuppi' : D.id ? L.isCup(D) : true); if (cup === L.isCup(D)) return;
  if (cup) { const near = g => L.CUPS.reduce((a, c) => Math.abs(c - g) < Math.abs(a - g) ? c : a); D.meals = D.meals.map(m => ({ time: m.time, g: m.g, cups: D.food.cup && m.g ? near(m.g / D.food.cup) : 1 })); return; }
  const g = !D.auto && D.food.cup ? null : L.splitDay(L.suggestDayG(D.dog, D.food) || 0, D.meals.length);
  D.meals = D.meals.map((m, i) => ({ time: m.time, g: g ? g[i] : L.cupsG(D.food, m.cups) }));
}
const cupRows = () => `<p class="note"><b id="cupEst"></b> ${T('Käytä samaa kuppia joka kerta.')}</p>${D.meals.map((m, i) => `<div class="mrow cups"><b>${L.mealName(D, i)}</b><input type="time" name="time${i}" value="${m.time}" aria-label="${T('{0}: kellonaika', L.mealName(D, i))}" required><div class="step" role="group" aria-label="${T('{0}: kuppeja', L.mealName(D, i))}"><button type="button" class="line" data-step="-1" data-i="${i}" aria-label="${T('Vähemmän')}">−</button><b id="cup${i}" role="status">${L.cupTxt(m.cups)}</b><button type="button" class="line" data-step="1" data-i="${i}" aria-label="${T('Enemmän')}">＋</button></div></div>`).join('')}
  <details id="cupMore" ${D.food.cup || D.cupOpen || L.guideG(D.dog) ? 'open' : ''}><summary>${T('Kupin paino grammoina (vapaaehtoinen)')}</summary><div>${field(T('Yksi kupillinen painaa'), 'cup', comma(D.food.cup), 'g')}</div><p class="note" id="cupNote"></p></details>`;
const mealForm = () => { setMode(); const cup = L.isCup(D); return `<div><p class="note" style="margin-bottom:6px">${T('Montako kertaa päivässä?')}</p>${chips('n', [1, 2, 3, 4].map(n => [n, n]), D.meals.length)}</div>
  ${D.food.type === 'kuiva' ? `<div><p class="note" style="margin-bottom:6px">${T('Miten mittaat ruoan?')}</p>${chips('mode', [['kuppi', T('Mittakupilla')], ['g', T('Grammoina')]], cup ? 'kuppi' : 'g')}</div>` : ''}
  ${cup ? cupRows() : gramRows()}
  ${S.ready ? '' : check('remind', D.remind, T('Muistuta ruoka-aikoina'))}
  ${D.food.type === 'raaka' ? check('thaw', D.thaw, T('Muistuta klo 19 ottamaan huomisen ruoka sulamaan')) : ''}`; };
const gramRows = () => `
  ${field(T('Ruokaa päivässä'), 'dayG', L.dayG(D) || '', 'g')}<p class="note" id="dayNote"></p>
  ${D.meals.map((m, i) => `<div class="mrow"><b>${L.mealName(D, i)}</b><input type="time" name="time${i}" value="${m.time}" aria-label="${T('{0}: kellonaika', L.mealName(D, i))}" required><span class="unit"><input inputmode="decimal" name="g${i}" value="${m.g || ''}" aria-label="${T('{0}: grammaa', L.mealName(D, i))}"><span>g</span></span></div>`).join('')}`;
/** Ehdotettu päiväannos: päivitetään vain, kunnes käyttäjä muuttaa määrää itse. */
function suggest() { if (!D.auto) return; const g = L.suggestDayG(D.dog, D.food); const parts = g ? L.splitDay(g, D.meals.length) : null; D.meals.forEach((m, i) => { m.g = parts ? parts[i] : 0; }); }
function notes() {
  if ($('kcalNote')) { const k = D.food.kcal100; $('kcalNote').textContent = !k ? T('Jos jätät tyhjäksi, käytetään tyypillistä arvoa {0} kcal / 100 g.', L.TYPES[D.food.type].kcal) : k < 20 || k > 900 ? T('Tarkista luku ja yksikkö. Arvo näyttää epätavalliselta.') : ''; }
  if ($('cupNote')) { const g = L.suggestDayG(D.dog, D.food), c = D.food.cup; $('cupNote').textContent = `${!c ? T('Punnitse yksi kupillinen, niin näet grammat ja milloin ruoka loppuu.') : goodCup(c) ? T('Yhteensä {0} g päivässä.', nf(L.cupsDay(D) * c, 0)) : T('Tarkista paino: 5–1000 g.')}`;
    $('cupEst').textContent = !g ? T('Katso pennun määrä ruokapakkauksesta.') : L.guideG(D.dog) ? goodCup(c) ? T('Pussin ohje on noin {0} g päivässä, eli {1} kuppia.', g, nf(g / c, 1)) : T('Pussin ohje on noin {0} g päivässä.', g) : goodCup(c) ? T('Sopiva määrä painon mukaan on noin {0} g päivässä, eli {1} kuppia.', g, nf(g / c, 1)) : T('Sopiva määrä painon mukaan on noin {0} g päivässä.', g); }
  if ($('dayNote')) { const g = L.suggestDayG(D.dog, D.food); $('dayNote').textContent = L.guideG(D.dog) ? T('Pussin ohje on {0} g päivässä. Seuraa painoa ja noudata eläinlääkärin ohjetta.', g) : g ? T('Laskettu arvio on {0} g painon ja ruoan energian mukaan. Seuraa painoa ja noudata eläinlääkärin ohjetta.', g) : T('Pennun tarve muuttuu nopeasti. Katso määrä ruokapakkauksen taulukosta.'); }
}
function valid(part) {
  if (part === 'dog') return !!D.dog.name && D.dog.kg > 0 && D.dog.kg <= L.maxKg(D.dog);
  const okG = !L.guideG(D.dog) || (D.dog.guide.g >= 5 && D.dog.guide.g <= 5000);
  if (part === 'food') return okG && (D.food.kcal100 == null || (D.food.kcal100 >= 20 && D.food.kcal100 <= 900));
  return (!L.isCup(D) || D.food.cup == null || goodCup(D.food.cup)) && D.meals.every(m => (m.cups || (m.g > 0 && m.g <= 5000)) && /^\d\d:\d\d$/.test(m.time));
}
/** Mitä puuttuu, kun nappi on harmaana. */
function missing(part) {
  if (valid(part)) return '';
  if (part === 'dog') return !D.dog.name && !(D.dog.kg > 0) ? (kissa() ? T('Kirjoita kissan nimi ja paino.') : T('Kirjoita koiran nimi ja paino.')) : !D.dog.name ? (kissa() ? T('Kirjoita kissan nimi.') : T('Kirjoita koiran nimi.')) : D.dog.kg > L.maxKg(D.dog) ? T('Tarkista paino: enintään {0} kg.', L.maxKg(D.dog)) : (kissa() ? T('Kirjoita kissan paino kiloina.') : T('Kirjoita koiran paino kiloina.'));
  if (part === 'food') return L.guideG(D.dog) && !(D.dog.guide.g >= 5 && D.dog.guide.g <= 5000) ? T('Tarkista pussin ohje: 5–5000 g päivässä.') : T('Tarkista ruoan energia, tai jätä se tyhjäksi.');
  if (L.isCup(D)) return D.food.cup != null && !goodCup(D.food.cup) ? T('Tarkista kupin paino, tai jätä se tyhjäksi.') : T('Kirjoita aterioiden kellonajat.');
  return D.meals.some(m => m.g > 5000) ? T('Tarkista määrä: yhdellä aterialla enintään 5000 g.') : D.meals.some(m => !(m.g > 0)) ? (kissa() ? T('Kirjoita, montako grammaa kissa syö.') : T('Kirjoita, montako grammaa koira syö.')) : T('Kirjoita aterioiden kellonajat.');
}
const PARTS = ['dog', 'food', 'meal'];
const readyAll = () => PARTS.every(valid);
/** Kytkee kentät luonnokseen D. `redraw` piirtää näkymän uudelleen, `check` päivittää napin tilan. */
function bind(redraw, checkBtn) {
  const set = {
    name: v => { D.dog.name = v.trim().slice(0, 30); }, kg: v => { D.dog.kg = L.num(v); suggest(); }, active: (_, e) => { D.dog.active = e.checked; suggest(); },
    kcal: v => { const x = L.num(v); D.food.kcal100 = x > 0 ? (D.unit === 'kcalkg' ? x / 10 : x) : null; suggest(); }, dl: v => { const x = L.num(v); D.food.dl = x > 0 ? x : null; },
    guide: v => { const g = Math.round(L.num(v) || 0); if (g > 0) D.dog.guide = { g, kg: D.dog.kg }; else delete D.dog.guide; if (!D.id) { D.auto = true; D.mode = g > 0 ? 'g' : undefined; suggest(); return; }
      const el = app.querySelector('[name=dayG]'); if (g > 0 && el) { el.value = g; set.dayG(g); } },
    cup: v => { const x = L.num(v); D.cupOpen = true; if (x > 0) D.food.cup = Math.round(x); else delete D.food.cup; },
    q: v => { D.q = v; $('hits').innerHTML = hitRows(); },
    dayG: v => { D.auto = false; const p = L.splitDay(Math.max(0, Math.round(L.num(v) || 0)), D.meals.length); D.meals.forEach((m, i) => { m.g = p[i]; const el = app.querySelector(`[name=g${i}]`); if (el) el.value = p[i] || ''; }); },
    remind: (_, e) => { D.remind = e.checked; }, thaw: (_, e) => { D.thaw = e.checked; }, warn: v => { D.warnDays = Math.min(60, Math.max(1, Math.round(L.num(v) || 7))); },
  };
  app.oninput = e => { const n = e.target.name, m = /^(time|g)(\d)$/.exec(n || '');
    if (m) { const x = D.meals[+m[2]]; if (m[1] === 'time') x.time = e.target.value; else { D.auto = false; x.g = Math.max(0, Math.round(L.num(e.target.value) || 0)); app.querySelector('[name=dayG]').value = L.dayG(D) || ''; } }
    else set[n]?.(e.target.value, e.target);
    if (['kg', 'active', 'kcal'].includes(n) && D.auto && app.querySelector('[name=dayG]')) { app.querySelector('[name=dayG]').value = L.dayG(D) || ''; D.meals.forEach((x, i) => { app.querySelector(`[name=g${i}]`).value = x.g || ''; }); }
    notes(); checkBtn(); };
  app.querySelectorAll('[data-chips]').forEach(box => box.onclick = e => { const b = e.target.closest('[data-v]'); if (!b) return; const v = b.dataset.v, k = box.dataset.chips;
    if (k === 'kind' && v !== (kissa() ? 'kissa' : 'koira')) { D.dog.kind = v; delete D.dog.bag; delete D.dog.guide; }
    if (k === 'bag') { const p = byId(v); delete D.dog.guide; if (p) { D.dog.bag = v; D.food = clone(p.food); } else delete D.dog.bag; }
    if (k === 'age') { D.dog.age = v; if (D.auto) setMeals(v === 'pentu' ? 3 : 2); }
    if (k === 'type' && v !== D.food.type) { const own = D.food.ask || D.food.miss; D.food = { ...D.food, type: v, kcal100: null, dl: null, ...(!own && { name: '' }) }; }
    if (k === 'unit') D.unit = v; if (k === 'mode') D.mode = v;
    if (k === 'n') setMeals(+v);
    suggest(); redraw(); app.querySelector(`[data-chips=${k}] [data-v="${v}"]`)?.focus(); });
  redrawFood = redraw;
  app.querySelectorAll('[data-step]').forEach(b => b.onclick = () => { const i = +b.dataset.i, m = D.meals[i], k = L.CUPS.indexOf(m.cups) + Number(b.dataset.step); m.cups = L.CUPS[Math.min(L.CUPS.length - 1, Math.max(0, k))]; $(`cup${i}`).textContent = L.cupTxt(m.cups); notes(); checkBtn(); });
  if ($('own')) $('own').ontoggle = e => { if (D) D.own = e.target.open; };
  if ($('scan')) $('scan').onclick = scan;
  if ($('foodX')) $('foodX').onclick = () => { D.food = { type: D.food.type, name: '', kcal100: null, dl: null }; delete D.dog.guide; suggest(); redraw(); app.querySelector('[name=q]')?.focus(); };
  if ($('hits')) { localFoods().then(drawHits).then(loadFoods);
    $('hits').onclick = e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.brand) { D.q = b.dataset.brand; app.querySelector('[name=q]').value = D.q; $('hits').innerHTML = hitRows(); $('hits').querySelector('button')?.focus(); return; } if (b.dataset.food) return pickFood(foods[+b.dataset.food]); D.food = { ...D.food, name: D.q.trim().slice(0, 60), ask: 1, ...(D.ean && { ean: D.ean }) }; D.q = ''; D.ean = ''; redraw(); }; }
  notes(); checkBtn();
}
function setMeals(n) {
  const g = L.dayG(D), cups = D.meals[0].cups, p = L.splitDay(g, n), old = D.meals.map(m => m.time), t = [...L.MEAL_TIMES[n]];
  if (D.id && n > 1 && old.length > 1) { t[0] = old[0]; t[n - 1] = old[old.length - 1]; } // omat aamu- ja ilta-ajat säilyvät
  D.meals = (t.every((x, i) => !i || t[i - 1] < x) ? t : L.MEAL_TIMES[n]).map((time, i) => ({ time, g: p[i], ...(cups && { cups }) }));
}

/* ---------- aloitus ja uuden lemmikin lisäys: kolme vaihetta ---------- */
let tried = -1;
/** Ensimmäinen kenttä, joka estää jatkamisen. */
function badField() {
  const f = n => app.querySelector(`[name=${n}]`); if (step === 0) return f(D.dog.name ? 'kg' : 'name');
  if (step === 1) { if (L.guideG(D.dog) && f('guide')) return f('guide'); if ($('own')) $('own').open = true; return f('kcal'); }
  const t = D.meals.findIndex(m => !/^\d\d:\d\d$/.test(m.time)); return t >= 0 ? f(`time${t}`) : L.isCup(D) ? f('cup') : f('dayG');
}
function wizard() {
  if (!D) START();
  const add = S.ready && S.pets.length > 0;
  const W = [[add ? T('Kuka tuli lisää?') : T('Kuka syö?'), dogForm], [T('Mitä ruokaa?'), foodForm], [T('Paljonko {0} syö?', esc(D.dog.name)), mealForm]], [title, form] = W[step];
  app.innerHTML = `<div class="steps" role="img" aria-label="${T('Vaihe {0} / 3', step + 1)}">${W.map((_, i) => `<i class="${i <= step ? 'on' : ''}"></i>`).join('')}</div><h1>${title}</h1>${step || S.ready ? '' : `<p class="note">${T('Nomps muistuttaa ruoasta ja näyttää koko perheelle, onko lemmikki jo syönyt.')}</p>`}${step || S.ready ? '' : `<button class="line" id="joinBtn">${T('Sain kutsun perheeltä')}</button>`}${form()}${step || S.ready ? '' : `<button class="link bare" data-go="kayttoehdot">${T('Käyttämällä Nompsia hyväksyt käyttöehdot')}</button>`}
    <div class="nav stick"><p class="miss" id="miss" role="status"></p>${step ? `<button class="line" id="prev">${T('Takaisin')}</button>` : add ? `<button class="line" id="cancelAdd">${T('Peruuta')}</button>` : ''}<button class="pri" id="next">${step === 2 ? T('Valmis') : T('Jatka')}</button></div>${step || S.ready ? '' : '<p class="by"><span>by <img src="concentric.svg" alt="Concentric" width="156" height="26"></span></p>'}`;
  // Puuttuvasta kerrotaan vasta, kun Jatka-nappia on painettu. Selvä virhe näkyy heti.
  bind(wizard, () => { const m = missing(PARTS[step]); $('miss').textContent = tried === step || m.startsWith(T('Tarkista')) ? m : ''; });
  if ($('joinBtn')) $('joinBtn').onclick = () => join();
  if ($('cancelAdd')) $('cancelAdd').onclick = leaveAdd;
  if (step) $('prev').onclick = () => { step--; wizard(); };
  $('next').onclick = async () => { if (!valid(PARTS[step])) { tried = step; $('miss').textContent = missing(PARTS[step]); return badField()?.focus(); } tried = -1; if (step < 2) { step++; suggest(); wizard(); scrollTo(0, 0); return; } $('next').disabled = true; const name = D.dog.name; await commit(); if ($('toast').hidden) toast(add ? T('{0} lisätty', name) : T('Valmista!')); };
}
/** Takaisin asetuksista: muutokset tallentuvat, vaikka Tallenna-nappi jäisi painamatta. */
const KEEP = ['dog', 'food', 'meals', 'warnDays', 'thaw'], dirty = () => D?.id && D0 && KEEP.some(k => JSON.stringify(D[k]) !== JSON.stringify(D0[k]));
function leaveSettings(then) {
  if (view !== 'settings' || !dirty()) return then();
  if (!readyAll()) { then(); return toast(T('Muutoksia ei tallennettu, koska jokin tieto puuttui.')); }
  commit().then(ok => { then(); if (ok) toast(T('Muutokset tallennettu')); });
}
const leaveAdd = () => { D = null; step = 0; app.oninput = null; view = 'home'; render(); };
async function commit() {
  if (!readyAll()) return false;
  L.settle({ ...D, feeds: [] }).meals.forEach((m, i) => { D.meals[i].g = m.g; });
  const now = Date.now(), had = S.remind && S.ready, fresh = !D.id, mine = {}; let p = fresh ? null : byId(D.id);
  if (!fresh && !p) { leaveAdd(); return false; } // perheenjäsen poisti lemmikin sillä välin
  // Pakkauksen vaihto: tähän asti syöty ei saa vähentää toisen pakkauksesta, joten varastot lasketaan ensin tästä hetkestä.
  if (D.dog.bag !== (p?.dog.bag)) for (const o of new Set([D.dog.bag && byId(D.dog.bag), p && L.bagOwner(p, S.pets)])) if (o) { const st = L.stock(o, now, S.pets); if (st) o.stock = { g: st.g, t: now }; }
  if (fresh) {
    p = L.newPet(); p.id = !S.ready && !S.fam ? '0' : rid().slice(-12); p.start = L.ymd(now); p.began = now; D.dog = L.addWeight(D.dog, L.ymd(now), D.dog.kg); if (p.id !== '0') D.dog.o = now;
    for (const k of ['dog', 'food', 'meals', 'warnDays', 'thaw']) p[k] = D[k]; S.pets.push(p); L.sortPets(S.pets); S.remind = D.remind; cur = null;
  } else {
    if (D.dog.kg !== D0.dog.kg) D.dog = L.addWeight({ ...D.dog, w: D.dog.w || [[p.start || L.firstDay(p, now), D0.dog.kg]] }, L.ymd(now), D.dog.kg);
    // Vain itse muutetut kohdat: perheenjäsen on voinut muuttaa muita sillä välin.
    for (const k of KEEP) if (JSON.stringify(D[k]) !== JSON.stringify(D0[k])) mine[k] = D[k];
    // Tavallinen määrä muuttui kesken päivän: jo annettu otetaan huomioon tämän päivän lopuissa annoksissa.
    if (mine.meals && JSON.stringify(mine.meals.map(m => m.g)) !== JSON.stringify(p.meals.map(m => m.g))) mine.meals = L.rebalance(p, mine.meals, L.ymd(now));
    const was = L.cupsDay(p); delete p.news; Object.assign(p, mine); L.settle(p, was); if (D.remind !== D0.remind) S.remind = D.remind;
  }
  if (mine.food || (fresh && p.dog.bag)) for (const q of L.eaters(p, S.pets)) if (q !== p) { q.food = clone(p.food); L.settle(q); } // yhteinen pakkaus, sama ruoka
  S.ready = true; D = null; step = 0; setTimeout(() => reportFoods().then(fillFoods), 0); view = 'home'; app.oninput = null; loadFailed = false;
  if (S.remind && !had) try { await askPermission(); } catch (e) { console.warn(e); }
  save(); render(); scrollTo(0, 0); return true;
}

/* ---------- asetukset ---------- */
function settings() {
  const p = P(); if (p && D?.id !== p.id) START(p);
  // Yhden lemmikin asetukset ja yleiset asetukset ovat samalla sivulla, kun lemmikkejä on vain yksi.
  const pet = !p ? '' : `<section class="card"><h2>${esc(many() ? p.dog.name : T('Lemmikki'))}</h2><button class="ava big" id="pick" aria-label="${T('Vaihda kuva')}">${ava(D.dog)}</button>${dogForm()}</section>
    <section class="card"><h2>${T('Ruoka')}</h2>${foodForm()}</section>
    <section class="card"><h2>${T('Ateriat')}</h2>${mealForm()}${bagPet() ? '' : field(T('Varoita, kun ruokaa on alle'), 'warn', D.warnDays, T('pv'))}</section>
    <p class="miss" id="miss" role="status"></p><button class="pri" id="ok">${T('Tallenna')}</button>`;
  const common = () => `${many() ? `<section class="card"><h2>${T('Lemmikit')}</h2>${S.pets.map(x => `<button class="who" data-edit="${esc(x.id)}"><span class="ava">${ava(x.dog)}</span><span><b>${esc(x.dog.name)}</b><small>${nf(x.dog.kg)} kg · ${T('{0} päivässä', L.isCup(x) ? L.cupTxt(L.cupsDay(x)) : `${nf(L.dayG(x), 0)} g`)}</small></span><span aria-hidden="true">›</span></button>`).join('')}${ADD}</section>` : ADD}
    ${famCard()}
    <section class="card" id="notifs"><h2>${T('Muistuta minua')}</h2>${notifRows()}${S.fam ? `<p class="note">${T('Valinnat koskevat vain tätä puhelinta. Muut valitsevat omansa.')}</p>` : ''}</section>
    ${Widget ? `<section class="card"><h2>${T('Kotinäyttö')}</h2><p class="note">${cap.getPlatform() === 'ios' ? `${T('Näet widgetistä suoraan, onko ruoka jo annettu. Paina kotinäyttöä tai lukitusnäyttöä pitkään, valitse muokkaus ja etsi Nomps.')}</p>` : `${T('Näet widgetistä suoraan, onko ruoka jo annettu.')}</p><button class="line" data-act="widget">${T('Lisää widget')}</button>`}</section>` : ''}
    ${premCard()}
    <section class="card"><h2>${LANG === 'en' ? T('Kieli') : `${T('Kieli')} · Language`}</h2><div class="chips" id="kieli">${Object.entries(Kielet.NAMES).map(([k, t]) => `<button type="button" class="chip" lang="${k}" data-v="${k}" aria-pressed="${k === LANG}">${t}</button>`).join('')}</div></section>
    <section class="card"><h2>${T('Tietosi')}</h2><p class="note">${S.fam ? T('Tiedot ovat perheenne puhelimissa ja palvelimella EU:ssa. Kun viimeinen aikuinen poistuu perheestä, ne poistetaan palvelimelta.') : T('Lemmikkien tiedot ovat vain tässä puhelimessa.')}</p><div class="links">${docLinks()}</div><button class="line danger" id="wipe">${T('Poista kaikki tiedot')}</button></section>
    <p class="by">Nomps 0.23.1<br><span>by <img src="concentric.svg" alt="Concentric" width="156" height="26"></span></p>`;
  app.innerHTML = `<header class="top">${BACK}<div><h1>${T('Asetukset')}</h1></div></header>${pet}${p && many() ? `<button class="line danger" data-act="remove">${T('Poista lemmikki')}</button>` : common()}`;
  if (p) {
    bind(settings, () => { $('ok').disabled = !readyAll(); $('miss').textContent = PARTS.map(missing).filter(Boolean).join(' '); });
    $('ok').onclick = async () => { $('ok').disabled = true; toast(await commit() ? T('Tallennettu') : T('Lemmikki oli jo poistettu.')); };
    $('pick').onclick = () => $('file').click();
  } else app.oninput = null;
  notifBlock().catch(console.warn);
  if ($('kieli')) $('kieli').onclick = e => { const b = e.target.closest('[data-v]'); if (b && b.dataset.v !== LANG) { Kielet.choose(b.dataset.v); location.reload(); } };
  if ($('wipe')) wipe();
}
function wipe() {
  $('wipe').onclick = () => modal(T('Poistetaanko kaikki tiedot?'), `<p>${T('Lemmikkien tiedot, ateriat ja kirjaukset poistuvat tästä puhelimesta. Tätä ei voi perua.')}</p>` + (S.fam ? `<p>${T('Poistut samalla perheestä. Muut pitävät tietonsa.')}</p>` : ''), T('Poista'), () => {
    (S.fam ? call('poistu') : Promise.resolve()).then(() => { S = clone(EMPTY); D = null; step = 0; view = 'home'; cur = null; app.oninput = null; persist(); render(); }).catch(() => toast(NET)); });
}
$('file').onchange = e => { const f = e.target.files[0]; e.target.value = ''; if (!f || !D) return; const r = new FileReader();
  r.onload = () => { const im = new Image(); im.onload = () => { const c = document.createElement('canvas'), m = Math.min(im.width, im.height); c.width = c.height = 240; c.getContext('2d').drawImage(im, (im.width - m) / 2, (im.height - m) / 2, m, m, 0, 0, 240, 240); D.dog.photo = c.toDataURL('image/jpeg', .82); settings(); };
    im.onerror = () => toast(T('Kuvaa ei voitu lukea.')); im.src = r.result; }; r.readAsDataURL(f); };

app.addEventListener('click', e => { const b = e.target.closest('[data-meal],[data-act],[data-go],[data-del],[data-kick],[data-open],[data-edit],[data-care],[data-careedit]'); if (!b) return; const d = b.dataset;
  if (d.meal != null) return meal(d.pet, +d.meal); if (d.care) return careTap(d.pet, d.care); if (d.careedit) return careEdit(d.careedit); if (d.act) return ACT[d.act](d.pet); if (d.kick) return kick(d.kick); if (d.del) return delFeed(P().id, d.del, T('Lisäannos poistettu'));
  if (d.go === 'home' && view === 'settings' && dirty()) return leaveSettings(leaveAdd);
  if (d.open || d.edit) cur = d.open || d.edit; if (d.go === 'all') cur = null;
  if (d.go === 'premium' || d.go === 'history' || DOCS[d.go]) { closeModal(); return leaveSettings(() => go(d.go)); }
  trail = [];
  D = null; app.oninput = null; view = d.edit || d.go === 'settings' ? 'settings' : 'home'; render(); scrollTo(0, 0); });
// Android: takaisin-ele sulkee ikkunan tai palaa etusivulle, vasta sitten sovellus sulkeutuu
plug('App')?.addListener('backButton', () => { if (!$('modal').hidden) return dismiss(); if (step) { step--; return wizard(); } if (trail.length) return goBack(); if (S.ready && view !== 'home') return leaveSettings(leaveAdd); if (many() && cur) { cur = null; return render(); } cap.Plugins.App.exitApp(); });

const refresh = () => { if (S.ready && view === 'home' && $('modal').hidden) render(); else if (view === 'settings' && $('fam')) $('fam').outerHTML = famCard(); };
setInterval(refresh, 60000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) { refresh(); if (S.ready) schedule().catch(console.warn); sync(); } });
setInterval(() => { if (!document.hidden) sync(); }, 20000);
addEventListener('online', () => sync());
if (S.ready) { const p = L.prune(S, Date.now(), KEEP_DAYS); if (p !== S) { S = p; save(); } else schedule().catch(console.warn); }
render(); reportFoods().then(fillFoods);
// Kutsulinkki com.maunoapp.koira://k/<koodi>
plug('App')?.addListener('appUrlOpen', ({ url }) => { const c = /:\/\/k\//.test(url) && codeOf(url); if (c) { if (busy) return; if (!$('modal').hidden) closeModal(); return join(c); } const g = /:\/\/anna\/([\d-]{10})\/(?:([a-z0-9]+)\/)?(\d)$/.exec(url); if (g) given({ day: g[1], pet: g[2], slot: +g[3] }); });
sync();
Notif?.addListener('localNotificationActionPerformed', ({ actionId, notification }) => {
  if (actionId === 'annettu') given(notification?.extra);
});
/** Annettu-nappi muistutuksesta tai widgetistä */
function given(x) {
  if (!S.ready) return; const p = byId(x?.pet || '0'); if (!p) return toast(T('Lemmikkiä ei enää ole.'));
  const f = L.feedFromNotif(p, x, Date.now()), name = L.mealName(p, x.slot);
  if (f) addFeed(p, f, T('{0} annettu', name)); else toast(label(p, T('{0} on jo kirjattu', name)));
}
if (loadFailed) toast(T('Tallennettuja tietoja ei voitu lukea.'));
})();
