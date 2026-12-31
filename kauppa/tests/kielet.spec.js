// Muut kielet: koko sovellus läpi kapealla näytöllä. Suomea, tyhjiä kohtia tai ylivuotoa ei saa näkyä.
const { test, expect } = require('@playwright/test');
const { rows, ORDER, NAMES } = require('../www/kielet.js');
for (const [l, locale] of [['en', 'en-GB'], ['sv', 'sv-SE'], ['nb', 'nb-NO'], ['da', 'da-DK']]) test.describe(l, () => {
  test.use({ locale, viewport: { width: 320, height: 640 } });
  test(`${l}: koko sovellus tällä kielellä`, async ({ page }) => {
    const errors = []; page.on('pageerror', e => errors.push(e.message)); await page.clock.install({ time: new Date('2026-11-16T12:00:00+02:00') });
    await page.route('https://nomps.concentricapp.com/**', r => r.fulfill({ json: r.request().url().endsWith('/ruoat') ? [] : { id: 'abcdefabcdefabcd' }, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' } }));
    const c = ORDER.indexOf(l) + 1, bad = new Set(rows.filter(r => r[0] !== r[c] && !rows.some(x => x[c] === r[0]) && !/^(ja|Medicin|Senior)$/.test(r[0])).map(r => r[0])), found = new Set();
    const T = k => rows.find(r => r[0] === k)[c];
    const look = async name => {
      const txt = await page.evaluate(() => [document.body.innerText, ...[...document.querySelectorAll('[placeholder],[aria-label]')].map(e => `${e.placeholder || ''}\n${e.getAttribute('aria-label') || ''}`)].join('\n'));
      for (const x of txt.split('\n').map(s => s.trim())) if (bad.has(x) || /\bNaN\b/.test(x) || /\{\d\}|undefined|ruoka|annettu|päiv|ruoan/i.test(x)) found.add(`${name}: ${x}`);
      expect(await page.evaluate(() => document.documentElement.scrollWidth), name).toBeLessThanOrEqual(320);
      await page.screenshot({ path: `kuvat/kieli-${l}-${name}.png`, fullPage: true });
    };
    await page.goto('./'); await expect(page.locator('html')).toHaveAttribute('lang', l); await look('01-alku');
    await page.click('#next'); await look('02-puuttuu'); await page.fill('[name=name]', 'Bella'); await page.fill('[name=kg]', '12.5'); await page.click('#next');
    await look('03-ruoka'); await page.click('summary'); await page.click('[data-v=kcalkg]'); await page.fill('[name=kcal]', '3640'); await look('04-tiedot'); await page.click('#next');
    await look('05-kupit'); await page.click('[data-chips=mode] [data-v=g]'); await look('06-grammat'); await page.click('#next');
    await expect(page.locator('h1')).toHaveText('Bella'); await look('07-koti'); await page.click('[data-meal="0"]'); await look('08-annettu'); await page.click('[data-meal="0"]'); await look('09-uudestaan'); await page.keyboard.press('Escape');
    for (const a of ['bag', 'extra', 'care', 'invite', 'inviteChild']) { if (/^inv/.test(a)) { await page.goto('./'); if (!await page.locator(`[data-act=${a}]`).count()) await page.click('[data-go=settings]'); } await page.locator(`[data-act=${a}]`).first().click(); await look(`10-${a}`); await page.keyboard.press('Escape'); }
    await page.goto('./'); await page.locator('[data-act=care]').first().click(); await page.click('#modalForm .pri'); await look('11-hoito'); await page.click('[data-care]'); await look('12-hoidettu');
    await page.click('[data-go=settings]'); await look('13-asetukset'); await page.click('[data-go=premium] >> nth=0'); await look('14-premium'); await page.click('[data-term=kk]'); await look('15-premium-kk');
    await page.goto('./'); await page.locator('[data-go=history]').first().click(); await look('16-historia');
    expect([...found]).toEqual([]); expect(errors).toEqual([]);
    // Kielen vaihto säilyy.
    await page.goto('./'); await page.click('[data-go=settings]'); await page.click('#kieli [data-v=fi]'); await expect(page.locator('html')).toHaveAttribute('lang', 'fi'); await page.click('[data-go=settings]'); await expect(page.locator('h1')).toHaveText('Asetukset'); await expect(page.locator('#kieli [aria-pressed=true]')).toHaveText(NAMES.fi);
    expect(T('Asetukset')).not.toBe('Asetukset');
  });
});

for (const [locale, own, other] of [['sv-SE', 'Bozita', 'Harringtons'], ['en-GB', 'Harringtons', 'Doggy'], ['fi-FI', 'Hau-Hau', 'Wagg']]) test(`oman maan ruoat ensin: ${locale}`, async ({ browser }) => {
  const c = await browser.newContext({ locale }), p = await c.newPage(); await p.route('https://nomps.concentricapp.com/**', r => r.abort());
  await p.goto('/'); await p.fill('[name=name]', 'Rex'); await p.fill('[name=kg]', '12'); await p.click('#next');
  await expect(p.locator('#hits')).toContainText(own); await expect(p.locator('#hits')).not.toContainText(other);
  // Toisen maan ruoka löytyy silti nimellä, ja arvio kerrotaan
  await p.fill('[name=q]', other); await p.locator('#hits [data-food]').first().click(); await expect(p.locator('.hit.on')).toContainText(other); await c.close();
});

test('vanhempi palvelinlista ei poista sovelluksen omia ruokia, ja ylläpidon lisäys näkyy', async ({ browser }) => {
  const c = await browser.newContext({ locale: 'sv-SE' }), p = await c.newPage();
  await p.route('https://nomps.concentricapp.com/**', r => r.fulfill({ json: [['', 'Hau-Hau', 'Vanha', 'k', 'kuiva', 380], ['', 'Lassin merkki', 'Uusi', 'k', 'kuiva', 350, 0, '']] }));
  await p.goto('/'); await p.fill('[name=name]', 'Rex'); await p.fill('[name=kg]', '12'); await p.click('#next');
  await expect(p.locator('#hits')).toContainText('Bozita'); await expect(p.locator('#hits')).toContainText('Lassin merkki'); await c.close();
});
