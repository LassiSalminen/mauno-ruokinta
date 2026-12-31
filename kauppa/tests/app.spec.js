const { test, expect } = require('@playwright/test');
const NOON = new Date('2026-11-16T12:00:00+02:00');
test.beforeEach(async ({ page }) => { page.errors = []; page.on('pageerror', e => page.errors.push(e.message)); page.on('console', m => { if (m.type() === 'error' && !/favicon/.test(m.location().url)) page.errors.push(m.text()); }); await page.clock.install({ time: NOON }); page.sent = []; await page.route('https://nomps.concentricapp.com/**', r => { const q = r.request(); page.sent.push(`${q.method()} ${new URL(q.url()).pathname} ${q.postData() || ''}`); return q.url().endsWith('/ruoat') ? r.fulfill({ json: page.rows || [], headers: { 'access-control-allow-origin': '*' } }) : q.method() === 'OPTIONS' ? r.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' } }) : r.fulfill({ json: { id: 'abcdefabcdefabcd' }, headers: { 'access-control-allow-origin': '*' } }); }); });
test.afterEach(async ({ page }) => { expect(page.errors).toEqual([]); });
async function start(page) {
  await page.goto('./'); await expect(page.locator('#miss')).toBeEmpty();
  await page.fill('[name=name]', 'Mauno'); await page.fill('[name=kg]', '12,5'); await page.click('#next');
  await page.click('summary'); await page.click('[data-v=kcalkg]'); await page.fill('[name=kcal]', '3640'); await page.click('#next');
  await page.click('[data-chips=mode] [data-v=g]'); await expect(page.locator('[name=dayG]')).toHaveValue('175'); await page.click('#next');
  await expect(page.locator('h1')).toHaveText('Mauno');
}
test('aloitus, ateria yhdellä painalluksella, kumoa ja tallennus', async ({ page }) => {
  await start(page);
  await page.click('[data-meal="0"]'); await expect(page.locator('[data-meal="0"]')).toContainText('Annettu klo 12.00');
  await page.click('#toastUndo'); await expect(page.locator('[data-meal="0"]')).not.toContainText('Annettu');
  await page.click('[data-meal="0"]'); await page.reload(); await expect(page.locator('[data-meal="0"]')).toContainText('Annettu');
});
test('jo annettua ateriaa ei kirjata kahdesti, vaan sitä muokataan', async ({ page }) => {
  await start(page); await page.click('[data-meal="0"]'); await page.click('[data-meal="0"]');
  await expect(page.locator('#modalTitle')).toHaveText('Aamuruoka on jo annettu');
  await page.fill('#modalForm [name=g]', '100'); await page.fill('#modalForm [name=time]', '07:45'); await page.click('#modalForm .pri');
  await expect(page.locator('[data-meal="0"]')).toContainText('07.45'); await expect(page.locator('main')).toContainText('100 / 175 g');
});
test('ruokapakkaus vähenee ja varoittaa', async ({ page }) => {
  await start(page); await page.click('[data-act=bag]'); await page.fill('[name=kg]', '1'); await page.click('#modalForm .pri');
  await expect(page.locator('.alert')).toContainText('noin 5 päivässä');
  await page.clock.runFor(1000); await page.click('[data-act=extra]'); await page.fill('#modalForm [name=g]', '500'); await page.click('#modalForm .pri');
  await expect(page.locator('main')).toContainText('0,5 kg');
});
test('pennulle ei ehdoteta määrää', async ({ page }) => {
  await page.goto('./'); await page.fill('[name=name]', 'Pikku'); await page.click('[data-v=pentu]'); await expect(page.locator('[name=name]')).toHaveValue('Pikku'); await page.fill('[name=kg]', '3'); await page.click('#next'); await page.click('#next');
  await page.click('[data-chips=mode] [data-v=g]'); await page.click('#next'); await expect(page.locator('#miss')).toContainText('montako grammaa'); await expect(page.locator('[name=dayG]')).toBeFocused(); await expect(page.locator('.mrow')).toHaveCount(3);
  await page.fill('[name=dayG]', '100'); await expect(page.locator('[name=g2]')).toHaveValue('34'); await expect(page.locator('#miss')).toBeEmpty();
});
test('asetusten muutos ei hävitä kirjauksia; omaa määrää ei lasketa yli', async ({ page }) => {
  await start(page); await page.click('[data-meal="0"]'); await page.click('[data-go=settings]'); await page.fill('[name=kg]', '14'); await expect(page.locator('[name=dayG]')).toHaveValue('175');
  await page.click('#ok'); await expect(page.locator('[data-meal="0"]')).toContainText('Annettu');
});
test('nimi näytetään tekstinä, ei HTML:nä', async ({ page }) => {
  await page.goto('./'); await page.fill('[name=name]', '<img src=x onerror=1>'); await page.fill('[name=kg]', '10'); for (let i = 0; i < 3; i++) await page.click('#next');
  await expect(page.locator('h1')).toHaveText('<img src=x onerror=1>');
});
test('keskiyön yli auki ollut näkymä vaihtuu uuteen päivään', async ({ page }) => {
  await start(page); await page.click('[data-meal="1"]'); await page.clock.fastForward('13:00:00'); await expect(page.locator('[data-meal="1"]')).not.toContainText('Annettu');
});
test('kaiken voi poistaa, ja verkosta haetaan vain ruokalista', async ({ page }) => {
  const out = []; page.on('request', r => { if (!r.url().startsWith('http://localhost') && !r.url().startsWith('data:')) out.push(r.url()); });
  await start(page); await page.click('[data-go=settings]'); await page.click('#wipe'); await page.click('#modalForm .pri');
  await expect(page.locator('h1')).toHaveText('Kuka syö?'); await page.reload(); await expect(page.locator('h1')).toHaveText('Kuka syö?'); expect([...new Set(out)]).toEqual(['https://nomps.concentricapp.com/ruoat']); expect(new Set(page.sent)).toEqual(new Set(['GET /ruoat ']));
});
test('kuvakaappaukset ja leveys 320 px', async ({ page }) => {
  const shot = n => page.screenshot({ path: `kuvat/${n}.png` });
  await page.goto('./'); await page.fill('[name=name]', 'Mauno'); await page.fill('[name=kg]', '12,5'); await shot('1-koira'); await page.click('#next'); await shot('2-ruoka'); await page.click('#next'); await page.click('[data-chips=mode] [data-v=g]'); await shot('3-ateriat'); await page.click('#next');
  await page.click('[data-act=bag]'); await page.fill('[name=kg]', '12'); await page.click('#modalForm .pri'); await page.click('[data-meal="0"]'); await page.clock.runFor(7000); await shot('4-etusivu');
  await page.setViewportSize({ width: 320, height: 640 }); for (const v of ['settings', 'home']) { await page.click(`[data-go=${v}]`); expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320); }
});
test('testaajien löydökset: historia, puuttuva tieto ja ateriamäärän vaihto kesken päivän', async ({ page }) => {
  await page.goto('./'); await expect(page.locator('#miss')).toBeEmpty(); await page.click('#next'); await expect(page.locator('#miss')).toHaveText('Kirjoita koiran nimi ja paino.'); await expect(page.locator('[name=name]')).toBeFocused(); await page.fill('[name=name]', 'Helmi'); await expect(page.locator('#miss')).toHaveText('Kirjoita koiran paino kiloina.'); await page.fill('[name=kg]', '500'); await expect(page.locator('#miss')).toContainText('enintään 120 kg'); await page.screenshot({ path: 'kuvat/8-puuttuu.png' });
  await page.fill('[name=kg]', '6'); await expect(page.locator('#miss')).toBeEmpty(); await page.click('#next'); await page.click('#next'); await page.click('[data-chips=mode] [data-v=g]'); await page.fill('[name=dayG]', '100'); await page.click('#next');
  await expect(page.locator('.week b.off')).toHaveCount(6); await expect(page.locator('.week')).toContainText('0/2');
  await page.click('[data-meal="0"]'); await page.click('[data-go=settings]'); await page.click('[data-chips=n] [data-v="3"]'); await expect(page.locator('[name=time0]')).toHaveValue('07:30'); await page.click('#ok');
  await page.click('[data-meal="1"]'); await page.click('[data-meal="2"]'); await expect(page.locator('main')).toContainText('100 / 100 g'); await page.screenshot({ path: 'kuvat/9-kolme.png', fullPage: true });
  await page.clock.fastForward('24:00:00'); await expect(page.locator('[data-meal="1"]')).toContainText('33 g'); await expect(page.locator('.week b.off')).toHaveCount(5);
});

async function add(page, name, kg, kind = 'koira') { await page.click('[data-act=add]'); await expect(page.locator('h1')).toHaveText('Kuka tuli lisää?'); await page.click(`[data-v=${kind}]`); await page.fill('[name=name]', name); await page.fill('[name=kg]', kg); if (await page.locator('#next').isEnabled()) await page.click('#next'); }
test('monta koiraa ja kissaa: kirjaus etusivulta, yhteinen pakkaus, asetukset ja poisto', async ({ page }) => {
  await start(page); await page.click('[data-meal="0"]'); await page.click('[data-act=bag]'); await page.fill('[name=kg]', '12'); await page.click('#modalForm .pri');
  await add(page, 'Misu', '40', 'kissa'); // 40 kg ei käy kissalle
  await expect(page.locator('#miss')).toContainText('enintään 20 kg'); await page.fill('[name=kg]', '4'); await page.screenshot({ path: 'kuvat/11-kissa.png' }); await page.click('#next'); await expect(page.locator('[data-chips=bag]')).toHaveCount(0); await page.click('#next'); await page.click('[data-chips=mode] [data-v=g]'); await expect(page.locator('[name=dayG]')).toHaveValue('50'); await page.click('#next');
  await expect(page.locator('h1')).toHaveText('Tänään'); await expect(page.locator('main')).toContainText('3 ateriaa antamatta');
  await add(page, 'Rex', '30'); await page.click('[data-chips=bag] [data-v="0"]'); await page.screenshot({ path: 'kuvat/12-pakkaus.png' }); await page.click('#next'); await page.click('[data-chips=mode] [data-v=g]'); await page.click('#next');
  const misu = page.locator('.pet', { hasText: 'Misu' }), rex = page.locator('.pet', { hasText: 'Rex' });
  await misu.locator('[data-meal="0"]').click(); await expect(misu.locator('.done')).toContainText('Klo 12.00'); await expect(page.locator('#toastTxt')).toHaveText('Misu: aamuruoka annettu'); await expect(rex.locator('.done')).toHaveCount(0); await expect(rex).toContainText('Klo 07.30 · ');
  await page.click('#toastUndo'); await expect(misu.locator('.done')).toHaveCount(0); await misu.locator('[data-meal="0"]').click(); await page.clock.runFor(7000); await page.screenshot({ path: 'kuvat/13-kaikki.png', fullPage: true });
  await page.clock.runFor(1000); await rex.locator('[data-meal="0"]').click(); await rex.locator('[data-open]').click(); await expect(page.locator('h1')).toHaveText('Rex'); await expect(page.locator('main')).toContainText('Yhteinen pakkaus: Mauno ja Rex'); await expect(page.locator('.big')).toHaveText('11,8 kg'); await page.screenshot({ path: 'kuvat/14-rex.png', fullPage: true });
  await page.click('[data-go=settings]'); await page.fill('[name=kg]', '31'); await page.click('#ok'); await expect(page.locator('h1')).toHaveText('Rex'); await page.click('[data-go=all]');
  await page.reload(); await expect(page.locator('.pet')).toHaveCount(3); await page.click('[data-go=settings]'); await expect(page.locator('main')).toContainText('31 kg'); await page.screenshot({ path: 'kuvat/15-asetukset.png', fullPage: true });
  await page.setViewportSize({ width: 320, height: 640 }); expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320); await page.click('[data-go=home]'); expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320); await page.screenshot({ path: 'kuvat/16-kapea.png', fullPage: true });
  await page.locator('[data-open="0"]').click(); await page.click('[data-go=settings]'); await page.click('[data-act=remove]'); await page.click('#modalForm .pri'); await expect(page.locator('.pet')).toHaveCount(2);
  await rex.locator('[data-open]').click(); await expect(page.locator('.big')).toHaveText('11,8 kg'); await page.click('[data-go=settings]'); await page.click('[data-act=remove]'); await page.click('#modalForm .pri');
  await expect(page.locator('h1')).toHaveText('Misu'); await expect(page.locator('[data-meal="0"]')).toContainText('Annettu'); await page.click('[data-act=add]'); await page.click('#cancelAdd'); await expect(page.locator('h1')).toHaveText('Misu');
});
test('edellisen version tiedot säilyvät päivityksessä', async ({ page }) => {
  const old = { dog: { name: 'Mauno', kg: 12.5, age: 'aikuinen', active: false, photo: '' }, food: { type: 'raaka', name: '', kcal100: null, dl: null }, meals: [{ time: '07:30', g: 85 }, { time: '17:00', g: 90 }], stock: { g: 9000, t: NOON.getTime() - 1e7 }, warnDays: 7, remind: true, thaw: true, feeds: [{ id: 'a', c: NOON.getTime() - 9e6, t: NOON.getTime() - 9e6, day: '2026-11-16', slot: 0, g: 85 }], fam: null, used: null, start: '2026-11-14', ready: true };
  await page.addInitScript(v => { if (!localStorage.getItem('mauno-v1')) localStorage.setItem('mauno-v1', v); }, JSON.stringify(old)); await page.goto('./');
  await expect(page.locator('h1')).toHaveText('Mauno'); await expect(page.locator('[data-meal="0"]')).toContainText('Annettu klo 09.30'); await expect(page.locator('.big')).toHaveText('8,9 kg');
  await add(page, 'Misu', '4', 'kissa'); await page.click('#next'); await page.click('#next'); await page.reload(); await expect(page.locator('.pet')).toHaveCount(2); await expect(page.locator('.pet').first()).toContainText('Klo 09.30');
});

test('ruoka valitaan listalta, tai puuttuva ilmoitetaan ja täydentyy myöhemmin', async ({ page }) => {
  await page.goto('./'); await page.fill('[name=name]', 'Musti'); await page.fill('[name=kg]', '12,5'); await page.click('#next');
  await expect(page.locator('[data-brand]').first()).toBeVisible(); await expect(page.locator('[data-brand="Whiskas"]')).toHaveCount(0); await page.screenshot({ path: 'kuvat/27-merkit.png', fullPage: true });
  await page.click('[data-brand="Hau-Hau"]'); expect(await page.locator('[data-food]').count()).toBeGreaterThan(15); await expect(page.locator('[data-brand]')).toHaveCount(0); await page.fill('[name=q]', ''); await expect(page.locator('[data-brand="Brit"]')).toBeVisible();
  await page.fill('[name=q]', 'hau hau loh riis'); await expect(page.locator('[data-food]')).toHaveCount(1); await page.screenshot({ path: 'kuvat/18-haku.png' }); await page.click('[data-food]'); await expect(page.locator('.hit.on')).toContainText('385 kcal'); await page.screenshot({ path: 'kuvat/19-valittu.png' });
  await page.click('#next'); await page.click('[data-chips=mode] [data-v=g]'); await expect(page.locator('[name=dayG]')).toHaveValue('165'); await page.click('#next'); expect(page.sent.filter(x => x.startsWith('POST'))).toEqual([]);
  await page.click('[data-act=add]'); await page.click('[data-v=kissa]'); await page.fill('[name=name]', 'Mirri'); await page.fill('[name=kg]', '4'); await page.click('#next'); await page.fill('[name=q]', 'Hau-Hau'); await expect(page.locator('[data-food]')).toHaveCount(0);
  await page.fill('[name=q]', '<b>Mirrin oma'); await page.click('[data-nofood]'); await expect(page.locator('.hit.on')).toContainText('<b>Mirrin oma'); await page.click('#next'); await page.click('[data-chips=mode] [data-v=g]'); await expect(page.locator('[name=dayG]')).toHaveValue('50'); await page.click('#next');
  await expect.poll(() => page.sent.filter(x => x.startsWith('POST'))).toEqual(['POST /api/puuttuu {"name":"<b>Mirrin oma","kind":"c"}']);
  page.rows = [['', 'Mirrin', 'Oma', 'c', 'kuiva', 400, 0, 'abcdefabcdefabcd'], ['', 'Rikki', 'Rivi', 'c', 'outo', 400]]; await page.clock.fastForward('25:00:00'); await page.reload();
  await page.locator('.pet', { hasText: 'Mirri' }).locator('[data-open]').click(); await expect(page.locator('.alert')).toContainText('Ruoan tiedot löytyivät'); await page.click('.alert [data-go=settings]'); await expect(page.locator('.hit.on')).toContainText('Mirrin Oma'); await expect(page.locator('.hit.on')).toContainText('400 kcal'); await expect(page.locator('[name=dayG]')).toHaveValue('50'); await page.click('#ok'); await expect(page.locator('.alert')).toHaveCount(0);
});

test('hoito: muistutus, merkintä, peruminen ja poisto', async ({ page }) => {
  await start(page); await page.click('[data-act=care]'); await page.screenshot({ path: 'kuvat/23-hoito-uusi.png' }); await page.fill('#modalForm [name=name]', 'Nivel<b>'); await page.click('#modalForm .pri'); await expect(page.locator('[data-care]')).toContainText('Lääke: Nivel<b>'); await page.screenshot({ path: 'kuvat/24-hoito.png', fullPage: true });
  await page.click('[data-care]'); await expect(page.locator('.care.done')).toContainText('Annettu klo 12.00'); await expect(page.locator('#care')).toContainText('Seuraavaksi 17.11.'); await page.reload(); await page.click('[data-care]'); await page.click('#modalForm .pri'); await expect(page.locator('[data-care]')).toContainText('Merkitse'); await page.click('[data-care]'); await page.click('#toastUndo'); await expect(page.locator('[data-care]')).toContainText('Merkitse');
  await page.click('[data-act=care]'); await page.selectOption('[name=kind]', 'rokote'); await expect(page.locator('[name=every]')).toHaveValue('1y'); await page.fill('#modalForm [name=next]', '2027-03-01'); await page.click('#modalForm .pri'); await expect(page.locator('[data-care]')).toHaveCount(1); await expect(page.locator('#care')).toContainText('1.3.2027');
  await page.setViewportSize({ width: 320, height: 640 }); expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  await page.click('[data-careedit] >> nth=0'); await page.click('#cDel'); await expect(page.locator('[data-care]')).toHaveCount(0); await page.click('#toastUndo'); await expect(page.locator('[data-care]')).toHaveCount(1);
});

test('mittakuppi: aloitus ilman grammoja, kirjaus, kupin paino ja vaihto grammoihin', async ({ page }) => {
  await page.goto('./'); await page.fill('[name=name]', 'Mauno'); await page.fill('[name=kg]', '12,5'); await page.click('#next'); await page.click('#next');
  await expect(page.locator('#cup0')).toHaveText('1 kuppi'); await expect(page.locator('[name=dayG]')).toHaveCount(0); await page.click('[data-step="1"][data-i="0"]'); await expect(page.locator('#cup0')).toHaveText('1½ kuppia'); for (let i = 0; i < 9; i++) await page.click('[data-step="-1"][data-i="1"]'); await expect(page.locator('#cup1')).toHaveText('¼ kuppia'); await page.click('[data-step="1"][data-i="1"]'); await page.screenshot({ path: 'kuvat/25-kuppi.png' });
  await page.setViewportSize({ width: 320, height: 640 }); expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320); await page.setViewportSize({ width: 390, height: 844 }); await page.click('#next');
  const main = page.locator('main'), m = i => page.locator(`[data-meal="${i}"]`); await expect(m(0)).toContainText('1½ kuppia'); await expect(main).toContainText('0 / 2 kuppia'); await expect(main).not.toContainText(/\d g\b/); await expect(page.locator('[data-act=bag]')).toHaveCount(0);
  await m(0).click(); await expect(main).toContainText('1,5 / 2 kuppia'); await page.clock.runFor(7000); await page.screenshot({ path: 'kuvat/26-kuppi-etusivu.png', fullPage: true });
  await m(0).click(); await page.fill('#modalForm [name=g]', '1'); await page.click('#modalForm .pri'); await expect(main).toContainText('1 / 2 kuppia'); await page.click('[data-act=extra]'); await page.fill('#modalForm [name=g]', '0,5'); await page.click('#modalForm .pri'); await expect(main).toContainText('½ kuppia'); await expect(main).toContainText('1,5 / 2 kuppia');
  await page.click('[data-act=cup]'); await page.fill('[name=cup]', '80'); await page.click('#modalForm .pri'); await expect(m(0)).toContainText('80 g'); await expect(m(1)).toContainText('½ kuppia40 g'); await page.click('[data-act=bag]'); await page.fill('[name=kg]', '1,6'); await page.click('#modalForm .pri'); await expect(main).toContainText('noin 10 päivää');
  await page.reload(); await page.click('[data-go=settings]'); await expect(page.locator('[name=cup]')).toHaveValue('80'); await page.click('[data-chips=mode] [data-v=g]'); await expect(page.locator('[name=dayG]')).toHaveValue('160'); await page.click('[data-chips=mode] [data-v=kuppi]'); await expect(page.locator('#cup0')).toHaveText('1½ kuppia'); await page.click('[data-chips=mode] [data-v=g]'); await page.click('#ok');
  await expect(main).toContainText('120 / 160 g'); await expect(main).toContainText('noin 10 päivää');
});
test('mittakuppi: pentu pääsee alkuun, ja märkäruoka on grammoina', async ({ page }) => {
  await page.goto('./'); await page.fill('[name=name]', 'Pikku'); await page.click('[data-v=pentu]'); await page.fill('[name=kg]', '3'); await page.click('#next'); await page.click('#next'); await expect(page.locator('.mrow.cups')).toHaveCount(3); await page.click('#next'); await expect(page.locator('h1')).toHaveText('Pikku');
  await page.click('[data-go=settings]'); await page.click('[data-v=marka]'); await expect(page.locator('[data-chips=mode]')).toHaveCount(0); await expect(page.locator('#ok')).toBeDisabled(); await page.fill('[name=dayG]', '300'); await page.click('#ok'); await expect(page.locator('[data-meal="0"]')).toContainText('100 g');
});

