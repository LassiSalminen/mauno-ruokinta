// Kaksi puhelinta ja oikea palvelin (palvelin/ portissa 8797)
const { test, expect } = require('@playwright/test');
const LIVE = 'https://nomps.concentricapp.com', DEV = 'http://127.0.0.1:8797';
async function phone(browser, info) {
  const ctx = await browser.newContext({ ...info.project.use, baseURL: 'http://localhost:4180/' }), page = await ctx.newPage(); page.errors = []; page.on('pageerror', e => page.errors.push(e.message)); page.net = true;
  await ctx.route(`${LIVE}/**`, async r => { if (!page.net) return r.abort(); const q = r.request(); if (q.method() === 'OPTIONS') return r.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' } }); await r.fulfill({ response: await r.fetch({ url: q.url().replace(LIVE, DEV) }) }).catch(() => {}); });
  await page.addInitScript(() => { navigator.share = async d => { window.shared = d.text; }; }); await page.goto('./'); return page;
}
const meal = (p, i) => p.locator(`[data-meal="${i}"]`);
const wake = p => p.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
test('perhejako kahdella puhelimella', async ({ browser }, info) => {
  const a = await phone(browser, info), b = await phone(browser, info);
  await a.fill('[name=name]', 'Mauno'); await a.fill('[name=kg]', '12,5'); for (let i = 0; i < 3; i++) await a.click('#next');
  await meal(a, 0).click(); await a.click('.card [data-act=invite]'); await a.screenshot({ path: 'kuvat/5-kutsu.png' }); await a.fill('[name=me]', 'Lassi'); await a.click('#modalForm .pri');
  await expect(a.locator('#modalTitle')).toHaveText('Kutsu on valmis'); await a.click('#modalForm .pri'); const link = (await a.evaluate(() => window.shared)).match(/https:\S+/)[0];
  // Vanha kutsu ja katkennut verkko eivät hukkaa kirjoitettua, ja koko viestin voi liittää
  await expect(a.locator('#toastTxt')).toContainText('on liittynyt'); await b.click('#joinBtn'); await b.fill('[name=link]', link.slice(0, -4) + 'zzzz'); await b.fill('[name=me]', 'Annika'); await b.click('#modalForm .pri'); await expect(b.locator('#toastTxt')).toContainText('vanhentunut'); await expect(b.locator('[name=me]')).toHaveValue('Annika');
  await b.fill('[name=link]', `Moi! ${link} Liity tästä.`); b.net = false; await b.click('#modalForm .pri'); await expect(b.locator('#toastTxt')).toContainText('Ei yhteyttä'); await expect(b.locator('#modal')).toBeVisible(); b.net = true; await b.click('#modalForm .pri');
  await expect(b.locator('h1')).toHaveText('Mauno'); await expect(meal(b, 0)).toContainText('Lassi');
  await wake(a); await expect(a.locator('#toastTxt')).toContainText('Annika liittyi perheeseen');
  // Annika antaa iltaruoan, Lassi näkee
  await meal(b, 1).click(); await expect(meal(b, 1)).toContainText('sinä'); await b.waitForTimeout(1200); await wake(a); await expect(meal(a, 1)).toContainText('Annika'); await a.screenshot({ path: 'kuvat/6-perhe.png' });
  // Kumoaminen kulkee
  await b.click('#toastUndo'); await b.waitForTimeout(1200); await wake(a); await expect(meal(a, 1)).not.toContainText('Annettu');
  // Sama ateria ilman verkkoa molemmilla: ensin perille ehtinyt jää
  a.net = b.net = false; await meal(a, 1).click(); await meal(b, 1).click(); await expect(b.locator('main')).toContainText('Ei yhteyttä'); await b.reload(); await expect(meal(b, 1)).toContainText('Annettu');
  a.net = true; await wake(a); await expect(a.locator('main')).not.toContainText('Ei yhteyttä'); b.net = true; await wake(b); await expect(b.locator('#toastTxt')).toContainText('Lassi oli jo antanut'); await expect(meal(b, 1)).toContainText('Lassi');
  // Asetusten yhtäaikainen muutos: eri kohdat säilyvät
  await a.click('[data-go=settings]'); await a.fill('[name=kg]', '14'); await b.click('[data-go=settings]'); await b.fill('[name=warn]', '10'); await b.click('#ok'); await b.waitForTimeout(1200); await a.click('#ok'); await a.waitForTimeout(1200); await wake(b); await b.waitForTimeout(800);
  await b.click('[data-go=settings]'); await expect(b.locator('[name=kg]')).toHaveValue('14'); await a.click('[data-go=settings]'); await expect(a.locator('[name=warn]')).toHaveValue('10');
  await expect(a.locator('main')).toContainText('Annika'); await a.locator('.card', { hasText: 'Perhe' }).first().screenshot({ path: 'kuvat/7-jasenet.png' });
  // Toinen lemmikki: lisäys, kirjaus ja poisto kulkevat
  await a.click('[data-go=home]'); await b.click('[data-go=home]'); await a.click('[data-act=add]'); await a.click('[data-v=kissa]'); await a.fill('[name=name]', 'Misu'); await a.fill('[name=kg]', '4'); for (let i = 0; i < 3; i++) await a.click('#next');
  await a.waitForTimeout(1200); await wake(b); const cat = p => p.locator('.pet', { hasText: 'Misu' }); await expect(b.locator('.pet')).toHaveCount(2); await cat(b).locator('[data-meal="0"]').click(); await b.waitForTimeout(1200); await wake(a); await expect(cat(a)).toContainText('Annika'); await a.screenshot({ path: 'kuvat/17-perhe-monta.png', fullPage: true });
  await cat(b).locator('[data-open]').click(); await b.click('[data-go=settings]'); await b.click('[data-act=remove]'); await b.click('#modalForm .pri'); await expect(b.locator('h1')).toHaveText('Mauno'); await b.waitForTimeout(1200); await wake(a); await expect(a.locator('h1')).toHaveText('Mauno'); await a.click('[data-go=settings]');
  // Poistaminen perheestä
  await a.click('[data-kick]'); await a.click('#modalForm .pri'); await expect(a.locator('[data-kick]')).toHaveCount(0); await wake(b); await expect(b.locator('.alert')).toContainText('Et ole enää perheessä'); await b.reload(); await expect(b.locator('.alert')).toContainText('Et ole enää perheessä'); await b.screenshot({ path: 'kuvat/10-poistettu.png' }); await b.click('[data-act=seen]'); await expect(b.locator('.alert')).toHaveCount(0);
  await a.click('[data-act=leave]'); await a.click('#modalForm .pri'); await expect(a.locator('#toastTxt')).toContainText('Poistuit'); expect(a.errors.concat(b.errors)).toEqual([]);
});

test('lapsen puhelin', async ({ browser }, info) => {
  const a = await phone(browser, info), b = await phone(browser, info); await a.fill('[name=name]', 'Mauno'); await a.fill('[name=kg]', '12,5'); for (let i = 0; i < 3; i++) await a.click('#next'); await meal(a, 0).click();
  await a.click('[data-go=settings]'); await a.click('[data-act=inviteChild]'); await a.screenshot({ path: 'kuvat/20-lapsen-kutsu.png' }); await a.fill('[name=kid]', 'Eetu'); await a.fill('[name=me]', 'Äiti'); await a.click('#modalForm .pri'); await expect(a.locator('#modalTitle')).toHaveText('Lisää lapsen puhelin'); // lupa puuttuu
  await a.check('[name=ok]'); await a.click('#modalForm .pri'); await expect(a.locator('#modalTitle')).toHaveText('Kutsu on valmis'); await a.click('#modalForm .pri'); const link = (await a.evaluate(() => window.shared)).match(/https:\S+/)[0]; expect(link).toContain('/k/lapsi-');
  await b.click('#joinBtn'); await b.fill('[name=link]', link); await b.click('#modalForm .pri'); await expect(b.locator('h1')).toHaveText('Kuka saa ruokaa?'); await expect(b.locator('.kid')).toHaveCount(2); await expect(b.locator('.kid.given')).toContainText('Äiti'); for (const s of ['[data-go=settings]', '[data-act=invite]', '[data-act=add]', '[data-act=extra]', '[data-act=care]']) await expect(b.locator(s)).toHaveCount(0); await b.screenshot({ path: 'kuvat/21-lapsi.png' });
  await b.click('[data-act=notifs]'); await expect(b.locator('[data-notif=meal]')).toBeChecked(); await expect(b.locator('[data-notif=news]')).toBeChecked(); for (const k of ['late', 'care', 'stock']) await expect(b.locator(`[data-notif=${k}]`)).not.toBeChecked(); await b.check('[data-notif=late]'); await b.screenshot({ path: 'kuvat/31-lapsen-muistutukset.png' }); await b.click('#modalForm .pri');
  await meal(b, 0).click(); await expect(b.locator('#toastTxt')).toContainText('Älä anna uudestaan'); await expect(meal(b, 0)).toContainText('Annettu'); await meal(b, 1).click(); await expect(b.locator('h1')).toContainText('Kaikki ovat syöneet'); await b.waitForTimeout(1200); await b.screenshot({ path: 'kuvat/22-lapsi-valmis.png' }); await wake(a); await a.waitForTimeout(800); await expect(a.locator('#fam')).toContainText('Eetu (lapsi)'); await a.click('[data-go=home]'); await expect(meal(a, 1)).toContainText('Eetu');
  await meal(b, 1).click(); await b.click('#modalForm .pri'); await expect(meal(b, 1)).not.toContainText('Annettu'); await b.waitForTimeout(1200); await wake(a); await expect(meal(a, 1)).not.toContainText('Annettu');
  const q = async ok => { await b.click('[data-act=adult]'); const m = (await b.locator('#modalForm label').innerText()).match(/(\d) × (\d)/); await b.fill('[name=x]', String(m[1] * m[2] + (ok ? 0 : 1))); await b.click('#modalForm .pri'); }; await q(false); await expect(b.locator('#toastTxt')).toContainText('Väärin'); await q(true); await expect(b.locator('#modalTitle')).toHaveText('Lapsen puhelin'); await b.click('#mNo');
  await a.click('[data-go=settings]'); await a.click('[data-kick]'); await a.click('#modalForm .pri'); await expect(a.locator('[data-kick]')).toHaveCount(0); await wake(b); await expect(b.locator('h1')).toHaveText('Kuka syö?'); await a.click('[data-act=leave]'); await a.click('#modalForm .pri'); await expect(a.locator('#toastTxt')).toContainText('Poistuit'); expect(a.errors.concat(b.errors)).toEqual([]);
});
