const { test, expect } = require('@playwright/test');
const { prepare, onboard } = require('./helpers');

test.beforeEach(async ({ page }) => { await prepare(page); });

const meal = (page, i) => page.locator(`#meals [data-slot="${i}"]`);
const toast = page => page.locator('#toastTxt');

test('1. käyttöönottokysely tallentaa asetukset ja varastot', async ({ page }) => {
  await onboard(page);
  await expect(page.locator('#dogName .breed')).toHaveText('cockerspanieli');
  await expect(meal(page, 0)).toContainText('Aamuruoka');
  await expect(meal(page, 0)).toContainText('2 dl');
  await expect(meal(page, 1)).toContainText('2 kpl');
  await expect(page.locator('#todayTxt')).toContainText('päivässä 160 g');
  await expect(page.locator('#stock')).toContainText('5 kg');
  await expect(page.locator('#raw')).toContainText('20');
  await expect(page.locator('#foot')).toContainText('vain tähän selaimeen');

  // Tiedot säilyvät uudelleenlatauksessa (localStorage)
  await page.reload();
  await expect(page.locator('#dogName')).toContainText('Mauno');
  await expect(page.locator('#wiz')).toBeHidden();
});

test('2. aterian kirjaus ja tuplaruokinnan varoitus', async ({ page }) => {
  await onboard(page);
  await meal(page, 0).click();
  await expect(toast(page)).toContainText('Aamuruoka kirjattu');
  await expect(meal(page, 0)).toHaveClass(/done/);
  await expect(page.locator('#todayTxt')).toContainText('Syönyt 80 g');
  await expect(page.locator('#stock')).toContainText('4,9 kg');
  await expect(page.locator('#list')).toContainText('Aamuruoka');

  await meal(page, 0).click();
  await expect(page.locator('#modal')).toBeVisible();
  await expect(page.locator('#modalTitle')).toHaveText('Aamuruoka on jo annettu');
  await page.click('#mCancel');
  await expect(page.locator('#todayTxt')).toContainText('Syönyt 80 g');

  // "Kirjaa silti" kirjaa toisen kerran
  await meal(page, 0).click();
  await page.click('#modalForm button.primary');
  await expect(page.locator('#todayTxt')).toContainText('Syönyt 160 g');
});

test('3. kumoa-toiminto peruu kirjauksen', async ({ page }) => {
  await onboard(page);
  await meal(page, 0).click();
  await expect(meal(page, 0)).toHaveClass(/done/);
  await page.click('#toastUndo');
  await expect(toast(page)).toHaveText('Peruttu.');
  await expect(meal(page, 0)).not.toHaveClass(/done/);
  await expect(page.locator('#todayTxt')).toContainText('Syönyt 0 g');
  await expect(page.locator('#stock')).toContainText('5 kg');
});

test('4. sulatus ja rawNeed()', async ({ page }) => {
  await onboard(page);
  // illan 2 + huomisen 2 − jääkaapin 2 = 2
  await expect(page.locator('.thawcall')).toContainText('pitää ottaa sulamaan 2 kpl');
  expect(await page.evaluate(() => rawNeed())).toBe(2);

  await page.click('.thawcall [data-act="thawNeed"]');
  await expect(toast(page)).toContainText('2 lihapullaa sulamaan');
  await expect(page.locator('.thawcall')).toContainText('Huomisen lihapullat ovat jo jääkaapissa');
  await expect(page.locator('.rawbox').first()).toContainText('18');
  await expect(page.locator('.rawbox').nth(1)).toContainText('2 sulaa');
  expect(await page.evaluate(() => rawNeed())).toBe(0);

  // Illan raaka-ateria vähentää jääkaapista
  await meal(page, 1).click();
  await expect(toast(page)).toContainText('Iltaruoka kirjattu');
  expect(await page.evaluate(() => rawState().fr)).toBe(2);

  // Sulatuksen voi kumota
  await page.locator('#list li', { hasText: 'Sulamaan' }).locator('[data-del]').click();
  await expect(toast(page)).toContainText('Merkintä poistettu');
  expect(await page.evaluate(() => rawState().fz)).toBe(20);
});

