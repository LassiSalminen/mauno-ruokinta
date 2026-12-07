const { test, expect } = require('@playwright/test');
const { prepare, onboard, SMAAK } = require('./helpers');

test.beforeEach(async ({ page }) => { await prepare(page); });

const meal = (page, i) => page.locator(`#meals [data-slot="${i}"]`);
const toast = page => page.locator('#toastTxt');

test('1. käyttöönottokysely tallentaa asetukset ja varastot', async ({ page }) => {
  await onboard(page);
  await expect(page.locator('#dogName .breed')).toHaveText('cockerspanieli');
  await expect(meal(page, 0)).toContainText('Aamuruoka');
  await expect(meal(page, 0)).toContainText('2 dl');
  await expect(meal(page, 1)).toContainText('12 kpl');
  await expect(meal(page, 1)).toContainText('SMAAK kana & kalkkuna');
  await expect(page.locator('#todayTxt')).toContainText('tavoite 632 kcal');
  await expect(page.locator('#stock')).toContainText('5 kg');
  await expect(page.locator('#raw')).toContainText('60');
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
  await expect(page.locator('#todayTxt')).toContainText('Syönyt 291 kcal');
  await expect(page.locator('#stock')).toContainText('4,9 kg');
  await expect(page.locator('#list')).toContainText('Aamuruoka');

  await meal(page, 0).click();
  await expect(page.locator('#modal')).toBeVisible();
  await expect(page.locator('#modalTitle')).toHaveText('Aamuruoka on jo annettu');
  await page.click('#mCancel');
  await expect(page.locator('#todayTxt')).toContainText('Syönyt 291 kcal');

  // "Kirjaa silti" kirjaa toisen kerran
  await meal(page, 0).click();
  await page.click('#modalForm button.primary');
  await expect(page.locator('#todayTxt')).toContainText('Syönyt 582 kcal');
});

test('3. kumoa-toiminto peruu kirjauksen', async ({ page }) => {
  await onboard(page);
  await meal(page, 0).click();
  await expect(meal(page, 0)).toHaveClass(/done/);
  await page.click('#toastUndo');
  await expect(toast(page)).toHaveText('Peruttu.');
  await expect(meal(page, 0)).not.toHaveClass(/done/);
  await expect(page.locator('#todayTxt')).toContainText('Syönyt 0 kcal');
  await expect(page.locator('#stock')).toContainText('5 kg');
});

test('4. sulatus ja rawNeed()', async ({ page }) => {
  await onboard(page);
  // illan 12 + huomisen 12 − jääkaapin 12 = 12
  await expect(page.locator('.thawcall')).toContainText('pitää ottaa sulamaan 12 kpl');
  expect(await page.evaluate(() => rawNeed())).toBe(12);

  await page.click('.thawcall [data-act="thawNeed"]');
  await expect(toast(page)).toContainText('12 lihapullaa sulamaan');
  await expect(page.locator('.thawcall')).toContainText('Huomisen lihapullat ovat jo jääkaapissa');
  await expect(page.locator('.rawbox').first()).toContainText('48');
  await expect(page.locator('.rawbox').nth(1)).toContainText('12 sulaa');
  expect(await page.evaluate(() => rawNeed())).toBe(0);

  // Illan raaka-ateria vähentää jääkaapista
  await meal(page, 1).click();
  await expect(toast(page)).toContainText('Iltaruoka kirjattu');
  expect(await page.evaluate(() => rawState().fr)).toBe(12);

  // Sulatuksen voi kumota
  await page.locator('#list li', { hasText: 'Sulamaan' }).locator('[data-del]').click();
  await expect(toast(page)).toContainText('Merkintä poistettu');
  expect(await page.evaluate(() => rawState().fz)).toBe(60);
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
  await expect(page.locator('#invSum')).toContainText('1 vähissä: Märkäruoka');
  await expect(page.locator('#btnInv')).toHaveText('📦 Varasto · 1 vähissä');

  // Tuotteen poisto (vahvistuksella)
  await page.click('#btnInv');
  await namit.locator('.nm').click();
  await page.click('[data-itemdel]');
  await page.click('#modalForm button.primary');
  await expect(namit).toHaveCount(0);
  await page.click('#invClose');

  // Uusi tuote lomakkeella (lomake on taitettuna)
  await page.click('#btnInv');
  await expect(page.locator('#invForm')).toBeVisible();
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
  for (let i = 0; i < 3; i++) await page.click('#wizNext'); // aterianjako-vaihe, leveimpiä
  await page.click('details.adv summary');
  await expect(page.locator('#wizBody h2')).toContainText('jaetaan');
  await noHScroll();
});

