# Maunon ruokinta 🐾

Mauno-cockerspanielin ruokinnan seurantasovellus. Toimii puhelimessa asennettavana sovelluksena (PWA), myös ilman verkkoa, ja jakaa tiedot Lassin ja Annikan kesken.

**👉 https://lassisalminen.github.io/mauno-ruokinta/**

| Puhelin | Tietokone |
|---|---|
| <img src="docs/mobiili.png" width="260" alt="Sovellus puhelimessa"> | <img src="docs/tyopoyta.png" width="520" alt="Sovellus tietokoneella"> |

## Ominaisuudet

- **Asetukset (⚙️) vain perusasioille:** nimi, kuva (sivun värit poimitaan kuvasta), ikä ja paino sekä ateriat (kuiva g/dl, märkä g/prk, raaka lihapullat kpl, seka) ja nappula. Tekniset asiat (energiakerroin, sulamisaika, ulkoilutavoite, varoitusraja) ovat taitetussa *Lisäasetukset*-kohdassa. Varastot hoidetaan etusivulta.
- **Kalorit:** päivän tavoite on kerroin × paino<sup>0,75</sup> (oletuskerroin 95, muutettavissa asetuksissa; 110 aktiiviselle). Etusivulla näkyy päivän kcal / tavoite. Jokaisen aterian energia lasketaan ruoan tiedoista: kuivaruoka grammoista, raakaruoka kappaleet × pullan paino.
- **Nappulapäivä:** jokaiselle päivälle voi valita *Lihapullat* tai *Nappulat* (tänään ja huomenna). Nappulapäivänä lihapulla-ateriat vaihtuvat energialtaan vastaavaan määrään kuivaruokaa, eikä sille päivälle lasketa sulatettavaa. Jos lihapullat eivät ole sulaneet, sovellus tarjoaa nappulapäivää.
- **Seka-ateria:** samalla aterialla lihapullia ja nappulaa. Raakaosuus vähenee jääkaapista ja nappulaosuus säkistä.
- **Ruoat (📦 Varasto → 📚 Ruoat ja ravintotiedot):** ruokien tiedot tulevat tiedostosta [`data/ruoat.json`](data/ruoat.json): energia, pullan paino, proteiini, rasva, Ca, P ja vertailu FEDIAF-minimeihin per 1000 kcal. Arvioidut arvot on merkitty *arvio*-merkillä. Jos pullan paino puuttuu (MUSH), sovellus kysyy sen kerran ja tallentaa vastauksen.
- **Ruokatietokannan muokkaus:** Ruoat-näkymässä jokaista ruokaa voi muokata (✏️) ja lisätä uusia ruokia: energia, pullan paino, makrot (proteiini, rasva, hiilihydraatit, kuitu, tuhka, kosteus), kalsium, fosfori, enimmäisosuus ja huomiot. Muutokset tallennetaan jaettuun tietoon (`foods/{id}`), ja `data/ruoat.json` pysyy pohjana sellaisenaan. Muokattu arvo ei ole enää *arvio*. Alkuperäiset tiedot saa palautettua, ja ruoan voi piilottaa.
- **Enimmäisosuus:** jos ruoalla on `max_osuus_energiasta` (kalkkunan jauheliha 15 %), etusivulla näkyy varoitus, kun päivän osuus ylittyy.
- **Ohjattu kierros (❓):** sovellus käydään läpi vaihe vaiheelta korostamalla kukin osa. Kierros alkaa itsestään kerran jokaisella laitteella (esim. kun Annika avaa sovelluksen ensimmäistä kertaa), ja sen saa uudelleen ❓-napista.
- **Ateriakirjaus yhdellä napautuksella**, tuplaruokinnan esto ja kumoa-toiminto. Aterian ✏️-napista voi kirjata, mitä oikeasti annettiin (pullalaji, kpl, nappulaa g/dl, kellonaika).
- **Kuivaruoka:** säkin ennuste kulutuksen perusteella ja varoitus ennen loppumista.
- **Lihapullat ruoittain:** jokaiselle pullalajille omat pakastin- ja jääkaappimäärät. Sulamaan ottaminen, pakastimeen lisääminen ja korjaus valitsevat pullalajin, ja määrät voi syöttää kiloina tai kappaleina. Muistutus ottaa huomisen pullat sulamaan.
- **Ulkoilu ja kakat:** 💩 yhdellä napautuksella, 🚶 lenkki (kesto, matka, kakkasiko). Kortti näyttää, milloin Mauno viimeksi kakkasi ja oli ulkona, sekä tämän päivän ulkoilun tavoitteeseen verrattuna (oletus 90 min) ja arvion loppupäivän lenkeistä. Jos Mauno ei ole ollut ulkona yli 6 tuntiin, sovellus näyttää varoituksen.
- **Varasto:** tuotteet ryhmittäin (herkut, luut, terveys, tarvikkeet, lelut), pikavalinnat, muokkaus (nimi, yksikkö, ryhmä, hälytysraja) ja +/−. Märkäruokapurkit vähenevät automaattisesti.
- **🛒 Ostoskäynti:** kaupasta tuodut kerralla – nappula (kg), lihapullat (kg/kpl, pullalaji), varaston tuotteet ja uudet tuotteet, ostopaikka ja hinta. **Ostoslista** näyttää vähissä olevat (myös nappulan ja pullat) ja sen voi jakaa.
- **Muistiinpanot** ja "viimeksi"-rivi (maitohappobakteeri, matolääke, kynnet…).
- **Jaettu data** Firebasen kautta, kirjautuminen Google-tilillä.
- **Push-muistutukset:** sulatus, kirjaamaton ateria ja vähissä olevat varastot.