test('ruokaa ei löydy: päivän määrä tulee pussin ohjeesta', async ({ page }) => {
  await page.goto('./'); await page.fill('[name=name]', 'Musti'); await page.fill('[name=kg]', '12,5'); await page.click('#next'); await expect(page.locator('[name=guide]')).toHaveCount(0);
  await page.fill('[name=q]', 'Outo merkki'); await page.click('[data-nofood]'); await page.fill('[name=guide]', '3'); await page.click('#next'); await expect(page.locator('[name=guide]')).toBeFocused(); await expect(page.locator('#miss')).toContainText('pussin ohje'); await page.fill('[name=guide]', '181'); await page.screenshot({ path: 'kuvat/28-pussin-ohje.png', fullPage: true });
  await page.setViewportSize({ width: 320, height: 640 }); expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320); await page.setViewportSize({ width: 390, height: 844 });
  await page.click('#next'); await expect(page.locator('[name=dayG]')).toHaveValue('181'); await expect(page.locator('#dayNote')).toContainText('Pussin ohje on 181 g'); await page.screenshot({ path: 'kuvat/29-ohje-maara.png', fullPage: true }); await page.click('#next');
  await expect(page.locator('main')).toContainText('0 / 181 g'); await page.reload(); await page.click('[data-go=settings]'); await expect(page.locator('[name=guide]')).toHaveValue('181'); await page.fill('[name=guide]', '200'); await expect(page.locator('[name=dayG]')).toHaveValue('200');
  await page.fill('[name=kg]', '14'); await expect(page.locator('[name=dayG]')).toHaveValue('200'); await page.fill('[name=kg]', '12,5'); await page.click('#foodX'); await expect(page.locator('[name=guide]')).toHaveCount(0); await page.fill('[name=q]', 'jahti energia'); await page.click('[data-food]'); await expect(page.locator('[name=guide]')).toHaveCount(0); await expect(page.locator('[name=dayG]')).toHaveValue('200'); await page.click('#ok'); await expect(page.locator('main')).toContainText('0 / 200 g');
});