test('Firebasea ei ole konfiguroitu → localStorage-tila, ei kirjautumisnäkymää', async ({ page }) => {
  await page.goto('./');
  expect(await page.evaluate(() => typeof window.claude)).toBe('undefined');
  await expect(page.locator('#fbGate')).toHaveCount(0);
  await expect(page.locator('#acct')).toBeHidden();
});

test('8. kalorit: ateria lasketaan ruoan energiasta ja pullan painosta', async ({ page }) => {
  await onboard(page);
  await meal(page, 1).click();
  // 12 × 15 g × 188 kcal / 100 g = 338 kcal
  await expect(toast(page)).toContainText('338 kcal');
  await expect(page.locator('#todayTxt')).toContainText('Syönyt 338 kcal');
  await expect(page.locator('#list')).toContainText('338 kcal');
  await expect(page.locator('#ring')).toContainText('294');
});

test('9. nappulapäivä: unohtunut sulatus → pullat vaihtuvat nappulaan', async ({ page }) => {
  await onboard(page);
  await expect(page.locator('.thawcall')).toContainText('pitää ottaa sulamaan 12 kpl');
  await page.click('[data-day="tomorrow"][data-v="kuiva"]');
  await expect(toast(page)).toContainText('Huomenna nappulapäivä');
  await expect(page.locator('.thawcall')).toContainText('Huomenna nappulapäivä');
  await page.click('[data-day="tomorrow"][data-v="raaka"]');
  await page.evaluate(() => { const d = JSON.parse(localStorage.getItem('koira-ruokinta-v1')); d.rawBase.byFood['smaak-kana-kalkkuna'].fr = 0; localStorage.setItem('koira-ruokinta-v1', JSON.stringify(d)); });
  await page.reload();
  await meal(page, 1).click();
  await expect(page.locator('#modalTitle')).toHaveText('Lihapullat eivät ole sulaneet');
  await page.click('[data-act="kibToday"]');
  await expect(page.locator('#modal')).toBeHidden();
  await expect(meal(page, 1)).toContainText('nappulapäivä');
  await expect(meal(page, 1)).toContainText('2,3 dl'); // 338 kcal ≈ 93 g Brit Carea
  await meal(page, 1).click();
  await expect(toast(page)).toContainText('Iltaruoka kirjattu');
  await expect(page.locator('#stock')).toContainText('4,9 kg');
  await page.reload();
  await expect(page.locator('[data-day="today"][data-v="kuiva"]')).toHaveClass(/on/);
});

test('10. seka-ateria: pullat ja nappula samalla aterialla', async ({ page }) => {
  await onboard(page);
  await page.click('#btnSettings');
  for (let i = 0; i < 6 && !(await page.locator('#wizBody h2', { hasText: 'jaetaan' }).count()); i++) await page.click('#wizNext');
  await page.click('[data-type="seka"][data-i="1"]');
  await page.click('[data-unit="g"][data-i="1"]'); // yksikön vaihto jakaa määrät uudelleen, joten täytetään vasta sen jälkeen
  await page.fill('[data-amt="1"]', '2');
  await page.fill('[data-kib="1"]', '40');
  while (await page.locator('#wizNext').textContent() !== 'Tallenna') await page.click('#wizNext');
  await page.click('#wizNext');
  await expect(page.locator('#wiz')).toBeHidden();
  await expect(meal(page, 1)).toContainText('2 kpl + 40 g');
  await meal(page, 1).click();
  await expect(toast(page)).toContainText('Iltaruoka kirjattu');
  await expect(page.locator('#list')).toContainText('2 kpl + 40 g');
  expect(await page.evaluate(() => stockG())).toBe(4960);
  expect(await page.evaluate(() => rawState().fr)).toBe(10);
  await expect(page.locator('#todayTxt')).toContainText(`Syönyt ${Math.round(30 * 1.88 + 40 * 3.64)} kcal`);
});

