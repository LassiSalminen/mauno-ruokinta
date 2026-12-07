const { expect } = require('@playwright/test');

/** Kiinteä aika: maanantai 16.11.2026 klo 12.00 Helsingin aikaa. */
const NOON = new Date('2026-11-16T12:00:00+02:00');

/** Testit ajetaan paikallisessa tilassa: oikea Firebase-config korvataan tyhjällä. */
const LOCAL_CONFIG = "window.FIREBASE_CONFIG={apiKey:''};window.FIREBASE_VAPID_KEY='';window.MAUNO_HOUSEHOLD='mauno';window.MAUNO_OWNER='lassi.salminen3@gmail.com';";
async function localMode(target) {
  await target.route('**/src/firebase-config.js', r => r.fulfill({ contentType: 'text/javascript', body: LOCAL_CONFIG }));
}

async function prepare(page, time = NOON, opts = {}) {
  await localMode(page);
  await page.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort()); // ei ulkoisia fontteja testeissä
  await page.clock.setFixedTime(time);
  if (opts.tour !== true) await page.addInitScript(() => { if (!localStorage.getItem('mauno-tour')) localStorage.setItem('mauno-tour', 'done'); }); // ohjattu kierros ei peitä muita testejä
}

/**
 * Käyttöönotto: Mauno 12,5 kg → tavoite 632 kcal (95 × 12,5^0,75). Aamulla 2 dl Brit Carea (80 g = 291 kcal),
 * illalla 12 SMAAK kana & kalkkuna -pullaa (12 × 15 g = 180 g = 338 kcal). Asetuksissa vain perusasiat –
 * varastot syötetään etusivulta: kuivaruokaa 5 kg, pakastimessa 0,9 kg (60) ja jääkaapissa 12 pullaa,
 * varastossa namit 3 pss ja märkäruoka 2 prk.
 */
const SMAAK = 'smaak-kana-kalkkuna';
async function onboard(page) {
  await page.goto('./');
  const next = page.locator('#wizNext');
  await expect(page.locator('#wiz')).toBeVisible();

  await page.fill('#wName', 'Mauno');
  await next.click();
  await expect(page.locator('#wizBody h2')).toContainText('Lisää kuva');
  await next.click();
  await page.fill('#wBreed', 'cockerspanieli');
  await page.fill('#wKg', '12.5');
  await expect(page.locator('#wTarget')).toHaveText('≈ 632 kcal / päivä');
  await next.click();

  await expect(page.locator('#wizBody h2')).toHaveText('Miten päivän 632 kcal jaetaan?');
  await page.click('[data-unit="dl"][data-i="0"]');
  await page.click('[data-type="raaka"][data-i="1"]');
  await page.click(`[data-rawfood="1"][data-fid="${SMAAK}"]`);
  // Energian mukaan 316 kcal = 11 pullaa à 15 g (188 kcal/100 g)
  await expect(page.locator('[data-amt="1"]')).toHaveValue('11');
  await page.fill('[data-amt="0"]', '2');
  await page.fill('[data-amt="1"]', '12');
  await expect(page.locator('#wTot')).toContainText('✓ Jaettu 629 kcal / 632 kcal');
  await expect(page.locator('[data-kibfood="brit-care-gf-sensitive-peura"]')).toHaveClass(/on/);
  await expect(page.locator('details.adv')).not.toHaveAttribute('open', '');
  await next.click();

  await expect(next).toHaveText('Aloita 🐾');
  await next.click();
  await expect(page.locator('#wiz')).toBeHidden();
  await expect(page.locator('#dogName')).toContainText('Mauno');

  // Varastot etusivulta
  await page.click('#btnFix');
  await page.fill('#modalForm input[name="kg"]', '5');
  await page.click('#modalForm button.primary');
  await page.click('[data-act="rawFix"]');
  await expect(page.locator(`#modalForm select[name="fz:${SMAAK}U"]`)).toHaveValue('kg');
  await page.fill(`#modalForm input[name="fz:${SMAAK}"]`, '0.9');
  await page.selectOption(`#modalForm select[name="fr:${SMAAK}U"]`, 'kpl');
  await page.fill(`#modalForm input[name="fr:${SMAAK}"]`, '12');
  await page.click('#modalForm button.primary');
  await page.click('#btnInv');
  await page.click('#invAddBox summary');
  for (const [name, unit, qty] of [['Namit', 'pss', '3'], ['Märkäruoka', 'prk', '2']]) {
    await page.fill('#invForm input[name="name"]', name);
    await page.selectOption('#invForm select[name="unit"]', unit);
    await page.fill('#invForm input[name="qty"]', qty);
    await page.click('#invForm button.primary');
  }
  await page.click('#invClose');
  // Kirjaukset tapahtuvat oikeasti lähtötilan jälkeen (laskenta ohittaa tapahtumat, joiden t <= lähtötilan t)
  const now = await page.evaluate(() => Date.now());
  await page.clock.setFixedTime(new Date(now + 5 * 60e3));
}

module.exports = { NOON, SMAAK, prepare, onboard, localMode };
