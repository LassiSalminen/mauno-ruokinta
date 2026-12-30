const { test, expect } = require('@playwright/test');
const NOON = new Date('2026-11-16T12:00:00+02:00');
test.beforeEach(async ({ page }) => { page.errors = []; page.on('pageerror', e => page.errors.push(e.message)); page.on('console', m => { if (m.type() === 'error' && !/favicon/.test(m.location().url)) page.errors.push(m.text()); }); await page.clock.install({ time: NOON }); });
test.afterEach(async ({ page }) => { expect(page.errors).toEqual([]); });
async function start(page) {
  await page.goto('./'); await expect(page.locator('#next')).toBeDisabled();
  await page.fill('[name=name]', 'Mauno'); await page.fill('[name=kg]', '12,5'); await page.click('#next');
  await page.click('[data-v=kcalkg]'); await page.fill('[name=kcal]', '3640'); await page.click('#next');
  await expect(page.locator('[name=dayG]')).toHaveValue('175'); await page.click('#next');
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
  await expect(page.locator('#next')).toBeDisabled(); await expect(page.locator('.mrow')).toHaveCount(3);
  await page.fill('[name=dayG]', '100'); await expect(page.locator('[name=g2]')).toHaveValue('34'); await expect(page.locator('#next')).toBeEnabled();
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
test('kaiken voi poistaa ja mitään ei lähetetä verkkoon', async ({ page }) => {
  const out = []; page.on('request', r => { if (!r.url().startsWith('http://localhost') && !r.url().startsWith('data:')) out.push(r.url()); });
  await start(page); await page.click('[data-go=settings]'); await page.click('#wipe'); await page.click('#modalForm .pri');
  await expect(page.locator('h1')).toHaveText('Kuka syö?'); await page.reload(); await expect(page.locator('h1')).toHaveText('Kuka syö?'); expect(out).toEqual([]);
});
test('kuvakaappaukset ja leveys 320 px', async ({ page }) => {
  const shot = n => page.screenshot({ path: `kuvat/${n}.png` });
  await page.goto('./'); await page.fill('[name=name]', 'Mauno'); await page.fill('[name=kg]', '12,5'); await shot('1-koira'); await page.click('#next'); await shot('2-ruoka'); await page.click('#next'); await shot('3-ateriat'); await page.click('#next');
  await page.click('[data-act=bag]'); await page.fill('[name=kg]', '12'); await page.click('#modalForm .pri'); await page.click('[data-meal="0"]'); await page.clock.runFor(7000); await shot('4-etusivu');
  await page.setViewportSize({ width: 320, height: 640 }); for (const v of ['settings', 'home']) { await page.click(`[data-go=${v}]`); expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320); }
});
test('testaajien löydökset: historia, puuttuva tieto ja ateriamäärän vaihto kesken päivän', async ({ page }) => {
  await page.goto('./'); await expect(page.locator('#miss')).toHaveText('Kirjoita koiran nimi ja paino.'); await page.fill('[name=name]', 'Helmi'); await expect(page.locator('#miss')).toHaveText('Kirjoita koiran paino kiloina.'); await page.fill('[name=kg]', '500'); await expect(page.locator('#miss')).toContainText('enintään 120 kg'); await page.screenshot({ path: 'kuvat/8-puuttuu.png' });
  await page.fill('[name=kg]', '6'); await expect(page.locator('#miss')).toBeEmpty(); await page.click('#next'); await page.click('#next'); await page.fill('[name=dayG]', '100'); await page.click('#next');
  await expect(page.locator('.week b.off')).toHaveCount(6); await expect(page.locator('.week')).toContainText('0/2');
  await page.click('[data-meal="0"]'); await page.click('[data-go=settings]'); await page.click('[data-chips=n] [data-v="3"]'); await expect(page.locator('[name=time0]')).toHaveValue('07:30'); await page.click('#ok');
  await page.click('[data-meal="1"]'); await page.click('[data-meal="2"]'); await expect(page.locator('main')).toContainText('100 / 100 g'); await page.screenshot({ path: 'kuvat/9-kolme.png', fullPage: true });
  await page.clock.fastForward('24:00:00'); await expect(page.locator('[data-meal="1"]')).toContainText('33 g'); await expect(page.locator('.week b.off')).toHaveCount(5);
});