test('11. Ruoat-näkymä: tiedot, arvio-merkit ja pullan punnitus', async ({ page }) => {
  await onboard(page);
  await page.click('#btnInv');
  await page.click('#invFoods');
  await expect(page.locator('#foods')).toBeVisible();
  await expect(page.locator('.food-card')).toHaveCount(5);
  const mush = page.locator('.food-card', { hasText: 'MUSH Sensitive nauta' });
  await expect(mush.locator('.est')).toHaveCount(3); // proteiini, rasva, pullan paino
  await expect(mush).toContainText('Pullan paino ei ilmoitettu');
  const jauhe = page.locator('.food-card', { hasText: 'kalkkunan jauheliha' });
  await expect(jauhe).toContainText('Täydennysrehu');
  await expect(jauhe).toContainText('15 % energiasta');
  await expect(jauhe).toContainText('⚠️');
  // Pullan paino puuttuu → kysytään ja tallennetaan
  await mush.locator('[data-setkpl]').click();
  await page.fill('#modalForm input[name="g"]', '25');
  await page.click('#modalForm button.primary');
  await expect(mush).toContainText('25 g');
  await expect(mush).toContainText('oma punnitus');
});

test('12. MUSH: pullan paino kysytään kirjattaessa kerran', async ({ page }) => {
  await onboard(page);
  const other = async () => {
    await page.click('#btnOther');
    await page.fill('#modalForm input[name="amt"]', '2');
    await page.selectOption('#modalForm select[name="type"]', 'raaka:mush-sensitive-nauta');
    await page.click('#modalForm button.primary');
  };
  await other();
  await expect(page.locator('#modalTitle')).toContainText('pullan paino');
  await page.fill('#modalForm input[name="g"]', '30');
  await page.click('#modalForm button.primary');
  await expect(toast(page)).toContainText('105 kcal'); // 2 × 30 g × 175 kcal/100 g
  await other();
  await expect(page.locator('#modal')).toBeHidden();
  await expect(toast(page)).toContainText('105 kcal');
  expect(await page.evaluate(() => cfg().kplG['mush-sensitive-nauta'])).toBe(30);
});

test('13. kalkkunan jauheliha yli 15 % päivän energiasta → varoitus', async ({ page }) => {
  await onboard(page);
  await page.click('#btnOther');
  await page.fill('#modalForm input[name="amt"]', '50');
  await page.selectOption('#modalForm select[name="type"]', 'rawg:smaak-kalkkunan-jauheliha');
  await page.click('#modalForm button.primary');
  await expect(toast(page)).toContainText('75 kcal');
  await expect(page.locator('#alerts')).not.toContainText('jauheliha');
  await page.click('#btnOther');
  await page.fill('#modalForm input[name="amt"]', '50');
  await page.selectOption('#modalForm select[name="type"]', 'rawg:smaak-kalkkunan-jauheliha');
  await page.click('#modalForm button.primary');
  await expect(page.locator('#alerts')).toContainText('kalkkunan jauheliha: 24 % päivän energiasta');
  await expect(page.locator('#alerts')).toContainText('n. 63 g');
});

