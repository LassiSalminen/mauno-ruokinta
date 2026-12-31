// Käy sovelluksen läpi Android-emulaattorissa: aloitus, kirjaus, uudelleenkäynnistys ja ajastetut ilmoitukset.
import { _android } from '@playwright/test';
import assert from 'node:assert';
import { mkdir } from 'node:fs/promises';
const PKG = 'com.maunoapp.koira', [d] = await _android.devices();
await mkdir('laite', { recursive: true });
const open = async () => { await d.shell(`am start -W -n ${PKG}/.MainActivity`); const w = await d.webView({ pkg: PKG }, { timeout: 60000 }); return w.page(); };
const shot = n => d.screenshot({ path: `laite/${n}.png` });
// Hitaan emulaattorin aloitusnäyttö voi jumittua, ja sen virheikkuna söisi näppäinpainallukset
await d.shell('settings put global hide_error_dialogs 1'); await d.shell('am broadcast -a android.intent.action.CLOSE_SYSTEM_DIALOGS');
await d.shell(`pm grant ${PKG} android.permission.POST_NOTIFICATIONS`);
let p = await open(); p.setDefaultTimeout(30000);
// Emulaattorin kieli on englanti: ensin tarkistetaan se, sitten testi jatkuu suomeksi
assert.equal(await p.evaluate(() => document.documentElement.lang), 'en', 'kieli tulee puhelimesta');
await p.evaluate(() => { localStorage.setItem('kieli', 'fi'); location.reload(); }); await p.waitForSelector('html[lang=fi] [name=name]'); await p.waitForTimeout(1000);
await p.fill('[name=name]', 'Mauno'); await p.fill('[name=kg]', '12,5'); await shot('1-koira'); await p.click('#next');
await p.click('[data-v=raaka]'); await shot('2-ruoka'); await p.click('#next'); await shot('3-ateriat'); await p.click('#next');
await p.click('[data-meal="0"]'); await p.waitForTimeout(2000); await shot('4-etusivu');
const getPend = () => p.evaluate(async () => (await window.Capacitor.Plugins.LocalNotifications.getPending()).notifications); let pend = [];
for (let i = 0; i < 20 && !pend.length; i++) { pend = await getPend(); await p.waitForTimeout(500); }
console.log('ajastettuja', pend.length, JSON.stringify(pend[0]));
assert.ok(pend.length > 20 && pend.length <= 60, 'ilmoitukset ajastettu');
assert.ok(pend.some(n => /sulamaan/.test(n.body)));
const alarms = String(await d.shell('dumpsys alarm')); assert.ok(alarms.includes(PKG), 'hälytys näkyy järjestelmässä');
await d.shell(`am force-stop ${PKG}`); p = await open();
await p.waitForSelector('[data-meal="0"].done', { timeout: 30000 }); console.log('tiedot säilyivät uudelleenkäynnistyksessä');
await shot('5-uudelleen');
// Sisältö ei saa jäädä tilapalkin tai navigointipalkin alle
console.log('ylätunniste', JSON.stringify(await p.evaluate(() => ({ top: document.querySelector('.top').getBoundingClientRect().top, vh: innerHeight, screen: screen.height, dpr: devicePixelRatio, pad: getComputedStyle(document.querySelector('main')).paddingTop }))));
console.log(String(await d.shell('dumpsys window | grep -E "mCurrentFocus|statusBars|navigationBars" | head -8')));
await p.click('[data-go=settings]'); await p.waitForSelector('#ok');
await p.evaluate(() => { window.backs = 0; window.Capacitor.Plugins.App.addListener('backButton', () => { window.backs++; }); }); await p.waitForTimeout(1000);
await d.shell('input keyevent 4'); await p.waitForTimeout(3000);
const st = await p.evaluate(() => ({ backs: window.backs, h1: document.querySelector('h1')?.textContent, vis: document.visibilityState })); console.log('takaisin', JSON.stringify(st));
console.log(String(await d.shell('dumpsys window | grep mCurrentFocus'))); await shot('6-takaisin');
console.log(String(await d.shell('logcat -d -t 400')).split('\n').filter(l => /Capacitor|chromium|AndroidRuntime/.test(l)).slice(-40).join('\n'));
assert.equal(st.h1, 'Mauno', 'takaisin-ele palaa etusivulle');