test('5. varaston +/− ja märkäruokapurkin automaattinen vähennys', async ({ page }) => {
  await onboard(page);
  await page.click('#btnInv');
  const namit = page.locator('.inv-row', { hasText: 'Namit' });
  const wet = page.locator('.inv-row', { hasText: 'Märkäruoka' });
  await expect(namit.locator('.q')).toHaveText('3');
  await expect(wet).toContainText('vähenee aterioista');
  await namit.locator('[data-inv="+"]').click();
  await expect(namit.locator('.q')).toHaveText('4');
  await namit.locator('[data-inv="-"]').click();
  await namit.locator('[data-inv="-"]').click();
  await expect(namit.locator('.q')).toHaveText('2');
  await page.click('#invClose');

  await page.click('#btnOther');
  await page.fill('#modalForm input[name="amt"]', '1');
  await page.selectOption('#modalForm select[name="type"]', 'prk');
  await page.click('#modalForm button.primary');
  await expect(toast(page)).toContainText('kirjattu');

  await page.click('#btnInv');
  await expect(wet.locator('.q')).toHaveText('1');
  await expect(wet).toHaveClass(/low/);
  await page.click('#invClose');
  await expect(page.locator('#alerts')).toContainText('Märkäruoka vähissä');

  // Tuotteen poisto (vahvistuksella)
  await page.click('#btnInv');
  await namit.locator('[data-inv="del"]').click();
  await page.click('#modalForm button.primary');
  await expect(namit).toHaveCount(0);
  await page.click('#invClose');

  // Uusi tuote lomakkeella
  await page.click('#btnInv');
  await page.fill('#invForm input[name="name"]', 'Kanankaulat');
  await page.fill('#invForm input[name="qty"]', '6');
  await page.click('#invForm button.primary');
  await expect(page.locator('.inv-row', { hasText: 'Kanankaulat' }).locator('.q')).toHaveText('6');
});

test('6. muistiinpano ja "viimeksi"-rivi', async ({ page }) => {
  await onboard(page);
  await expect(page.locator('#lastSeen')).toBeHidden();
  await page.click('#noteChips [data-chip="0"]');
  await expect(toast(page)).toContainText('Muistiinpano lisätty');
  await expect(page.locator('#lastSeen')).toContainText('Maitohappobakteeri viimeksi 16.11. (tänään)');

  await page.fill('#noteIn', 'Kävi eläinlääkärillä');
  await page.click('#noteForm button');
  await expect(page.locator('#notes')).toContainText('Kävi eläinlääkärillä');
  await expect(page.locator('#list')).toContainText('Kävi eläinlääkärillä');

  await page.locator('#notes li', { hasText: 'Kävi eläinlääkärillä' }).locator('[data-del]').click();
  await expect(page.locator('#notes')).not.toContainText('Kävi eläinlääkärillä');
});

test('7. mobiilinäkymä 390 px ilman vaakavieritystä', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const noHScroll = async () => {
    const w = await page.evaluate(() => Math.max(document.documentElement.scrollWidth, document.body.scrollWidth));
    expect(w).toBeLessThanOrEqual(390);
  };
  await page.goto('./');
  await noHScroll();
  await onboard(page);
  await noHScroll();
  await page.click('#btnInv');
  await noHScroll();
  await page.click('#invClose');
  await page.click('#btnSettings');
  for (let i = 0; i < 4; i++) await page.click('#wizNext'); // aterianjako-vaihe, leveimpiä
  await expect(page.locator('#wizBody h2')).toContainText('jaetaan');
  await noHScroll();
});

test('Firebasea ei ole konfiguroitu → localStorage-tila, ei kirjautumisnäkymää', async ({ page }) => {
  await page.goto('./');
  expect(await page.evaluate(() => typeof window.claude)).toBe('undefined');
  await expect(page.locator('#fbGate')).toHaveCount(0);
  await expect(page.locator('#acct')).toBeHidden();
});

test('8. energia: lihapullat lasketaan kuivaruoaksi', async ({ page }) => {
  await onboard(page);
  await expect(page.locator('#todayTxt')).toContainText('kuivaruoaksi laskettuna');
  await page.evaluate(() => { localStorage.setItem('koira-ruokinta-v1', JSON.stringify({ ...JSON.parse(localStorage.getItem('koira-ruokinta-v1')),
    rawBase: { freezer: 20, fridge: 4, t: Date.now() - 60e3 } })); });
  await page.reload();
  await meal(page, 1).click();
  // 2 × 50 g raakaa = 43 g kuivaruokana (160 / 370 kcal)
  await expect(page.locator('#todayTxt')).toContainText('Syönyt 43 g');
});