test('14. lihapullavarasto kiloina: lisäys ja korjaus', async ({ page }) => {
  await onboard(page);
  await expect(page.locator('.rawbox').first()).toContainText('≈ 0,9 kg'); // 60 × 15 g
  await page.click('#btnFreezer');
  await expect(page.locator('#modalForm select[name="nU"]')).toHaveValue('kg');
  await page.fill('#modalForm input[name="n"]', '1');
  await page.click('#modalForm button.primary');
  await expect(toast(page)).toContainText('67 kpl pakastimeen'); // 1000 g / 15 g
  await expect(page.locator('.rawbox').first()).toContainText('127');
  await page.click('#btnRawFix');
  await page.selectOption(`#modalForm select[name="fr:${SMAAK}U"]`, 'kg');
  await page.fill(`#modalForm input[name="fz:${SMAAK}"]`, '1.5');
  await page.fill(`#modalForm input[name="fr:${SMAAK}"]`, '0.3');
  await page.click('#modalForm button.primary');
  expect(await page.evaluate(() => [rawState().fz, rawState().fr])).toEqual([100, 20]);
  await expect(page.locator('.rawbox').nth(1)).toContainText('≈ 0,3 kg');
});

test('15. lihapullat ruoittain: toinen pullalaji pakastimeen ja sulamaan', async ({ page }) => {
  await onboard(page);
  await page.click('#btnFreezer');
  await page.selectOption('#modalForm select[name="food"]', 'smaak-kana-urheilu');
  await page.fill('#modalForm input[name="n"]', '2'); // 2 kg / 200 g = 10 kpl
  await page.click('#modalForm button.primary');
  await expect(toast(page)).toContainText('10 kpl pakastimeen (SMAAK kana (urheilu))');
  await expect(page.locator('.rawfood')).toHaveCount(2);
  await expect(page.locator('#raw')).toContainText('ei ateriasuunnitelmassa');
  await page.click('#btnThaw');
  await page.selectOption('#modalForm select[name="food"]', 'smaak-kana-urheilu');
  await page.selectOption('#modalForm select[name="nU"]', 'kpl');
  await page.fill('#modalForm input[name="n"]', '1');
  await page.click('#modalForm button.primary');
  await expect(toast(page)).toContainText('1 lihapulla sulamaan');
  const st = await page.evaluate(() => rawState().foods['smaak-kana-urheilu']);
  expect([st.fz, st.fr, st.thawing]).toEqual([9, 1, 1]);
  // Oletuspullat ennallaan → sulatustarve yhä 12
  expect(await page.evaluate(() => rawNeed())).toBe(12);
});

test('16. aterian ✏️: annoin jotain muuta kuin suunnitelmassa', async ({ page }) => {
  await onboard(page);
  await page.click('[data-medit="1"]');
  await expect(page.locator('#modalTitle')).toHaveText('Iltaruoka: mitä annoit?');
  await expect(page.locator('#modalForm input[name="n"]')).toHaveValue('12');
  await page.fill('#modalForm input[name="n"]', '6');
  await page.fill('#modalForm input[name="kib"]', '40');
  await page.click('#modalForm button.primary');
  await expect(toast(page)).toContainText('Iltaruoka kirjattu');
  await expect(meal(page, 1)).toHaveClass(/done/);
  await expect(page.locator('#list')).toContainText('6 kpl + 40 g');
  expect(await page.evaluate(() => rawState().fr)).toBe(6);
});

test('17. ulkoilu ja kakat: viimeksi, tänään ja loppupäivän arvio', async ({ page }) => {
  await onboard(page);
  await expect(page.locator('#walkLeft')).toContainText('Loppupäivälle vielä n. 90 min – esim. 2 × 45 min');
  await page.click('#btnPoop');
  await expect(toast(page)).toContainText('Kakka kirjattu');
  await expect(page.locator('#act')).toContainText('tänään 1 krt');
  await page.click('#btnWalk');
  await page.fill('#modalForm input[name="min"]', '40');
  await page.fill('#modalForm input[name="km"]', '2.5');
  await page.check('#modalForm input[name="poop"]');
  await page.click('#modalForm button.primary');
  await expect(toast(page)).toContainText('40 min kirjattu + 💩');
  await expect(page.locator('#act')).toContainText('Tänään ulkoiltu 40 min · 2,5 km / tavoite 90 min');
  await expect(page.locator('#act')).toContainText('tänään 2 krt');
  await expect(page.locator('#walkLeft')).toContainText('vielä n. 50 min');
  await expect(page.locator('#list li', { hasText: 'Ulkoilu' })).toContainText('40 min · 2,5 km');
  await expect(page.locator('#notes')).not.toContainText('Kakkasi'); // ei muistiinpanolistassa
  // 7 h myöhemmin muistutus ulkoilusta
  await page.clock.setFixedTime(new Date(await page.evaluate(() => Date.now()) + 7 * 36e5));
  await page.reload();
  await expect(page.locator('#alerts')).toContainText('ei ole ollut ulkona 7 tuntiin');
});