## Käyttöönotto puhelimessa

1. Avaa linkki puhelimen selaimessa (Android: Chrome, iPhone: Safari).
2. **Kirjaudu Googlella.** Tilisi pitää olla lisätty jäseneksi; omistaja lisää jäsenet sivun alalaidan *👥 Lisää jäsen* -napista.
3. **Lisää kotinäytölle:** Android: ⋮ → *Asenna sovellus*. iPhone: Jaa → *Lisää Koti-valikkoon*.
4. Avaa sovellus kotinäytöltä ja paina **🔔 Ota muistutukset käyttöön** → Salli.
   iPhonessa ilmoitukset toimivat vain kotinäytölle lisätyssä sovelluksessa (iOS 16.4+).

Jos Firebasea ei ole määritetty tai valitset *Jatka ilman kirjautumista*, tiedot tallentuvat vain kyseiseen selaimeen (localStorage).

## Miten tämä toimii

```
index.html            käyttöliittymä ja sovelluslogiikka
src/logic.js          jaettu laskenta (rawNeed, kuivaruokaennuste, muistutukset) – selain + Node
src/firebase-adapter.js  window.claude.use('db'|'user') Firestoren ja Firebase Authin päälle
src/firebase-config.js   Firebasen web-config (ei salainen)
sw.js                 service worker: offline-välimuisti ja push-ilmoitukset
manifest.webmanifest  PWA-manifest, ikonit kansiossa icons/
firestore.rules       pääsy vain households/mauno.members-listan sähköposteille
scripts/send-reminders.mjs  muistutusten lähettäjä (GitHub Actions, 30 min välein)
```

Kaikki data on Firestoressa polun `households/mauno/…` alla: `config/settings`, `stock/base`, `raw/base`, `feeds`, `rawlog`, `purchases`, `notes`, `items`, `profiles`, `pushTokens`, `sentReminders`.

## Kehitys

Tarvitaan Node.js 22+.

```bash
npm install
```
```bash
npm start
```
Sovellus aukeaa osoitteessa http://localhost:4173/.

Muut komennot:

| Komento | Mitä tekee |
|---|---|
| `npm test` | Yksikkötestit + Playwright-e2e-testit |
| `npm run test:unit` | Logiikan ja Firebase-adapterin yksikkötestit (`node --test`) |
| `npm run test:e2e` | Playwright, headless Chromium |
| `npm run icons` | Generoi PWA-ikonit uudelleen |
| `npm run screenshots` | Päivittää README:n kuvakaappaukset |
| `npm run reminders -- --dry-run` | Muistutusten kuivaharjoitus (vaatii `FIREBASE_SERVICE_ACCOUNT`-ympäristömuuttujan) |

Ennen ensimmäistä e2e-ajoa:
```bash
npx playwright install chromium
```

### Testit

- **E2E (Playwright):** käyttöönottokysely, aterian kirjaus ja tuplaruokinnan varoitus, kumoa, sulatus ja `rawNeed()`, varaston +/− ja märkäruoan automaattinen vähennys, muistiinpanot ja "viimeksi"-rivi, 390 px mobiilinäkymä, PWA-asennettavuus ja offline-käyttö sekä Firebase-kirjautuminen feikattuja Firebase-moduuleja vasten.
- **Yksikkötestit:** jaettu laskenta ja muistutusehdot sekä Firebase-adapteri in-memory-Firestorea vasten.
- **CI:** [`.github/workflows/ci.yml`](.github/workflows/ci.yml) ajaa kaikki testit jokaisesta pushista.

### Julkaisu

GitHub Pages julkaisee `main`-haaran juuren automaattisesti jokaisen pushin jälkeen. Kun muutat service workerin välimuistissa olevia tiedostoja merkittävästi, nosta `VERSION`-arvoa tiedostossa `sw.js`.

### Muistutukset

[`.github/workflows/reminders.yml`](.github/workflows/reminders.yml) ajaa skriptin `scripts/send-reminders.mjs` 30 minuutin välein Helsingin ajassa:

- **klo 17–21:** "🧊 Ota N lihapullaa sulamaan huomiseksi" (sama laskenta kuin sovelluksen `rawNeed()`)
- **ateria yli 60 min myöhässä:** "🍽️ Iltaruoka on kirjaamatta"
- **kerran päivässä klo 10 jälkeen:** kuivaruoka, pakastin tai varastotuote alle varoitusrajan

Lähetetyt muistutukset kirjataan `sentReminders`-kokoelmaan, joten samaa viestiä ei lähetetä kahdesti. Jos `FIREBASE_SERVICE_ACCOUNT`-salaisuus puuttuu, ajo ohitetaan siististi.

Käyttöönoton puuttuvat askeleet ovat tiedostossa [BLOCKERS.md](BLOCKERS.md), tehdyt ratkaisut tiedostossa [DECISIONS.md](DECISIONS.md).