test('muistutukset valitaan puhelimittain', async ({ page }) => {
  await page.goto('./'); await page.fill('[name=name]', 'Musti'); await page.fill('[name=kg]', '12,5'); for (let i = 0; i < 3; i++) await page.click('#next'); await page.click('[data-go=settings]');
  await expect(page.locator('[data-notif]')).toHaveCount(4); for (const k of ['meal', 'late', 'care', 'stock']) await expect(page.locator(`[data-notif=${k}]`)).toBeChecked(); await expect(page.locator('[name=remind]')).toHaveCount(0);
  await page.uncheck('[data-notif=late]'); await page.uncheck('[data-notif=meal]'); await page.fill('[name=kg]', '13'); await page.click('#ok'); await page.reload(); await page.click('[data-go=settings]');
  await expect(page.locator('[data-notif=meal]')).not.toBeChecked(); await expect(page.locator('[data-notif=late]')).not.toBeChecked(); await expect(page.locator('[data-notif=care]')).toBeChecked(); await page.locator('#notifs').screenshot({ path: 'kuvat/30-muistutukset.png' });
  await page.setViewportSize({ width: 320, height: 640 }); expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});

test('uusi käyttäjä: vanhoja aterioita ei moitita, muutokset säilyvät takaisin-napilla ja ruoan loppuminen yhdellä lomakkeella', async ({ page }) => {
  await page.clock.setFixedTime(new Date(2026, 10, 16, 20, 0)); await page.goto('./'); await expect(page.locator('main')).toContainText('onko lemmikki jo syönyt'); await page.fill('[name=name]', 'Musti'); await page.fill('[name=kg]', '20'); await page.click('#next'); await expect(page.locator('main')).toContainText('lisätä sen myöhemmin'); await page.click('#next');
  await expect(page.locator('#cupEst')).toContainText('noin 245 g päivässä'); await page.screenshot({ path: 'kuvat/32-kupit.png' }); await page.click('#next'); await expect(page.locator('main')).not.toContainText('ei vielä kirjattu'); await expect(page.locator('main')).toContainText('Huomenna uusi päivä');
  await page.click('[data-act=cup]'); await page.fill('[name=cup]', '100'); await page.fill('#modalForm [name=kg]', '12'); await page.click('#modalForm .pri'); await expect(page.locator('main')).toContainText('noin 60 päivää');
  await page.click('[data-go=settings]'); await page.fill('[name=kg]', '21'); await page.click('[data-go=home]'); await expect(page.locator('#toastTxt')).toContainText('Muutokset tallennettu'); await page.reload(); await page.click('[data-go=settings]'); await expect(page.locator('[name=kg]')).toHaveValue('21');
  await page.fill('[name=kg]', ''); await page.click('[data-go=home]'); await expect(page.locator('#toastTxt')).toContainText('ei tallennettu'); await page.click('[data-go=settings]'); await expect(page.locator('[name=kg]')).toHaveValue('21'); await page.click('[data-go=home]'); await expect(page.locator('h1')).toHaveText('Musti');
});