// Oikea muistutus: ateria parin minuutin päähän, sovellus taustalle, odota ilmoitusta ja paina Annettu
await p.click('[data-go=settings]');
const time = await p.evaluate(() => { const t = new Date(Date.now() + 2 * 6e4); return [t.getHours(), t.getMinutes()].map(x => String(x).padStart(2, '0')).join(':'); });
await p.fill('[name=time1]', time); await p.click('#ok'); await p.waitForTimeout(3000);
await d.shell('input keyevent 3'); await new Promise(r => setTimeout(r, 2000)); await d.shell(`am kill ${PKG}`);
console.log('sovelluksen prosessi', JSON.stringify(String(await d.shell(`pidof ${PKG} || true`)).trim()));
const wait = ms => new Promise(r => setTimeout(r, ms)), t0 = Date.now(); let seen = false;
while (!seen && Date.now() - t0 < 15 * 6e4) { await wait(5000); seen = String(await d.shell('dumpsys notification --noredact')).includes('Iltaruoka'); }
console.log('ilmoitus saapui', seen, Math.round((Date.now() - t0) / 1000), 's ajastuksesta, tavoite', time); assert.ok(seen, 'ilmoitus saapui');
await d.shell('cmd statusbar expand-notifications'); await wait(3000); await shot('7-muistutus');
const find = async re => { await d.shell('uiautomator dump /sdcard/ui.xml'); const x = String(await d.shell('cat /sdcard/ui.xml')); const m = x.match(re); if (!m) console.log(x.replace(/></g, '>\n<').split('\n').filter(l => /text="[^"]+"/.test(l)).map(l => l.match(/text="[^"]+"/)[0]).join(' ')); return m && [(+m[1] + +m[3]) / 2 | 0, (+m[2] + +m[4]) / 2 | 0]; };
// Vain tämän muistutuksen pitää poistua: samalla minuutilla voi tulla muitakin, esim. sulatusmuistutus klo 19
const records = async () => String(await d.shell('dumpsys notification --noredact')).split(/(?=NotificationRecord\()/).filter(x => x.startsWith('NotificationRecord(') && x.split('\n')[0].includes(PKG)), idOf = x => x.split('\n')[0].match(/\bid=(-?\d+)/)?.[1];
const mealId = (await records()).filter(x => /\(🥩 Iltaruoka|Iltaruoka:/.test(x)).map(idOf)[0]; assert.ok(mealId, 'muistutuksen tunnus löytyi');
const at = await find(/text="Annettu"[^>]*bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/i); assert.ok(at, 'Annettu-nappi näkyy'); 
await d.shell(`input tap ${at[0]} ${at[1]}`); await wait(5000);
p = await (await d.webView({ pkg: PKG }, { timeout: 60000 })).page(); await p.waitForSelector('[data-meal="1"].done', { timeout: 30000 });
console.log('Annettu-nappi kirjasi aterian:', await p.textContent('[data-meal="1"]')); await shot('8-annettu');
await d.shell(`am broadcast -n ${PKG}/.TestNews --es type care --es pet 0 --es id toinen --es kind muu --es time 03:00 --es at ${Date.now()} --es name Annika`); await wait(2000);
const left = (await records()).map(idOf); console.log('ilmoituksia jäljellä', left.length, 'muistutus', mealId); assert.ok(left.length > 0, 'toinen ilmoitus jäi näkyviin'); assert.ok(!left.includes(mealId), 'muistutus poistui');

// Widget: lisää kotinäytölle, kirjaa ateria siitä
await p.click('[data-meal="0"]').catch(() => {}); await p.click('#mDel').catch(() => {}); await p.waitForTimeout(1000); await p.click('[data-go=settings]'); await p.click('[data-act=widget]'); await wait(4000); await shot('9-widgetin-lisays');
const add = await find(/text="[^"]*(?:Add to home|Add automatically)[^"]*"[^>]*bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/i); assert.ok(add, 'widgetin lisäys näkyy'); await d.shell(`input tap ${add[0]} ${add[1]}`); await wait(3000);
await d.shell('input keyevent 3'); await wait(4000); await shot('10-widget');
const btn = await find(/text="Aamuruoka annettu"[^>]*bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/); assert.ok(btn, 'widget näyttää seuraavan aterian'); await d.shell(`input tap ${btn[0]} ${btn[1]}`); await wait(4000);
await p.waitForSelector('[data-go=home]', { timeout: 5000 }).then(() => p.click('[data-go=home]')).catch(() => {}); await p.waitForSelector('[data-meal="0"].done', { timeout: 15000 });
await d.shell('input keyevent 3'); await wait(3000); await shot('11-widget-annettu'); assert.ok(await find(/text="✅ Kaikki ruoat annettu tänään"[^>]*bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/), 'widget päivittyi'); console.log('widget kirjasi aterian ja päivittyi');
// Kutsulinkki avaa liittymisen
await d.shell(`am start -W -a android.intent.action.VIEW -d com.maunoapp.koira://k/abcdefghijklmnopqrstuv`); await wait(2000); assert.equal(await p.textContent('#modalTitle'), 'Liity perheeseen'); console.log('kutsulinkki avaa liittymisen');
// Firebase: puhelin saa laitetunnuksen
// Firebasen palvelu vastaa välillä virheellä, joten yritetään kuten sovellus: uudelleen
let tok; for (let i = 0; i < 6; i++) { tok = await p.evaluate(() => Promise.race([window.Capacitor.Plugins.Widget.pushToken(), new Promise(r => setTimeout(() => r({ error: 'ei vastausta 25 s' }), 25000))])); if (tok.token) break; console.log('laitetunnus, yritys', i + 1, JSON.stringify(tok)); await wait(10000); }
console.log('laitetunnus', tok.token ? `saatu (${tok.token.length} merkkiä)` : JSON.stringify(tok)); assert.ok(tok.token, 'Firebase antaa laitetunnuksen');
// Perheen ilmoitus sovelluksen ollessa kiinni: huomisen muistutus pois, ilmoitus näkyviin
await p.click('#mNo').catch(() => {}); const day = await p.evaluate(() => { const L = window.Logic; return { d: L.ymd(L.at(Date.now(), 1, 12, 0)), today: L.ymd(Date.now()) }; });
await d.shell('input keyevent 3'); await wait(1000); await d.shell(`am kill ${PKG}`);
const alarms0 = (String(await d.shell('dumpsys alarm')).match(/TimedNotificationPublisher/g) || []).length;
const news = (dd, slot, type) => d.shell(`am broadcast -n ${PKG}/.TestNews --es type ${type} --es day ${dd} --es slot ${slot} --es at ${Date.now()} --es g 85 --es name Annika`);
await news(day.today, 0, 'undo'); await news(day.d, 0, 'feed'); await wait(3000);
const nd = String(await d.shell('dumpsys notification --noredact')); assert.ok(nd.includes('Annika antoi aamuruoan klo'), 'perheen ilmoitus näkyy'); assert.ok(nd.includes('Annika perui kirjauksen: aamuruoan'));
const alarms1 = (String(await d.shell('dumpsys alarm')).match(/TimedNotificationPublisher/g) || []).length; console.log('muistutuksia ennen ja jälkeen', alarms0, alarms1); assert.ok(alarms1 < alarms0, 'annetun aterian muistutus peruttiin');
await d.shell(`am broadcast -n ${PKG}/.TestNews --es type care --es pet 0 --es id testi --es kind laake --es time 09:00 --es at ${Date.now()} --es name Annika`); await wait(2000); assert.ok(String(await d.shell('dumpsys notification --noredact')).includes('Annika merkitsi tehdyksi: lääke'), 'hoidon ilmoitus näkyy');
await shot('12-perhe'); assert.ok(await find(/text="Aamuruoka annettu"[^>]*bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/), 'widget päivittyi perheen kirjauksesta'); console.log('perheen ilmoitus toimii sovelluksen ollessa kiinni');
// Oikea perhe oikealla palvelimella ja oikea push Firebasen läpi. Testiperhe poistetaan lopuksi.
const API = 'https://nomps.concentricapp.com', call = async (n, b, t) => { const r = await fetch(`${API}/api/${n}`, { method: 'POST', headers: t ? { authorization: `Bearer ${t}` } : {}, body: JSON.stringify(b ?? {}) }); if (!r.ok) throw new Error(`${n} ${r.status} ${await r.text()}`); return r.json(); };
const up = await fetch(`${API}/tietosuoja`).then(r => r.status, e => String(e)); console.log('palvelin', up);
if (up !== 200) console.log('OHITETTU: palvelin ei ole päällä, joten oikeaa pushia ei testattu');
else {
  p = await open(); p.setDefaultTimeout(30000); await p.click('#mNo', { timeout: 3000 }).catch(() => {}); await p.click('[data-go=settings]', { timeout: 5000 }).catch(() => {});
  await p.click('[data-act=invite]'); await p.fill('[name=me]', 'Puhelin'); await p.click('#modalForm .pri'); await p.waitForFunction(() => document.querySelector('#modalTitle')?.textContent === 'Kutsu on valmis');
  const mine = await p.evaluate(async () => JSON.parse((await window.Capacitor.Plugins.Preferences.get({ key: 'mauno-v1' })).value).fam.token); let b;
  try {
    for (let i = 0; i < 30; i++) { const f = await p.evaluate(async () => JSON.parse((await window.Capacitor.Plugins.Preferences.get({ key: 'mauno-v1' })).value).fam); if (f.push) break; await wait(1000); }
    const { code } = await call('kutsu', {}, mine); b = await call('liity', { code, name: 'Testaaja' }); const st = await call('sync', { since: 0 }, b.token); assert.ok(st.items.some(i => i.key === 'dog'), 'koira kulki palvelimen kautta');
    await d.shell('input keyevent 3'); await wait(2000); await d.shell(`am kill ${PKG}`);
    const now = Date.now(), t1 = now, id = `f:testi${now}`; await call('sync', { since: st.rev, push: [{ key: id, base: 0, json: JSON.stringify({ id: id.slice(2), c: now, t: now, day: day.today, slot: null, g: 7 }) }] }, b.token);
    let ok = false; while (!ok && Date.now() - t1 < 90000) { await wait(1000); ok = String(await d.shell('dumpsys notification --noredact')).includes('Testaaja antoi lisäannoksen 7 g'); }
    console.log('oikea push', ok ? `perillä ${Math.round((Date.now() - t1) / 1000)} s` : 'EI TULLUT'); await shot('13-oikea-push'); assert.ok(ok, 'oikea push saapui');
  } finally { if (b) await call('poistu', {}, b.token).catch(e => console.log(e.message)); await call('poistu', {}, mine).catch(e => console.log(e.message)); console.log('testiperhe poistettu'); }
}
// Toinen lemmikki: kissa, oma muistutus, widget koskee kaikkia ja perheen uutinen osuu oikeaan
p = await open(); p.setDefaultTimeout(30000); await p.click('#mNo', { timeout: 3000 }).catch(() => {}); await p.click('[data-act=seen]', { timeout: 3000 }).catch(() => {});
await p.click('[data-act=add]'); await p.click('[data-v=kissa]'); await p.fill('[name=name]', 'Misu'); await p.fill('[name=kg]', '4'); await p.click('#next');
// Viivakoodin lukija avautuu ja sulkeutuu, ja ruoka löytyy mukana tulevasta listasta
await d.shell(`pm grant ${PKG} android.permission.CAMERA`); await p.click('#scan'); await wait(6000); const cam = String(await d.shell('dumpsys activity activities | grep -E "topResumedActivity|ResumedActivity"')); console.log('lukija', cam.trim().slice(0, 200)); await shot('17-lukija'); assert.ok(cam.includes(PKG) && !cam.includes('MainActivity'), 'viivakoodin lukija avautuu');
await d.shell('input keyevent 4'); await wait(3000); await p.fill('[name=q]', 'bilanx steril'); await p.click('[data-food]'); await p.waitForSelector('.hit.on'); await shot('18-ruoka'); console.log('ruoka valittu listalta');
await p.click('#next'); assert.equal(await p.textContent('#cup0'), '1 kuppi'); await shot('19-kuppi'); await p.click('#next');
await p.waitForSelector('.pet >> nth=1'); await p.waitForTimeout(3000);
// Hoito: lääkemuistutus ajastuu, ja merkitty siirtyy huomiseen
await p.click('.pet:has-text("Misu") [data-open]'); await p.click('[data-act=care]'); await p.fill('[name=name]', 'Testilääke'); await p.fill('#modalForm [name=time]', '23:58'); await p.click('#modalForm .pri'); await p.waitForTimeout(2500);
// Tämän päivän muistutus häviää, ja jakso siirtyy päivällä eteenpäin, joten määrä pysyy samana
const med = async () => (await getPend()).filter(n => /Testilääke/.test(n.body)).map(n => n.id), today = await p.evaluate(() => window.Logic.ymd(Date.now())), m0 = await med(), cid = await p.getAttribute('[data-care]', 'data-care'), cpet = await p.getAttribute('[data-care]', 'data-pet'), due = await p.evaluate(([id, pet, d]) => window.Logic.careId({ id, time: '23:58' }, d, pet), [cid, cpet, today]); await p.click('[data-care]'); await p.waitForSelector('.care.done'); await p.waitForTimeout(2500); const m1 = await med(); console.log('lääkemuistutuksia', m0.length, m1.length, 'tämän päivän', m0.includes(due), m1.includes(due)); assert.ok(m0.includes(due) && !m1.includes(due) && m1.length > 3, 'lääkemuistutus ajastui ja peruttiin'); await shot('19-hoito'); await p.click('[data-go=all]');
await shot('14-kaksi'); pend = await getPend(); assert.ok(pend.length <= 60 && pend.some(n => n.title === 'Misu') && pend.some(n => n.title === 'Mauno'), 'molemmilla on muistutukset');
while (await p.$('.pet:has-text("Mauno") .meal:not(.done)')) { await p.click('.pet:has-text("Mauno") .meal:not(.done)'); await p.waitForTimeout(500); }
await d.shell('input keyevent 3'); await wait(3000); await shot('15-widget-kaksi'); const mb = await find(/text="Misu: aamuruoka annettu"[^>]*bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/); assert.ok(mb, 'widget näyttää kissan aterian'); await d.shell(`input tap ${mb[0]} ${mb[1]}`); await wait(4000);
await p.waitForSelector('.pet:has-text("Misu") [data-meal="0"].done', { timeout: 15000 }); console.log('widget kirjasi kissan aterian');
const pid = await p.getAttribute('.pet:has-text("Misu") [data-meal="0"]', 'data-pet'); await d.shell('input keyevent 3'); await wait(1000); await d.shell(`am kill ${PKG}`);
const n0 = (String(await d.shell('dumpsys alarm')).match(/TimedNotificationPublisher/g) || []).length;
await d.shell(`am broadcast -n ${PKG}/.TestNews --es type feed --es pet ${pid} --es day ${day.d} --es slot 0 --es at ${Date.now()} --es g 25 --es name Annika`); await wait(3000);
const n1 = (String(await d.shell('dumpsys alarm')).match(/TimedNotificationPublisher/g) || []).length; console.log('kissan muistutus peruttiin', n0, n1); assert.ok(n1 < n0, 'kissan huominen muistutus peruttiin'); await shot('16-loppu');
await d.close();