test('18. ohjattu kierros: näkyy kerran käyttöönoton jälkeen ja ❓-napista', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await onboard(page);
  // Laite, jolla kierrosta ei ole vielä nähty (esim. Annikan puhelin) → kierros alkaa itsestään
  await page.evaluate(() => localStorage.setItem('mauno-tour', 'new'));
  await page.reload();
  await expect(page.locator('#tour')).toBeVisible();
  await expect(page.locator('#tourTitle')).toHaveText('👋 Tervetuloa!');
  await expect(page.locator('#tourTxt')).toContainText('Mauno');
  const total = Number((await page.locator('#tourCnt').textContent()).split('/')[1]);
  expect(total).toBe(12);
  await page.click('#tourNext');
  await expect(page.locator('#tourTitle')).toHaveText('🍽️ Ateria annettu?');
  await page.click('#tourBack');
  await expect(page.locator('#tourTitle')).toHaveText('👋 Tervetuloa!');
  for (let i = 1; i < total; i++) {
    await page.click('#tourNext');
    const w = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(w).toBeLessThanOrEqual(390);
  }
  await expect(page.locator('#tourTitle')).toHaveText('⚙️ Asetukset');
  await expect(page.locator('#tourNext')).toHaveText('Valmis 🐾');
  await page.click('#tourNext');
  await expect(page.locator('#tour')).toBeHidden();
  // Ei näy uudelleen latauksen jälkeen
  await page.reload();
  await page.waitForTimeout(900);
  await expect(page.locator('#tour')).toBeHidden();
  // ❓ avaa uudelleen, Ohita sulkee
  await page.click('#btnHelp');
  await expect(page.locator('#tour')).toBeVisible();
  await page.click('#tourSkip');
  await expect(page.locator('#tour')).toBeHidden();
});

test('19. ruokatietokanta: muokkaus, uusi ruoka, piilotus ja palautus', async ({ page }) => {
  await onboard(page);
  await page.click('#btnInv');
  await page.click('#invFoods');
  // Brit Caren energia muutetaan → aamuruoan kcal muuttuu
  const brit = page.locator('.food-card', { hasText: 'Brit Care' });
  await brit.locator('[data-editfood]').click();
  await expect(page.locator('#modalTitle')).toContainText('Muokkaa');
  await page.fill('#modalForm input[name="kcal_100g"]', '400');
  await page.click('#modalForm button.primary');
  await expect(toast(page)).toContainText('tallennettu');
  await expect(brit).toContainText('Muokattu');
  await expect(brit).toContainText('400 kcal');
  // MUSH: arvio-merkki poistuu muokatusta kentästä
  const mush = page.locator('.food-card', { hasText: 'MUSH' });
  await mush.locator('[data-editfood]').click();
  await page.fill('#modalForm input[name="rasva_pct"]', '12');
  await page.click('#modalForm button.primary');
  await expect(mush.locator('.est')).toHaveCount(2);
  // Uusi oma ruoka
  await page.click('#foodNew');
  await page.fill('#modalForm input[name="nimi"]', 'Testipulla nauta');
  await page.fill('#modalForm input[name="kcal_100g"]', '200');
  await page.fill('#modalForm input[name="kpl_paino_g"]', '20');
  await page.click('#modalForm button.primary');
  await expect(page.locator('.food-card', { hasText: 'Testipulla nauta' })).toContainText('Oma ruoka');
  // Jauheliha piiloon ja takaisin
  const jauhe = page.locator('.food-card', { hasText: 'kalkkunan jauheliha' });
  page.once('dialog', d => d.accept());
  await jauhe.locator('[data-editfood]').click();
  await page.click('[data-foodact="del"]');
  await expect(jauhe).toHaveCount(0);
  await page.click('#foodList details.adv summary');
  await page.click('[data-unhide]');
  await expect(jauhe).toHaveCount(1);
  await page.click('#foodsClose');
  await page.click('#invClose');
  // Uusi ruoka valittavissa pakastimeen, Brit 400 kcal → 2 dl = 80 g = 320 kcal
  await page.click('#btnFreezer');
  await expect(page.locator('#modalForm select[name="food"] option', { hasText: 'Testipulla nauta' })).toHaveCount(1);
  await page.click('#mCancel');
  await meal(page, 0).click();
  await expect(toast(page)).toContainText('320 kcal');
  // Säilyy uudelleenlatauksessa; Brit palautetaan alkuperäiseksi
  await page.reload();
  await page.click('#btnInv'); await page.click('#invFoods');
  await expect(brit).toContainText('400 kcal');
  await brit.locator('[data-editfood]').click();
  await page.click('[data-foodact="reset"]');
  await expect(brit).toContainText('364 kcal');
  await expect(brit).not.toContainText('Muokattu');
});

