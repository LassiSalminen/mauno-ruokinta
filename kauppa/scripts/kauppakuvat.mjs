// Kauppasivun kuvat kansioon kauppakuvat/: npm start käyntiin, sitten node scripts/kauppakuvat.mjs. Muut kielet: KIELI=en tai KIELI=sv, kansio kauppakuvat/<kieli>/
import { chromium } from '@playwright/test';
import { mkdir, readFile } from 'node:fs/promises';
const K = process.env.KIELI || 'fi', { loc, fam, pets, care: joint, t: TX } = {
  fi: { loc: 'fi-FI', fam: ['Äiti', 'Isä', 'Elli'], pets: ['Rekku', 'Misu'], care: 'Nivelravinne', t: ['Onko joku jo ruokkinut?', 'Näet sen yhdellä silmäyksellä.', 'Lapsikin osaa', 'Isot napit. Ei asetuksia.', 'Ruoka ei lopu yllättäen', 'Tiedät, montako päivää pussi riittää.', 'Lääkkeet ja kynnet muistissa', 'Muistutus tulee ajallaan.', 'Onko koira tai kissa jo syönyt?'] },
  en: { loc: 'en-GB', fam: ['Mum', 'Dad', 'Ella'], pets: ['Buddy', 'Misty'], care: 'Joint supplement', t: ['Has anyone fed the pet?', 'See it at a glance.', 'Easy for kids too', 'Big buttons. No settings.', 'Never run out of food', 'See how many days the bag will last.', 'Remember meds and nails', 'Reminders right on time.', 'Has the dog or cat been fed?'] },
  sv: { loc: 'sv-SE', fam: ['Mamma', 'Pappa', 'Elli'], pets: ['Bella', 'Misse'], care: 'Ledtillskott', t: ['Har någon redan gett mat?', 'Du ser det direkt.', 'Barnen klarar det också', 'Stora knappar. Inga inställningar.', 'Maten tar inte slut oväntat', 'Se hur många dagar påsen räcker.', 'Kom ihåg medicin och klor', 'Påminnelsen kommer i tid.', 'Har hunden eller katten fått mat?'] },
}[K];
const OUT = K === 'fi' ? 'kauppakuvat' : `kauppakuvat/${K}`, NOW = new Date('2026-11-16T17:20:00+02:00'), ME = 'm1', MEMBERS = [{ id: 'm1', name: fam[0] }, { id: 'm2', name: fam[1] }, { id: 'm3', name: fam[2], child: true }];
await mkdir(OUT, { recursive: true });
const b = await chromium.launch({ executablePath: process.env.CHROME || undefined }), c = await b.newContext({ viewport: { width: 380, height: 700 }, deviceScaleFactor: 3, locale: loc, timezoneId: 'Europe/Helsinki' }), p = await c.newPage();
p.setDefaultTimeout(8000); await p.clock.install({ time: NOW });
await p.route('https://nomps.concentricapp.com/**', () => {});
const form = async (name, kg) => { await p.fill('[name=name]', name); await p.fill('[name=kg]', kg); await p.click('#next'); await p.click('#next'); await p.click('[data-chips=mode] [data-v=g]'); await p.click('#next'); };
await p.goto('http://localhost:4180/'); await form(pets[0], '12,5');
await p.click('[data-act=bag]'); await p.fill('[name=kg]', '12'); await p.click('#modalForm .pri');
for (const [kind, name] of [['laake', joint], ['kynnet', '']]) { await p.click('[data-act=care]'); await p.selectOption('[name=kind]', kind); if (name) await p.fill('#modalForm [name=name]', name); await p.click('#modalForm .pri'); }
await p.click('[data-act=add]'); await p.click('[data-v=kissa]'); await form(pets[1], '4');
// Viikon kirjaukset ja perhe suoraan tallennettuun tilaan
const set = o => p.evaluate(({ o, MEMBERS, ME }) => {
  const S = JSON.parse(localStorage['mauno-v1']), L = window.Logic, now = Date.now();
  S.fam = { token: 'kuva', me: o.child ? 'm3' : ME, rev: 0, seen: {}, members: MEMBERS, ...(o.child && { child: true }) };
  S.pets.forEach((q, n) => { q.began = now - 9 * 864e5; q.feeds = []; for (let d = -7; d <= 0; d++) for (const s of [0, 1]) { const t = L.at(now, d, s ? 17 : 7, 5 + n * 3 + s * 2), day = L.ymd(t); if (d === 0 && s === 1 && n >= (o.eveningDone ?? 0)) continue; q.feeds.push({ id: `${day}:${s}:${n}`, slot: s, g: n ? 25 : 85, c: t, t, day, by: ['m2', 'm1', 'm3'][(n + s + d + 9) % 3] }); } });
  if (o.noCare) S.pets.forEach(q => { q.care = []; });
  localStorage['mauno-v1'] = JSON.stringify(S);
}, { o, MEMBERS, ME });
const css = '#toast,.toast{display:none!important}';
const snap = async () => { await p.clock.runFor(6000); await p.addStyleTag({ content: css }); return 'data:image/png;base64,' + (await p.screenshot()).toString('base64'); };
const pics = [];
await set({ eveningDone: 1 }); await p.reload(); pics.push([TX[0], TX[1], await snap()]);
await set({ child: true }); await p.reload(); pics.push([TX[2], TX[3], await snap()]);
await set({ eveningDone: 0 }); await p.reload(); await p.locator('[data-open="0"]').click(); await p.locator('[data-meal="0"]').evaluate(e => window.scrollTo(0, e.getBoundingClientRect().top + scrollY - 20)); const care = await snap();
await set({ eveningDone: 0, noCare: true }); await p.reload(); await p.locator('[data-open="0"]').click(); await p.locator('[data-meal="0"]').evaluate(e => window.scrollTo(0, e.getBoundingClientRect().top + scrollY - 20)); pics.push([TX[4], TX[5], await snap()]);
pics.push([TX[6], TX[7], care]);
const font = (await readFile('www/fonts/archivo.woff2')).toString('base64'), logo = (await readFile('www/concentric.svg')).toString('base64'), icon = (await readFile('assets/icon-only.png')).toString('base64');
const HEAD = `<style>@font-face{font-family:N;src:url(data:font/woff2;base64,${font});font-weight:100 900;font-stretch:62% 125%}*{box-sizing:border-box;margin:0}body{font-family:N;background:#d3cabc;color:#2b2620;font-weight:450;overflow:hidden}`;
const q = await (await b.newContext()).newPage(), draw = async (n, w, h, html) => { await q.setViewportSize({ width: w, height: h }); await q.setContent(html); await q.evaluate(() => document.fonts.ready); await q.waitForTimeout(200); await q.screenshot({ path: `${OUT}/${n}.png` }); };
for (const [i, [t, s, img]] of pics.entries()) await draw(`puhelin-${i + 1}`, 1080, 1920, `${HEAD}h1{font-size:78px;font-weight:760;font-stretch:112%;letter-spacing:-.02em;line-height:1.05;text-align:center;padding:90px 60px 0}p{font-size:42px;text-align:center;padding:18px 60px 0}img{position:absolute;bottom:0;left:130px;width:820px;border-radius:56px 56px 0 0;border:14px solid #2b2620;border-bottom:0}</style><h1>${t}</h1><p>${s}</p><img src="${img}">`);
await draw('ikoni-512', 512, 512, `<style>*{margin:0}</style><img width=512 height=512 src="data:image/png;base64,${icon}">`);
await draw('esittelykuva-1024x500', 1024, 500, `${HEAD}body{display:flex;align-items:center;height:500px;padding:0 40px;gap:24px}img{width:340px;height:340px}h1{font-size:112px;font-weight:760;font-stretch:112%;letter-spacing:-.02em;line-height:1}p{font-size:35px;margin-top:10px;white-space:nowrap}h2{font-size:30px;font-weight:450;margin-top:10px;display:flex;align-items:center;gap:12px}h2 img{width:300px;height:50px}</style><img src="data:image/png;base64,${icon}"><div><h1>Nomps</h1><h2>by <img src="data:image/svg+xml;base64,${logo}"></h2><p>${TX[8]}</p></div>`);
await b.close();