test('9. nappulapäivä: unohtunut sulatus → lihapullat vaihtuvat nappulaan', async ({ page }) => {
  await onboard(page);
  await expect(page.locator('.thawcall')).toContainText('pitää ottaa sulamaan 2 kpl');
  // Huomenna nappulapäivä → ei sulatettavaa huomiseksi
  await page.click('[data-day="tomorrow"][data-v="kuiva"]');
  await expect(toast(page)).toContainText('Huomenna nappulapäivä');
  await expect(page.locator('.thawcall')).toContainText('Huomenna nappulapäivä');
  // Jääkaapissa on vain 2 sulaa pullaa; syödään ne ja tehdään tästä päivästä nappulapäivä modaalista
  await page.click('[data-day="tomorrow"][data-v="raaka"]');
  await page.evaluate(() => { const d = JSON.parse(localStorage.getItem('koira-ruokinta-v1')); d.rawBase.fridge = 0; localStorage.setItem('koira-ruokinta-v1', JSON.stringify(d)); });
  await page.reload();
  await meal(page, 1).click();
  await expect(page.locator('#modalTitle')).toHaveText('Lihapullat eivät ole sulaneet');
  await page.click('[data-act="kibToday"]');
  await expect(page.locator('#modal')).toBeHidden();
  await expect(meal(page, 1)).toContainText('nappulapäivä');
  await expect(meal(page, 1)).toContainText('1,1 dl');
  await meal(page, 1).click();
  await expect(toast(page)).toContainText('Iltaruoka kirjattu');
  await expect(page.locator('#stock')).toContainText('5 kg'); // 44 g pois 5 kg:sta → 4,96 → näkyy 5 kg
  // Asetus säilyy uudelleenlatauksessa
  await page.reload();
  await expect(page.locator('[data-day="today"][data-v="kuiva"]')).toHaveClass(/on/);
});

test('10. seka-ateria: lihapullat ja nappula samalla aterialla', async ({ page }) => {
  await onboard(page);
  await page.click('#btnSettings');
  for (let i = 0; i < 6 && !(await page.locator('#wizBody h2', { hasText: 'jaetaan' }).count()); i++) await page.click('#wizNext');
  await page.click('[data-type="seka"][data-i="1"]');
  await page.fill('[data-amt="1"]', '2');
  await page.click('[data-unit="g"][data-i="1"]');
  await page.fill('[data-kib="1"]', '40');
  while (await page.locator('#wizNext').textContent() !== 'Tallenna') await page.click('#wizNext');
  await page.click('#wizNext');
  await expect(page.locator('#wiz')).toBeHidden();
  await expect(meal(page, 1)).toContainText('2 kpl + 40 g');
  await meal(page, 1).click();
  await expect(toast(page)).toContainText('Iltaruoka kirjattu');
  await expect(page.locator('#list')).toContainText('2 kpl + 40 g');
  expect(await page.evaluate(() => stockG())).toBe(4960);
  expect(await page.evaluate(() => rawState().fr)).toBe(0);
});

test('11. ruokatietokanta: ehdotus, oma ruoka taulukolla ja käyttö asetuksissa', async ({ page }) => {
  await onboard(page);
  await page.click('#btnInv');
  await page.click('#invFoods');
  await expect(page.locator('#foods')).toBeVisible();
  // Valmis ehdotus: SMAAK 188 kcal, 15 g pullat
  await page.locator('.food-row.preset', { hasText: 'SMAAK' }).locator('[data-food="preset"]').click();
  await expect(page.locator('#foodList .food-row:not(.preset)')).toContainText('SMAAK');
  // Oma kuivaruoka: energia ravintotiedoista ja ruokintataulukko
  await page.fill('#foodForm [name="brand"]', 'Testi');
  await page.fill('#foodForm [name="name"]', 'Nappula');
  await page.locator('#foodForm summary').click();
  await page.fill('[data-an="protein"]', '25'); await page.fill('[data-an="fat"]', '14');
  await page.fill('[data-an="ash"]', '8.5'); await page.fill('[data-an="fiber"]', '3');
  await page.click('#foodCalc');
  await expect(page.locator('#foodForm [name="kcal"]')).toHaveValue('345');
  await page.fill('#foodForm [name="table"]', '10 kg: 150–180\n15 kg: 200–240');
  await page.click('#foodSave');
  await expect(page.locator('#foodList')).toContainText('Testi Nappula');
  await page.click('#foodsClose'); await page.click('#invClose');

  // Asetukset: paino 13 kg → valmistajan suositus 180–216 g
  await page.click('#btnSettings');
  for (let i = 0; i < 6 && !(await page.locator('#wKg').count()); i++) await page.click('#wizNext');
  await page.fill('#wKg', '13');
  await page.click('#wizNext');
  await page.locator('[data-pickfood]', { hasText: 'Testi Nappula' }).click();
  await expect(page.locator('.rec')).toContainText('180–216 g');
  await page.click('#wUseRec');
  await expect(page.locator('#wDaily')).toHaveValue(/^(198|5)$/); // g tai dl-tilassa 198/40 ≈ 5 dl
  await page.click('#wizNext');
  await expect(page.locator('#wizBody h2')).toContainText('198 g');
  await page.locator('[data-pickfood]', { hasText: 'SMAAK' }).click();
  await expect(page.locator('#wPullaG')).toHaveValue('15');
  await expect(page.locator('#wKcalRaw')).toHaveValue('188');
  await expect(page.locator('#wKcalKib')).toHaveValue('345');
});
