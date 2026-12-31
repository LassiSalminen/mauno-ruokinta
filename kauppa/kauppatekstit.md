# Nomps: kauppatekstit

Nimi ja tunnus `com.maunoapp.koira` voi vaihtaa vapaasti ensimmäiseen kauppaan lataukseen asti. Sen jälkeen tunnus on pysyvä.

## Google Play ja App Store
- **Nimi (enintään 30 merkkiä):** Nomps: lemmikin ruokinta
- **Lyhyt kuvaus (Play, enintään 80):** Onko koira tai kissa jo syönyt? Koko perhe näkee, kuka antoi ruoan.
- **Alaotsikko (App Store, enintään 30):** Onko koira tai kissa syönyt?
- **Avainsanat (App Store, enintään 100):** koira,kissa,ruokinta,koiranruoka,kissanruoka,pentu,raakaruoka,annostelu,muistutus,ruokamäärä
- **Luokka:** Play: Elämäntapa. App Store: Lifestyle.

### Kuvaus
Nomps kertoo yhdellä silmäyksellä, onko koirasi tai kissasi jo syönyt tänään.

Paina ateriaa, kun olet antanut ruoan. Siinä kaikki.

• Niin monta koiraa ja kissaa kuin haluat. Kaikkien ateriat kirjataan samalta etusivulta.
• Yhteinen ruokapakkaus: usean lemmikin syömä ruoka vähenee samasta pussista.
• Perhe mukaan linkillä: kaikki näkevät, onko ruoka annettu ja kuka sen antoi. Ei tilejä.
• Kaksi ei voi kirjata samaa ateriaa kahdesti.
• Lapsen puhelimeen oma näkymä: isot napit, ei asetuksia eikä kirjoittamista.
• Muistutukset lääkkeistä, madotuksesta, rokotuksista ja kynsistä.
• Muistutus ruoka-aikoina. Kirjaa ateria suoraan muistutuksen Annettu-napista. Jo annetusta ateriasta ei muistuteta.
• Valitse ruoka listalta tai skannaa pussin viivakoodi. Ravintoarvoja ei tarvitse tietää.
• Mittakupilla tai grammoina: esimerkiksi kuppi aamulla ja kuppi illalla. Mitään ei tarvitse punnita.
• Arvio sopivasta ruokamäärästä lajin, painon ja ruoan energian mukaan.
• Halutessasi näet, montako päivää ruoka vielä riittää, ja saat varoituksen ennen kuin se loppuu.
• Raakaruokkijalle illan muistutus ottaa huomisen ruoka sulamaan.
• Kuiva-, märkä- ja raakaruoalle, 1–4 ateriaa päivässä.
• Ei muiden mainoksia. Yksin käytettynä tiedot pysyvät puhelimessasi.

Nomps on Concentricin sovellus.

Ruokamäärä on laskennallinen arvio terveelle aikuiselle koiralle tai kissalle. Pennulle, tiineelle tai sairaalle eläimelle määrä katsotaan ruokapakkauksesta tai kysytään eläinlääkäriltä.

## Kuvat (kansio `kauppakuvat/`, tehdään komennolla `node scripts/kauppakuvat.mjs`)
- **Play:** `ikoni-512.png`, `esittelykuva-1024x500.png` ja `puhelin-1…4.png` (1080 × 1920).
- **App Store** vaatii omat koot, tehdään kun Applen tili on olemassa.

## Lomakkeiden vastaukset, Google Play
Vastaukset kuvaavat versiota 0.22.0, jossa ostaminen ei ole käytössä. Tarkista ne uudelleen, kun Premium avataan.

- **Sovelluksen käyttöoikeus:** kaikki toiminnot ovat käytettävissä ilman kirjautumista.
- **Mainokset:** ei.
- **Mainostunnus (AD_ID):** ei käytetä. Paketin luvat tarkistetaan joka rakennuksessa (`scripts/pakettitesti.mjs`).
- **Ikäraja (IARC):** apuohjelma. Ei väkivaltaa, seksiä, päihteitä, uhkapeliä eikä ostoja. "Voivatko käyttäjät olla yhteydessä tai jakaa sisältöä": kyllä, vain oman perheen kesken kutsulinkillä.
- **Kohdeyleisö:** kaikki ikäryhmät, myös alle 13. Families-säännöt koskevat silloin sovellusta.
- **Terveys, uutiset, talous, viranomainen:** ei.

**Tietoturvalomake.** Kerää tietoja: kyllä, vain kun perhejako otetaan käyttöön. Jaetaan muille: ei (Cloudflare ja Google Firebase käsittelevät tietoja kehittäjän puolesta). Salattu siirrossa: kyllä. Poiston voi pyytää: kyllä, myös suoraan sovelluksesta.

| Tieto | Pakollinen | Tarkoitus |
|---|---|---|
| Nimi (nimi tai lempinimi) | valinnainen | sovelluksen toiminnot |
| Muu käyttäjän sisältö (lemmikit, ruokinnat, hoidot, puuttuvaksi ilmoitetut ruoat) | valinnainen | sovelluksen toiminnot |
| Laitteen tai muu tunnus (Firebasen ilmoitustunnus) | valinnainen | sovelluksen toiminnot |

## Lapsisäännöt (Families), tarkistettu 30.12.2026
| Vaatimus | Nomps |
|---|---|
| Ei mainostunnusta, IMEI- tai SIM-tietoja, sijaintia | Ei pyydetä, tarkistetaan joka rakennuksessa |
| Vain kirjastoja, joiden ehdot sallivat lapsille suunnatun palvelun | Ainoa Googlen palvelu on Firebase Cloud Messaging. Sen ehdoissa ei ole kieltoa lapsille suunnatusta käytöstä. Google ei myöskään erikseen vahvista, että se on hyväksytty. |
| Aikuinen päättää, ennen kuin lapsi jakaa henkilötietoja | Huoltaja tekee lapsen kutsun, antaa luvan ja kirjoittaa nimen |
| Muistutus verkkoturvallisuudesta, jos lapsi voi lähettää vapaata sisältöä | Lapsen näkymässä ei voi kirjoittaa eikä lähettää kuvia |
| Ei harhaanjohtavia ostoja | Lapsen näkymässä ei ole Premiumia, bannereita eikä ostoja |
| Tietosuojaseloste kertoo lasten tiedoista | Oma kohta "Lapset" |

## Lomakkeiden vastaukset, App Store
- **Tietosuoja:** Data Linked to You: Name, Other User Content, tarkoitus App Functionality. Device ID lisätään, kun iPhonen push tehdään. Ei seurantaa.
- Ei Kids-luokkaan, ikäraja 4+.

## Osoitteet
- **Tietosuojaseloste:** https://mauno.tahto.supply/tietosuoja

## Ennen lähettämistä
1. Toiminimi, Y-tunnus ja Google Playn yritystili.
2. Myyjän tiedot käyttö- ja tilausehtoihin (kohdat TÄYDENNÄ).
3. Latausavain omalla koneella: `node scripts/avain.mjs --github`. Kansio `Nomps-avain` varmuuskopioidaan. Sen jälkeen GitHub allekirjoittaa paketin itse.
4. Paketti: GitHub → Actions → Kauppaversio → `mauno-android` → `app-release.aab`.
5. Ensin sisäinen testaus, ei suoraan julki.