const quick = async page => { await page.goto('./'); await page.fill('[name=name]', 'Musti'); await page.fill('[name=kg]', '12,5'); for (let i = 0; i < 3; i++) await page.click('#next'); };
test('Premium: vuosi korostettuna, säästöt oikein, eikä ostoa voi tehdä ennen kauppaa; kaikki on silti auki', async ({ page }) => {
  await page.goto('./'); await page.fill('[name=name]', 'Musti'); await page.click('[data-go=kayttoehdot]'); await expect(page.locator('.doc')).toContainText('eläinlääkäri'); await page.click('header .icon'); await expect(page.locator('[name=name]')).toHaveValue('Musti'); await quick(page); await page.click('[data-go=settings]'); await page.click('.promo[data-go=premium]'); await expect(page.locator('[data-term=v]')).toHaveAttribute('aria-pressed', 'true'); await expect(page.locator('[data-term=v]')).toContainText('Säästä 49 %'); await expect(page.locator('[data-term=v]')).toContainText('29,89 €'); await expect(page.locator('.buy')).toBeDisabled(); await expect(page.locator('main')).toContainText('ilmaiseksi'); await page.screenshot({ path: 'kuvat/33-premium.png', fullPage: true });
  await page.click('[data-plan] [data-v=yksin]'); await expect(page.locator('[data-term=v]')).toContainText('Säästä 44 %'); await expect(page.locator('[data-term=v]')).toContainText('15,89 €'); await page.click('[data-term=kk]'); await expect(page.locator('main')).toContainText('kuukauden välein samaan hintaan (2,99 €)');
  await page.setViewportSize({ width: 320, height: 640 }); expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320); await page.setViewportSize({ width: 390, height: 844 });
  for (const [k, t] of [['tilausehdot', 'Peruuttamisoikeus'], ['kayttoehdot', 'Ruokamäärät ovat arvioita']]) { await page.click(`[data-go=${k}]`); await expect(page.locator('.doc')).toContainText(t); await page.click('header .icon'); await expect(page.locator('h1')).toHaveText('Nomps Premium'); }
  await page.click('header .icon'); await expect(page.locator('h1')).toHaveText('Asetukset'); await page.click('[data-act=add]'); await expect(page.locator('h1')).toHaveText('Kuka tuli lisää?');
});
test('Premium-lukot, kun kauppa on auki: ilmaisessa yksi lemmikki, 30 päivää eikä mitään poistu', async ({ page }) => {
  await page.addInitScript(() => { window.NOMPS_SHOP = true; }); await quick(page); await expect(page.locator('.promo')).toHaveCount(0); await page.click('[data-act=add]'); await expect(page.locator('h1')).toHaveText('Nomps Premium'); await page.click('.buy'); await expect(page.locator('#toastTxt')).toContainText('Mitään ei veloitettu'); await page.click('header .icon');
  const key = await page.evaluate(() => Object.keys(localStorage).find(k => localStorage[k].includes('"pets"'))); const put = f => page.evaluate(([k, f]) => { const S = JSON.parse(localStorage[k]); (0, eval)(`(${f})`)(S); localStorage[k] = JSON.stringify(S); }, [key, f]);
  await put(`S => { const p = S.pets[0]; p.began = Date.now() - 100 * 864e5; for (let i = 1; i < 100; i++) { const t = Date.now() - i * 864e5, day = Logic.ymd(t); p.feeds.push({ id: day + ':0', slot: 0, g: 90, c: t, t, day }); } p.feeds.reverse(); }`);
  await page.reload(); await expect(page.locator('.promo')).toContainText('säästät 49 %'); await page.click('.week ~ [data-go=history]'); await expect(page.locator('.day')).toHaveCount(30); await expect(page.locator('main')).toContainText('koko vuoden historia'); await expect(page.locator('main')).toContainText('Seuraa painoa'); await expect(page.locator('[data-act=weigh]')).toHaveCount(0); await page.screenshot({ path: 'kuvat/34-lukot.png' });
  await page.click('header .icon'); await page.click('[data-go=settings]'); await expect(page.locator('[data-notif=stock]')).toHaveCount(0); await put('S => { S.pro = "yksin"; }'); await page.reload(); await expect(page.locator('.promo')).toHaveCount(0); await page.click('[data-go=history]'); await page.click('[data-act=more]'); await page.click('[data-act=more]'); await expect(page.locator('.day')).toHaveCount(100);
  await put('S => { delete S.pro; }'); await page.reload(); await page.click('[data-act=noAd]'); await page.reload(); await expect(page.locator('.promo')).toHaveCount(0);
});
test('paino: punnitus piirtää käyrän ja säilyy', async ({ page }) => {
  await page.clock.setFixedTime(new Date(2026, 10, 16, 12, 0)); await quick(page); await page.clock.setFixedTime(new Date(2026, 11, 16, 12, 0)); await page.reload(); await page.click('[data-go=history]'); await page.click('[data-act=weigh]'); await page.fill('#modalForm [name=kg]', '14'); await page.click('#modalForm .pri'); await expect(page.locator('#toastTxt')).toContainText('Tarkista ruoan määrä'); await expect(page.locator('svg')).toBeVisible(); await page.screenshot({ path: 'kuvat/35-paino.png' });
  await page.clock.setFixedTime(new Date(2026, 11, 20, 12, 0)); await page.reload(); await page.click('[data-go=settings]'); await expect(page.locator('[name=kg]')).toHaveValue('14'); await page.fill('[name=kg]', '13,5'); await page.click('#ok'); await page.click('[data-go=history]'); await expect(page.locator('circle')).toHaveCount(3); await expect(page.locator('main')).toContainText('20.12. 13,5 kg');
});

test('pieni puhelin ja hidas verkko: Jatka näkyy aina, ruokalista tulee heti ja vihje pysyy ensimmäiseen ruokaan', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 }); await page.route('https://nomps.concentricapp.com/**', () => {}); await page.goto('./'); const next = page.locator('#next'); await expect(page.locator('#joinBtn')).toBeInViewport({ ratio: 1 });
  await expect(next).toBeInViewport({ ratio: 1 }); await page.fill('[name=name]', 'Musti'); await page.fill('[name=kg]', '12,5'); await next.click(); await expect(page.locator('[data-brand]').first()).toBeVisible({ timeout: 2000 }); await expect(next).toBeInViewport({ ratio: 1 }); await page.screenshot({ path: 'kuvat/40-pieni-ruoka.png' });
  await next.click(); await expect(next).toBeInViewport({ ratio: 1 }); await next.click(); const hint = page.getByText('Paina ateriaa, kun olet antanut ruoan.'); await expect(hint).toBeVisible(); await page.locator('[data-meal="0"]').click(); await expect(hint).toHaveCount(0);
});