test('20. varasto: ryhmät, ostoslista, muokkaus ja ostoskäynti', async ({ page }) => {
  await onboard(page);
  await page.click('#btnInv');
  await expect(page.locator('.inv-cat').first()).toContainText('Herkut');
  // Pikavalinta täyttää lomakkeen
  await page.click('#invPresets [data-preset="Kakkapussit"]');
  await expect(page.locator('#invForm select[name="cat"]')).toHaveValue('tarvikkeet');
  await page.fill('#invForm input[name="qty"]', '1');
  await page.click('#invForm button.primary');
  await expect(page.locator('.inv-cat', { hasText: 'Tarvikkeet' })).toHaveCount(1);
  // Ostoslistalla vähissä olevat (kakkapussit 1 ≤ 1)
  await expect(page.locator('#shopList')).toContainText('Kakkapussit – jäljellä 1 rullaa');
  // Muokkaus: nimi ja hälytysraja
  await page.locator('.inv-row', { hasText: 'Namit' }).locator('.nm').click();
  await page.fill('#modalForm input[name="name"]', 'Namit kana');
  await page.fill('#modalForm input[name="low"]', '2');
  await page.click('#modalForm button.primary');
  await expect(page.locator('.inv-row', { hasText: 'Namit kana' }).locator('.q')).toHaveText('3');
  // Ostoskäynti: nappula 12 kg, 1 kg pullia, 2 rll kakkapusseja, uusi tuote
  await page.click('#btnTrip');
  await page.fill('#modalForm input[name="place"]', 'Peten koiratarvike');
  await page.fill('#modalForm input[name="price"]', '89.90');
  await page.fill('#modalForm input[name="kib"]', '12');
  await page.fill('#modalForm input[name="n"]', '1');
  const kp = await page.evaluate(() => S.items.find(i => i.name === 'Kakkapussit').id);
  await page.fill(`#modalForm input[name="it:${kp}"]`, '2');
  await page.fill('#modalForm input[name="newName"]', 'Hammasluut');
  await page.fill('#modalForm input[name="newQty"]', '10');
  await page.click('#modalForm button.primary');
  await expect(toast(page)).toContainText('4 ostosta kirjattu – Peten koiratarvike');
  await expect(page.locator('.inv-row', { hasText: 'Kakkapussit' }).locator('.q')).toHaveText('3');
  await expect(page.locator('.inv-row', { hasText: 'Kakkapussit' })).toContainText('Peten koiratarvike');
  await expect(page.locator('.inv-row', { hasText: 'Hammasluut' }).locator('.q')).toHaveText('10');
  await expect(page.locator('#shopList')).not.toContainText('Kakkapussit');
  expect(await page.evaluate(() => [Math.round(stockG()), rawState().fz])).toEqual([17000, 127]);
  const pur = await page.evaluate(() => S.purchases.find(p => p.items));
  expect([pur.place, pur.price, pur.items.length]).toEqual(['Peten koiratarvike', 89.9, 4]);
});
