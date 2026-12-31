/* Nomps – kielet. Suomenkielinen teksti on avain: suomi | englanti | ruotsi | norja | tanska. {0}, {1}… ovat muuttuvia kohtia.
 * Kieli tulee puhelimesta, ja asetuksissa sen voi vaihtaa. Sama tiedosto toimii selaimessa (window.Kielet) ja Node-testeissä. */
(function (root) {
  'use strict';
  const TXT = `
Ruoka|Food|Mat|Mat|Mad
Aamuruoka|Breakfast|Frukost|Frokost|Morgenmad
Päiväruoka|Lunch|Lunch|Lunsj|Middagsmad
Iltaruoka|Dinner|Kvällsmat|Kveldsmat|Aftensmad
Lounas|Lunch|Lunch|Lunsj|Middagsmad
Välipala|Snack|Mellanmål|Mellommåltid|Mellemmåltid
Kuivaruoka|Dry food|Torrfoder|Tørrfôr|Tørfoder
Märkäruoka|Wet food|Våtfoder|Våtfôr|Vådfoder
Raakaruoka|Raw food|Råfoder|Råfôr|Råfoder
{0} kuppi|{0} cup|{0} mått|{0} kopp|{0} mål
{0} kuppia|{0} cups|{0} mått|{0} kopper|{0} mål
Lääke|Medicine|Medicin|Medisin|Medicin
Madotus|Deworming|Avmaskning|Ormekur|Ormekur
Rokotus|Vaccination|Vaccination|Vaksine|Vaccination
Kynsien leikkuu|Nail trim|Kloklippning|Kloklipp|Kloklipning
Muu hoito|Other care|Annan vård|Annet stell|Anden pleje
Ei toistu|Does not repeat|Upprepas inte|Gjentas ikke|Gentages ikke
Joka päivä|Every day|Varje dag|Hver dag|Hver dag
Joka viikko|Every week|Varje vecka|Hver uke|Hver uge
Kahden viikon välein|Every two weeks|Varannan vecka|Annenhver uke|Hver anden uge
Kuukausittain|Every month|Varje månad|Hver måned|Hver måned
3 kuukauden välein|Every 3 months|Var tredje månad|Hver tredje måned|Hver tredje måned
Puolen vuoden välein|Every 6 months|Varje halvår|Hvert halvår|Hvert halve år
Vuosittain|Every year|Varje år|Hvert år|Hvert år
3 vuoden välein|Every 3 years|Vart tredje år|Hvert tredje år|Hvert tredje år
❓ Onko {0} annettu? Sitä ei ole vielä kirjattu.|❓ Has {0} been given? It hasn't been logged yet.|❓ Har {0} getts? Det är inte markerat än.|❓ Er {0} gitt? Det er ikke registrert ennå.|❓ Er {0} givet? Det er ikke registreret endnu.
🧊 Ota huomisen ruoka sulamaan: {0} g|🧊 Take out tomorrow's food to thaw: {0} g|🧊 Ta fram morgondagens mat för tining: {0} g|🧊 Ta ut morgendagens mat til tining: {0} g|🧊 Tag morgendagens mad ud til optøning: {0} g
{0}. Katso ensin, onko joku jo merkinnyt sen.|{0}. Check first if someone has already marked it.|{0}. Kolla först om någon redan har markerat det.|{0}. Sjekk først om noen allerede har markert det.|{0}. Tjek først, om nogen allerede har markeret det.
🛒 Ruoka loppuu pian. Jäljellä noin {0} päivää.|🛒 Food is running low. About {0} days left.|🛒 Maten tar snart slut. Ungefär {0} dagar kvar.|🛒 Maten tar snart slutt. Omtrent {0} dager igjen.|🛒 Maden slipper snart op. Cirka {0} dage tilbage.
🛒 Ruokaa on enää noin 2 päiväksi.|🛒 Only about 2 days of food left.|🛒 Maten räcker bara ungefär 2 dagar till.|🛒 Det er bare mat til omtrent 2 dager igjen.|🛒 Der er kun mad til cirka 2 dage.
Tallennus epäonnistui. Yritä uudelleen.|Saving failed. Please try again.|Det gick inte att spara. Försök igen.|Lagringen mislyktes. Prøv igjen.|Det kunne ikke gemmes. Prøv igen.
Annettu|Given|Given|Gitt|Givet
Ruokamuistutukset|Feeding reminders|Matpåminnelser|Matpåminnelser|Madpåmindelser
Ilmoitukset jäivät pois. Voit sallia ne puhelimen asetuksista.|Notifications are off. You can allow them in your phone's settings.|Aviseringar är av. Du kan tillåta dem i telefonens inställningar.|Varsler er av. Du kan tillate dem i telefonens innstillinger.|Notifikationer er slået fra. Du kan tillade dem i telefonens indstillinger.
Ei yhteyttä. Tarkista verkko ja yritä uudelleen.|No connection. Check your network and try again.|Ingen anslutning. Kontrollera nätet och försök igen.|Ingen forbindelse. Sjekk nettet og prøv igjen.|Ingen forbindelse. Tjek netværket og prøv igen.
Olet perheessä. Näet nyt samat ruokinnat.|You've joined the family. You now see the same feedings.|Du är med i familjen. Nu ser ni samma matningar.|Du er med i familien. Nå ser dere de samme fôringene.|Du er med i familien. Nu ser I de samme fodringer.
{0} oli jo antanut: {1}, {2} klo {3}|{0} already gave it: {1}, {2} at {3}|{0} hade redan gett: {1}, {2} kl. {3}|{0} hadde allerede gitt: {1}, {2} kl. {3}|{0} havde allerede givet: {1}, {2} kl. {3}
{0} oli jo antanut: {1} klo {2}|{0} already gave it: {1} at {2}|{0} hade redan gett: {1} kl. {2}|{0} hadde allerede gitt: {1} kl. {2}|{0} havde allerede givet: {1} kl. {2}
{0} liittyi perheeseen 🎉|{0} joined the family 🎉|{0} gick med i familjen 🎉|{0} ble med i familien 🎉|{0} kom med i familien 🎉
Et ole enää perheessä.|You are no longer in the family.|Du är inte längre med i familjen.|Du er ikke lenger med i familien.|Du er ikke længere med i familien.
Joku|Someone|Någon|Noen|Nogen
sinä|you|du|du|dig
Oma nimesi|Your name|Ditt namn|Navnet ditt|Dit navn
esim. Äiti|e.g. Mum|t.ex. Mamma|f.eks. Mamma|f.eks. Mor
Tehdään kutsua…|Creating invite…|Skapar inbjudan…|Lager invitasjon…|Laver invitation…
Lisää lapsen puhelin|Add a child's phone|Lägg till ett barns telefon|Legg til barnets telefon|Tilføj et barns telefon
Kutsu perheenjäsen|Invite a family member|Bjud in en familjemedlem|Inviter et familiemedlem|Inviter et familiemedlem
Lapsi näkee lemmikit ja voi merkitä ruoan annetuksi. Muuta hän ei voi muuttaa.|Your child can see the pets and mark food as given. They can't change anything else.|Barnet ser djuren och kan markera att maten är given. Inget annat går att ändra.|Barnet ser dyrene og kan markere at maten er gitt. Ingenting annet kan endres.|Barnet kan se dyrene og markere, at maden er givet. Intet andet kan ændres.
Lapsen nimi tai lempinimi|Child's name or nickname|Barnets namn eller smeknamn|Barnets navn eller kallenavn|Barnets navn eller kælenavn
Näette kumpikin, {0} ja kuka ruoan antoi. Tiliä ei tarvita.|You both see {0} and who fed them. No account needed.|Ni ser båda {0} och vem som gav maten. Inget konto behövs.|Dere ser begge {0} og hvem som ga maten. Ingen konto trengs.|I kan begge se, {0}, og hvem der gav maden. Ingen konto nødvendig.
onko {0} jo syönyt|whether {0} has eaten|om {0} har ätit|om {0} har spist|om {0} har spist
ovatko {0} jo syöneet|whether {0} have eaten|om {0} har ätit|om {0} har spist|om {0} har spist
Olen lapsen huoltaja. Nimen ja ruokintakirjaukset saa tallentaa.|I am the child's guardian. The name and feeding entries may be stored.|Jag är barnets vårdnadshavare. Namnet och matningarna får sparas.|Jeg er barnets foresatte. Navnet og fôringene kan lagres.|Jeg er barnets værge. Navnet og fodringerne må gemmes.
Lemmikkien tiedot, kirjaukset ja nimesi tallentuvat silloin myös palvelimelle EU:hun.|Your pets' details, entries and your name will then also be stored on a server in the EU.|Djurens uppgifter, markeringarna och ditt namn sparas då även på en server i EU.|Dyrenes opplysninger, registreringene og navnet ditt lagres da også på en server i EU.|Dyrenes oplysninger, registreringerne og dit navn gemmes så også på en server i EU.
Tee kutsu|Create invite|Skapa inbjudan|Lag invitasjon|Lav invitation
Hetki…|One moment…|Ett ögonblick…|Et øyeblikk…|Et øjeblik…
Lapsen kutsu ei onnistu juuri nyt. Yritä myöhemmin uudelleen.|Can't create a child invite right now. Please try again later.|Det går inte att bjuda in barnet just nu. Försök igen senare.|Barnet kan ikke inviteres akkurat nå. Prøv igjen senere.|Barnet kan ikke inviteres lige nu. Prøv igen senere.
{0}, avaa tämä omalla puhelimellasi, niin näet, {1}: {2}|{0}, open this on your own phone to see {1}: {2}|{0}, öppna det här på din egen telefon så ser du {1}: {2}|{0}, åpne dette på din egen telefon, så ser du {1}: {2}|{0}, åbn dette på din egen telefon, så kan du se, {1}: {2}
Liity perheeseen Nomps-sovelluksessa, niin näet, {0}: {1}|Join our family in the Nomps app to see {0}: {1}|Gå med i familjen i appen Nomps så ser du {0}: {1}|Bli med i familien i appen Nomps, så ser du {0}: {1}|Bliv en del af familien i appen Nomps, så kan du se, {0}: {1}
Kutsu on valmis|Your invite is ready|Inbjudan är klar|Invitasjonen er klar|Invitationen er klar
Asenna Nomps lapsen puhelimeen, lähetä linkki sinne ja avaa se. Lapsen ei tarvitse kirjoittaa mitään.|Install Nomps on the child's phone, send the link there and open it. The child doesn't need to type anything.|Installera Nomps på barnets telefon, skicka länken dit och öppna den. Barnet behöver inte skriva något.|Installer Nomps på barnets telefon, send lenken dit og åpne den. Barnet trenger ikke å skrive noe.|Installer Nomps på barnets telefon, send linket dertil og åbn det. Barnet behøver ikke skrive noget.
Linkki toimii viikon ja yhdelle puhelimelle.|The link works for one week and for one phone.|Länken gäller i en vecka och för en telefon.|Lenken virker i én uke og for én telefon.|Linket virker i en uge og til én telefon.
Lähetä linkki perheenjäsenelle. Hän asentaa Nompsin, avaa linkin ja on mukana.|Send the link to your family member. They install Nomps, open the link and they're in.|Skicka länken till familjemedlemmen. När Nomps är installerat och länken öppnad är ni igång.|Send lenken til familiemedlemmet. Når Nomps er installert og lenken åpnet, er dere i gang.|Send linket til familiemedlemmet. Når Nomps er installeret og linket åbnet, er I i gang.
Linkki toimii viikon ja yhdelle puhelimelle. Samalla tavalla saat tiedot omaan uuteen puhelimeesi.|The link works for one week and for one phone. You can also use it to move your data to a new phone.|Länken gäller i en vecka och för en telefon. På samma sätt får du över uppgifterna till din egen nya telefon.|Lenken virker i én uke og for én telefon. Slik får du også opplysningene over på din egen nye telefon.|Linket virker i en uge og til én telefon. Sådan får du også oplysningerne over på din egen nye telefon.
Lähetä linkki|Send link|Skicka länken|Send lenken|Send linket
Lähetä kutsu|Send invite|Skicka inbjudan|Send invitasjon|Send invitation
Linkki kopioitu|Link copied|Länken är kopierad|Lenken er kopiert|Linket er kopieret
Näet täällä, kun {0} on liittynyt.|You'll see it here when {0} has joined.|Du ser här när {0} har gått med.|Du ser det her når {0} har blitt med.|Du kan se det her, når {0} er kommet med.
perheenjäsen|your family member|familjemedlemmen|familiemedlemmet|familiemedlemmet
Sulje|Close|Stäng|Lukk|Luk
Olet jo perheessä. Poistu siitä ensin asetuksista.|You're already in a family. Leave it first in Settings.|Du är redan med i en familj. Lämna den först i inställningarna.|Du er allerede med i en familie. Forlat den først i innstillingene.|Du er allerede med i en familie. Forlad den først i indstillingerne.
Tästä tulee lapsen puhelin|This will be the child's phone|Det här blir barnets telefon|Dette blir barnets telefon|Dette bliver barnets telefon
Liity perheeseen|Join a family|Gå med i familjen|Bli med i familien|Kom med i familien
Kutsulinkki|Invite link|Inbjudningslänk|Invitasjonslenke|Invitationslink
Näet lemmikit ja voit painaa nappia, kun annat ruoan.|You can see the pets and press the button when you give them food.|Du ser djuren och kan trycka på knappen när du ger mat.|Du ser dyrene og kan trykke på knappen når du gir mat.|Du kan se dyrene og trykke på knappen, når du giver mad.
Tämän puhelimen tiedot ({0}) korvataan perheen tiedoilla.|The data on this phone ({0}) will be replaced by the family's data.|Uppgifterna på den här telefonen ({0}) ersätts med familjens.|Opplysningene på denne telefonen ({0}) erstattes med familiens.|Oplysningerne på denne telefon ({0}) erstattes med familiens.
Liity|Join|Gå med|Bli med|Kom med
Linkki ei näytä oikealta.|That link doesn't look right.|Länken ser inte rätt ut.|Lenken ser ikke riktig ut.|Linket ser ikke rigtigt ud.
Kirjoita oma nimesi.|Enter your name.|Skriv ditt namn.|Skriv navnet ditt.|Skriv dit navn.
Kutsu on vanhentunut tai jo käytetty. Pyydä uusi.|The invite has expired or already been used. Ask for a new one.|Inbjudan har gått ut eller redan använts. Be om en ny.|Invitasjonen er utløpt eller allerede brukt. Be om en ny.|Invitationen er udløbet eller allerede brugt. Bed om en ny.
Perhe on täynnä.|The family is full.|Familjen är full.|Familien er full.|Familien er fuld.
Haetaan perheen tietoja…|Getting the family's data…|Hämtar familjens uppgifter…|Henter familiens opplysninger…|Henter familiens oplysninger…
Tähän tarvitaan verkkoyhteys.|This needs an internet connection.|Det här kräver internet.|Dette krever internett.|Det kræver internet.
Peruuta|Cancel|Avbryt|Avbryt|Annuller
Yritä uudelleen|Try again|Försök igen|Prøv igjen|Prøv igen
Perhe|Family|Familj|Familie|Familie
Näette kaikki, onko ruoka jo annettu ja kuka sen antoi.|Everyone sees whether the food has been given and who gave it.|Alla ser om maten redan är given och vem som gav den.|Alle ser om maten allerede er gitt og hvem som ga den.|Alle kan se, om maden allerede er givet, og hvem der gav den.
Sain kutsun|I got an invite|Jag har fått en inbjudan|Jeg har fått en invitasjon|Jeg har fået en invitation
{0} (sinä)|{0} (you)|{0} (du)|{0} (du)|{0} (dig)
{0} (lapsi)|{0} (child)|{0} (barn)|{0} (barn)|{0} (barn)
Poista {0}|Remove {0}|Ta bort {0}|Fjern {0}|Fjern {0}
Poista|Remove|Ta bort|Fjern|Fjern
Kukaan muu ei ole vielä liittynyt. Kutsu toimii viikon ja yhdelle puhelimelle.|No one else has joined yet. An invite works for one week and for one phone.|Ingen annan har gått med än. En inbjudan gäller i en vecka och för en telefon.|Ingen andre har blitt med ennå. En invitasjon virker i én uke og for én telefon.|Ingen andre er kommet med endnu. En invitation virker i en uge og til én telefon.
Poistu perheestä|Leave the family|Lämna familjen|Forlat familien|Forlad familien
Poistetaanko {0} perheestä?|Remove {0} from the family?|Ta bort {0} från familjen?|Fjerne {0} fra familien?|Fjern {0} fra familien?
Hän ei enää näe uusia ruokintoja. Hänen vanhat kirjauksensa jäävät.|They will no longer see new feedings. Their old entries stay.|Personen ser inte längre nya matningar. De gamla markeringarna finns kvar.|Personen ser ikke lenger nye fôringer. De gamle registreringene blir værende.|Personen kan ikke længere se nye fodringer. De gamle registreringer bliver.
Kaikki ruoat annettu tänään|All meals given today|All mat är given i dag|All mat er gitt i dag|Al mad er givet i dag
Ruokaa ei ole vielä kirjattu|Food not logged yet|Maten är inte markerad än|Maten er ikke registrert ennå|Maden er ikke registreret endnu
Huomenna uusi päivä|Tomorrow is a new day|I morgon är en ny dag|I morgen er en ny dag|I morgen er en ny dag
Seuraavaksi {0} klo {1}|Next: {0} at {1}|Härnäst: {0} kl. {1}|Neste: {0} kl. {1}|Næste: {0} kl. {1}
{0}, {1}, annettu klo {2}|{0}, {1}, given at {2}|{0}, {1}, given kl. {2}|{0}, {1}, gitt kl. {2}|{0}, {1}, givet kl. {2}
{0}, {1}, klo {2}, ei vielä annettu|{0}, {1}, {2}, not given yet|{0}, {1}, kl. {2}, inte given än|{0}, {1}, kl. {2}, ikke gitt ennå|{0}, {1}, kl. {2}, ikke givet endnu
Klo {0}, ei vielä kirjattu|{0}, not logged yet|Kl. {0}, inte markerad än|Kl. {0}, ikke registrert ennå|Kl. {0}, ikke registreret endnu
Annettu klo {0}|Given at {0}|Given kl. {0}|Gitt kl. {0}|Givet kl. {0}
arvio, tarkista pussista|estimate, check the bag|uppskattning, se påsen|anslag, sjekk posen|skøn, tjek posen
Klo {0}|{0}|Kl. {0}|Kl. {0}|Kl. {0}
Ei kirjattu|Not logged|Inte markerad|Ikke registrert|Ikke registreret
{0}: ruoka on lopussa.|{0}: out of food.|{0}: maten är slut.|{0}: maten er tom.|{0}: maden er sluppet op.
Ruoka on lopussa.|Out of food.|Maten är slut.|Maten er tom.|Maden er sluppet op.
{0}: ruoka loppuu noin {1} päivässä.|{0}: food runs out in about {1} days.|{0}: maten tar slut om ungefär {1} dagar.|{0}: maten tar slutt om omtrent {1} dager.|{0}: maden slipper op om cirka {1} dage.
Ruoka loppuu noin {0} päivässä.|Food runs out in about {0} days.|Maten tar slut om ungefär {0} dagar.|Maten tar slutt om omtrent {0} dager.|Maden slipper op om cirka {0} dage.
Lisää ruokaa|Add food|Fyll på mat|Fyll på mat|Fyld mad på
Muut eivät näe kirjauksiasi, etkä sinä heidän. Tiedot jäivät tähän puhelimeen.|Others can't see your entries, and you can't see theirs. The data stayed on this phone.|Andra ser inte dina markeringar och du ser inte deras. Uppgifterna finns kvar på den här telefonen.|Andre ser ikke dine registreringer, og du ser ikke deres. Opplysningene ble værende på denne telefonen.|Andre kan ikke se dine registreringer, og du kan ikke se deres. Oplysningerne blev på denne telefon.
Selvä|OK|OK|OK|OK
📴 Ei yhteyttä. Kirjaukset lähtevät perheelle, kun verkko palaa.|📴 Offline. Your entries will be sent to the family when you're back online.|📴 Ingen anslutning. Markeringarna skickas till familjen när nätet är tillbaka.|📴 Ingen forbindelse. Registreringene sendes til familien når nettet er tilbake.|📴 Ingen forbindelse. Registreringerne sendes til familien, når nettet er tilbage.
Ruokitteko yhdessä?|Do you share the feeding?|Hjälps ni åt med maten?|Deler dere på fôringen?|Er I flere om fodringen?
Kutsu perhe mukaan, niin kaikki näkevät, onko ruoka jo annettu.|Invite your family so everyone can see whether the food has been given.|Bjud in familjen så ser alla om maten redan är given.|Inviter familien, så ser alle om maten allerede er gitt.|Inviter familien, så alle kan se, om maden allerede er givet.
Ei nyt|Not now|Inte nu|Ikke nå|Ikke nu
Kutsu|Invite|Bjud in|Inviter|Inviter
Paina ateriaa, kun olet antanut ruoan.|Tap the meal when you've given the food.|Tryck på måltiden när du har gett maten.|Trykk på måltidet når du har gitt maten.|Tryk på måltidet, når du har givet maden.
＋ Lisää koira tai kissa|＋ Add a dog or cat|＋ Lägg till hund eller katt|＋ Legg til hund eller katt|＋ Tilføj hund eller kat
Asetukset|Settings|Inställningar|Innstillinger|Indstillinger
Takaisin|Back|Tillbaka|Tilbake|Tilbage
Ei vielä lemmikkejä|No pets yet|Inga djur än|Ingen dyr ennå|Ingen dyr endnu
Kuka saa ruokaa?|Who gets food?|Vem ska få mat?|Hvem skal få mat?|Hvem skal have mad?
Kaikki ovat syöneet! 🎉|Everyone has eaten! 🎉|Alla har ätit! 🎉|Alle har spist! 🎉|Alle har spist! 🎉
Annettu! Klo {0}|Given! {0}|Given! Kl. {0}|Gitt! Kl. {0}|Givet! Kl. {0}
Paina nappia, kun olet antanut ruoan.|Press the button when you've given the food.|Tryck på knappen när du har gett maten.|Trykk på knappen når du har gitt maten.|Tryk på knappen, når du har givet maden.
🔔 Muistutukset|🔔 Reminders|🔔 Påminnelser|🔔 Påminnelser|🔔 Påmindelser
Aikuiselle|For adults|För vuxna|For voksne|For voksne
{0} annettu. Hienoa!|{0} given. Great job!|{0}: given. Bra jobbat!|{0}: gitt. Bra jobbet!|{0}: givet. Godt gået!
{0} on jo annettu. Älä anna uudestaan.|{0} has already been given. Don't give it again.|{0}: redan given. Ge inte igen.|{0}: allerede gitt. Ikke gi en gang til.|{0}: allerede givet. Giv ikke igen.
{0} on jo annettu|{0} has already been given|{0}: redan given|{0}: allerede gitt|{0}: allerede givet
Painoitko vahingossa?|Did you press by accident?|Tryckte du av misstag?|Trykket du ved et uhell?|Trykkede du ved et uheld?
En antanut ruokaa|I didn't give food|Jag gav ingen mat|Jeg ga ikke mat|Jeg gav ikke mad
Kirjaus poistettu|Entry removed|Markeringen är borttagen|Registreringen er fjernet|Registreringen er fjernet
Ruoka-ajat|Meal times|Mattider|Mattider|Spisetider
Kun on aika antaa ruoka|When it's time to feed|När det är dags att ge mat|Når det er tid for mat|Når det er tid til mad
Antamatta jäänyt ruoka|Missed meal|Missad måltid|Glemt måltid|Glemt måltid
Jos ruokaa ei ole kirjattu tunnin kuluttua|If food isn't logged within an hour|Om maten inte är markerad inom en timme|Hvis maten ikke er registrert innen en time|Hvis maden ikke er registreret inden for en time
Hoito|Care|Vård|Stell|Pleje
Lääkkeet, madotus, rokotukset ja kynnet|Medicine, deworming, vaccinations and nails|Medicin, avmaskning, vaccinationer och klor|Medisin, ormekur, vaksiner og klør|Medicin, ormekur, vaccinationer og kløer
Ruoka loppuu|Food running out|Maten tar slut|Maten tar slutt|Maden slipper op
Ajoissa ennen kuin pussi on tyhjä|In good time before the bag is empty|I god tid innan påsen är tom|I god tid før posen er tom|I god tid før posen er tom
Perheen kirjaukset|Family entries|Familjens markeringar|Familiens registreringer|Familiens registreringer
Kun joku muu antaa ruoan tai merkitsee hoidon|When someone else feeds or marks care|När någon annan ger mat eller markerar vård|Når noen andre gir mat eller markerer stell|Når en anden giver mad eller markerer pleje
🔒 Muistutus ruoan loppumisesta kuuluu Premiumiin|🔒 Low food reminder is part of Premium|🔒 Påminnelse om att maten tar slut ingår i Premium|🔒 Påminnelse om at maten tar slutt er en del av Premium|🔒 Påmindelse om, at maden slipper op, er en del af Premium
Puhelin estää ilmoitukset. Salli ne puhelimen asetuksista: Sovellukset, Nomps, Ilmoitukset.|Your phone is blocking notifications. Allow them in your phone's settings: Apps, Nomps, Notifications.|Telefonen blockerar aviseringar. Tillåt dem i telefonens inställningar: Appar, Nomps, Aviseringar.|Telefonen blokkerer varsler. Tillat dem i telefonens innstillinger: Apper, Nomps, Varsler.|Telefonen blokerer notifikationer. Tillad dem i telefonens indstillinger: Apps, Nomps, Notifikationer.
Vain aikuiselle|Adults only|Bara för vuxna|Bare for voksne|Kun for voksne
Paljonko on {0} × {1}?|What is {0} × {1}?|Hur mycket är {0} × {1}?|Hvor mye er {0} × {1}?|Hvad er {0} × {1}?
Jatka|Continue|Fortsätt|Fortsett|Fortsæt
Väärin. Pyydä aikuinen avuksi.|Wrong. Ask an adult for help.|Fel. Be en vuxen om hjälp.|Feil. Be en voksen om hjelp.|Forkert. Bed en voksen om hjælp.
Lapsen puhelin|Child's phone|Barnets telefon|Barnets telefon|Barnets telefon
Voit poistaa perheen tiedot tästä puhelimesta. Aikuinen voi kutsua lapsen myöhemmin uudestaan.|You can remove the family's data from this phone. An adult can invite the child again later.|Du kan ta bort familjens uppgifter från den här telefonen. En vuxen kan bjuda in barnet igen senare.|Du kan fjerne familiens opplysninger fra denne telefonen. En voksen kan invitere barnet igjen senere.|Du kan fjerne familiens oplysninger fra denne telefon. En voksen kan invitere barnet igen senere.
Poista tiedot|Remove data|Ta bort uppgifterna|Fjern opplysningene|Fjern oplysningerne
Tietosuojaseloste|Privacy policy|Integritetspolicy|Personvernerklæring|Privatlivspolitik
Yksin|Just me|Bara jag|Bare meg|Kun mig
Premium omaan puhelimeesi|Premium for your own phone|Premium för din egen telefon|Premium for din egen telefon|Premium til din egen telefon
Premium kaikille perheen puhelimille|Premium for all the family's phones|Premium för familjens alla telefoner|Premium for alle familiens telefoner|Premium til alle familiens telefoner
Lemmikkejä|Pets|Djur|Dyr|Dyr
Kaikki|All|Alla|Alle|Alle
Ruokinnan kirjaus ja perhejako|Feeding log and family sharing|Matningar och familjedelning|Fôring og familiedeling|Fodring og familiedeling
Ruokalista ja viivakoodi|Food list and barcode|Foderlista och streckkod|Fôrliste og strekkode|Foderliste og stregkode
Ruoka- ja hoitomuistutukset|Meal and care reminders|Påminnelser om mat och vård|Påminnelser om mat og stell|Påmindelser om mad og pleje
Ilmoitus, kun muu perhe kirjaa|Alert when family members log|Avisering när familjen markerar|Varsel når familien registrerer|Besked, når familien registrerer
Muistutus, kun ruoka loppuu|Reminder when food runs low|Påminnelse när maten tar slut|Påminnelse når maten tar slutt|Påmindelse, når maden slipper op
Painon seuranta|Weight tracking|Viktkurva|Vektkurve|Vægtkurve
Historia|History|Historik|Historikk|Historik
{0} päivää|{0} days|{0} dagar|{0} dager|{0} dage
1 vuosi|1 year|1 år|1 år|1 år
kuuluu|included|ingår|inkludert|inkluderet
ei kuulu|not included|ingår inte|ikke inkludert|ikke inkluderet
Kaikki lemmikit, paino ja ruokavarasto samassa paikassa.|All your pets, their weight and food supply in one place.|Alla djur, vikt och matförråd på ett ställe.|Alle dyrene, vekt og matlager på ett sted.|Alle dyr, vægt og madlager ét sted.
Vuosi|Year|År|År|År
vuodessa|per year|per år|per år|pr. år
Säästät {0} vuodessa|You save {0} a year|Du sparar {0} per år|Du sparer {0} i året|Du sparer {0} om året
Säästä {0} %|Save {0}%|Spara {0} %|Spar {0} %|Spar {0} %
Kuukausi|Month|Månad|Måned|Måned
kuukaudessa|per month|per månad|per måned|pr. måned
Vuodessa yhteensä {0}|{0} in total per year|Totalt {0} per år|Totalt {0} per år|I alt {0} pr. år
Tilaa, {0} vuodessa|Subscribe, {0} per year|Prenumerera, {0} per år|Abonner, {0} per år|Abonner, {0} pr. år
Tilaa, {0} kuukaudessa|Subscribe, {0} per month|Prenumerera, {0} per månad|Abonner, {0} per måned|Abonner, {0} pr. måned
Tulossa pian|Coming soon|Kommer snart|Kommer snart|Kommer snart
Ostaminen avautuu, kun Nomps on sovelluskaupassa. Siihen asti kaikki Premium-ominaisuudet ovat käytössäsi ilmaiseksi.|You can buy Premium once Nomps is in the app store. Until then, all Premium features are free for you.|Köp öppnar när Nomps finns i appbutiken. Till dess är alla Premium-funktioner gratis för dig.|Kjøp åpner når Nomps er i appbutikken. Frem til da er alle Premium-funksjoner gratis for deg.|Køb åbner, når Nomps er i appbutikken. Indtil da er alle Premium-funktioner gratis for dig.
Jatka ilmaisella|Continue for free|Fortsätt gratis|Fortsett gratis|Fortsæt gratis
Tilaus uusiutuu automaattisesti vuoden välein samaan hintaan ({0}), kunnes perut sen. Voit perua milloin vain sovelluskaupan tilauksista, ja Premium toimii maksetun kauden loppuun. Nompsia voi käyttää myös ilman tilausta.|The subscription renews automatically every year at the same price ({0}) until you cancel. You can cancel anytime in your app store subscriptions, and Premium works until the end of the paid period. You can also use Nomps without a subscription.|Prenumerationen förnyas automatiskt varje år till samma pris ({0}) tills du säger upp den. Du kan säga upp när som helst i appbutikens prenumerationer, och Premium fungerar perioden ut. Nomps går också att använda utan prenumeration.|Abonnementet fornyes automatisk hvert år til samme pris ({0}) til du sier det opp. Du kan si det opp når som helst i appbutikkens abonnementer, og Premium virker ut den betalte perioden. Nomps kan også brukes uten abonnement.|Abonnementet fornyes automatisk hvert år til samme pris ({0}), indtil du opsiger det. Du kan opsige det når som helst i appbutikkens abonnementer, og Premium virker perioden ud. Nomps kan også bruges uden abonnement.
Tilaus uusiutuu automaattisesti kuukauden välein samaan hintaan ({0}), kunnes perut sen. Voit perua milloin vain sovelluskaupan tilauksista, ja Premium toimii maksetun kauden loppuun. Nompsia voi käyttää myös ilman tilausta.|The subscription renews automatically every month at the same price ({0}) until you cancel. You can cancel anytime in your app store subscriptions, and Premium works until the end of the paid period. You can also use Nomps without a subscription.|Prenumerationen förnyas automatiskt varje månad till samma pris ({0}) tills du säger upp den. Du kan säga upp när som helst i appbutikens prenumerationer, och Premium fungerar perioden ut. Nomps går också att använda utan prenumeration.|Abonnementet fornyes automatisk hver måned til samme pris ({0}) til du sier det opp. Du kan si det opp når som helst i appbutikkens abonnementer, og Premium virker ut den betalte perioden. Nomps kan også brukes uten abonnement.|Abonnementet fornyes automatisk hver måned til samme pris ({0}), indtil du opsiger det. Du kan opsige det når som helst i appbutikkens abonnementer, og Premium virker perioden ud. Nomps kan også bruges uden abonnement.
Ominaisuus|Feature|Funktion|Funksjon|Funktion
Ilmainen|Free|Gratis|Gratis|Gratis
Hallitse tai peru tilaus|Manage or cancel subscription|Hantera eller säg upp prenumerationen|Administrer eller si opp abonnementet|Administrer eller opsig abonnementet
Ostaminen ei ole vielä käytössä. Mitään ei veloitettu.|Purchases aren't available yet. Nothing was charged.|Köp är inte tillgängligt än. Inget har debiterats.|Kjøp er ikke tilgjengelig ennå. Ingenting ble belastet.|Køb er ikke tilgængeligt endnu. Intet er blevet opkrævet.
Kuuluu Nomps Premiumiin|Part of Nomps Premium|Ingår i Nomps Premium|Del av Nomps Premium|Del af Nomps Premium
Vuositilauksella säästät {0} %|Save {0}% with a yearly plan|Spara {0} % med årsprenumeration|Spar {0} % med årsabonnement|Spar {0} % med årsabonnement
Sulje mainos|Close ad|Stäng annonsen|Lukk annonsen|Luk annoncen
Käytössä|Active|Aktiv|Aktiv|Aktiv
Tulossa. Nyt kaikki on käytössäsi ilmaiseksi.|Coming soon. For now everything is free.|Kommer snart. Just nu är allt gratis.|Kommer snart. Nå er alt gratis.|Kommer snart. Lige nu er alt gratis.
Käyttöehdot|Terms of use|Användarvillkor|Bruksvilkår|Brugsvilkår
Tilausehdot|Subscription terms|Prenumerationsvillkor|Abonnementsvilkår|Abonnementsvilkår
Ehtoja ei voitu avata.|Couldn't open the terms.|Villkoren kunde inte öppnas.|Vilkårene kunne ikke åpnes.|Vilkårene kunne ikke åbnes.
Ehdot ovat toistaiseksi vain suomeksi.|These terms are currently only available in Finnish.|Villkoren finns än så länge bara på finska.|Vilkårene finnes foreløpig bare på finsk.|Vilkårene findes foreløbig kun på finsk.
Paino {0} kilosta {1} kiloon|Weight from {0} to {1} kg|Vikt från {0} till {1} kg|Vekt fra {0} til {1} kg|Vægt fra {0} til {1} kg
Eilen|Yesterday|I går|I går|I går
Tänään|Today|I dag|I dag|I dag
Ei kirjauksia|No entries|Inga markeringar|Ingen registreringer|Ingen registreringer
Historia ja paino|History and weight|Historik och vikt|Historikk og vekt|Historik og vægt
Paino|Weight|Vikt|Vekt|Vægt
Punnitse esimerkiksi kerran kuussa, niin näet muutoksen käyränä.|Weigh your pet about once a month to see the change as a curve.|Väg till exempel en gång i månaden så ser du förändringen som en kurva.|Vei for eksempel én gang i måneden, så ser du endringen som en kurve.|Vej for eksempel én gang om måneden, så kan du se ændringen som en kurve.
＋ Uusi punnitus|＋ New weigh-in|＋ Ny vägning|＋ Ny veiing|＋ Ny vejning
🔒 Seuraa painoa käyränä|🔒 Track weight as a curve|🔒 Följ vikten som en kurva|🔒 Følg vekten som en kurve|🔒 Følg vægten som en kurve
Ruokinnat|Feedings|Matningar|Fôringer|Fodringer
Näytä lisää|Show more|Visa fler|Vis mer|Vis flere
🔒 Näytä koko vuoden historia|🔒 Show the full year's history|🔒 Visa hela årets historik|🔒 Vis hele årets historikk|🔒 Vis hele årets historik
Piti tehdä {0}|Was due {0}|Skulle ha gjorts {0}|Skulle vært gjort {0}|Skulle være gjort {0}
Tänään klo {0}|Today at {0}|I dag kl. {0}|I dag kl. {0}|I dag kl. {0}
Tehty klo {0}|Done at {0}|Klart kl. {0}|Gjort kl. {0}|Gjort kl. {0}
Merkitse|Mark|Markera|Marker|Markér
Seuraavaksi {0} klo {1}, viimeksi {2}|Next {0} at {1}, last {2}|Härnäst {0} kl. {1}, senast {2}|Neste {0} kl. {1}, sist {2}|Næste {0} kl. {1}, sidst {2}
Tehty, viimeksi {0}|Done, last {0}|Klart, senast {0}|Gjort, sist {0}|Gjort, sidst {0}
Tehty|Done|Klart|Gjort|Gjort
Muistutukset lääkkeistä, madotuksesta, rokotuksista ja kynsistä.|Reminders for medicine, deworming, vaccinations and nails.|Påminnelser om medicin, avmaskning, vaccinationer och klor.|Påminnelser om medisin, ormekur, vaksiner og klør.|Påmindelser om medicin, ormekur, vaccinationer og kløer.
＋ Lisää muistutus|＋ Add reminder|＋ Lägg till påminnelse|＋ Legg til påminnelse|＋ Tilføj påmindelse
{0} ateria antamatta|{0} meal left to give|{0} måltid kvar att ge|{0} måltid igjen å gi|{0} måltid mangler
{0} ateriaa antamatta|{0} meals left to give|{0} måltider kvar att ge|{0} måltider igjen å gi|{0} måltider mangler
su|Su|sö|sø|sø
ma|Mo|må|ma|ma
ti|Tu|ti|ti|ti
ke|We|on|on|on
to|Th|to|to|to
pe|Fr|fr|fr|fr
la|Sa|lö|lø|lø
ei vielä käytössä|not in use yet|används inte än|ikke i bruk ennå|ikke i brug endnu
Kaikki lemmikit|All pets|Alla djur|Alle dyr|Alle dyr
Ruoan tiedot löytyivät. Tarkista päivän määrä.|We found the food's details. Check the daily amount.|Vi hittade fodrets uppgifter. Kontrollera dagsmängden.|Vi fant opplysninger om fôret. Sjekk dagsmengden.|Vi fandt foderets oplysninger. Tjek dagsmængden.
Tarkista|Check|Kontrollera|Sjekk|Tjek
Tänään annettu|Given today|Givet i dag|Gitt i dag|Givet i dag
{0} / {1} kuppia|{0} / {1} cups|{0} / {1} mått|{0} / {1} kopper|{0} / {1} mål
Lisäannos klo {0}|Extra portion at {0}|Extra portion kl. {0}|Ekstra porsjon kl. {0}|Ekstra portion kl. {0}
＋ Kirjaa lisäannos|＋ Log extra portion|＋ Markera extra portion|＋ Registrer ekstra porsjon|＋ Registrer ekstra portion
Ruokaa jäljellä|Food left|Mat kvar|Mat igjen|Mad tilbage
Yhteinen pakkaus: {0}|Shared bag: {0}|Gemensam påse: {0}|Felles pose: {0}|Fælles pose: {0}
noin {0} päivää|about {0} days|ungefär {0} dagar|omtrent {0} dager|cirka {0} dage
Loppuu arviolta {0}|Runs out around {0}|Tar slut ungefär {0}|Tar slutt omtrent {0}|Slipper op omkring {0}
Kerro, paljonko yksi kupillinen painaa, niin näet milloin ruoka loppuu.|Tell us how much one cup weighs to see when the food runs out.|Ange hur mycket ett mått väger så ser du när maten tar slut.|Fortell hvor mye én kopp veier, så ser du når maten tar slutt.|Angiv, hvor meget ét mål vejer, så kan du se, hvornår maden slipper op.
Lisää kupin paino|Add cup weight|Ange måttets vikt|Legg til vekten av koppen|Tilføj målets vægt
Kerro, paljonko ruokaa on, niin näet milloin se loppuu.|Tell us how much food you have to see when it runs out.|Ange hur mycket mat du har så ser du när den tar slut.|Fortell hvor mye mat du har, så ser du når den tar slutt.|Angiv, hvor meget mad du har, så kan du se, hvornår den slipper op.
＋ Uusi pakkaus|＋ New bag|＋ Ny påse|＋ Ny pose|＋ Ny pose
Korjaa määrä|Correct amount|Rätta mängden|Rett mengden|Ret mængden
Viimeiset 7 päivää|Last 7 days|Senaste 7 dagarna|Siste 7 dager|Seneste 7 dage
Kirjaus peruttu|Entry undone|Markeringen ångrades|Registreringen er angret|Registreringen er fortrudt
Kumoa|Undo|Ångra|Angre|Fortryd
{0} annettu|{0} given|{0}: given|{0}: gitt|{0}: givet
Kuppeja|Cups|Antal mått|Antall kopper|Antal mål
Määrä|Amount|Mängd|Mengde|Mængde
Kellonaika|Time|Klockslag|Klokkeslett|Tidspunkt
Poista kirjaus|Remove entry|Ta bort markeringen|Fjern registreringen|Fjern registreringen
Tallenna|Save|Spara|Lagre|Gem
Anna määrä kuppeina, esim. 0,5.|Enter the amount in cups, e.g. 0.5.|Ange mängden i mått, t.ex. 0,5.|Oppgi mengden i kopper, f.eks. 0,5.|Angiv mængden i mål, f.eks. 0,5.
Anna määrä grammoina.|Enter the amount in grams.|Ange mängden i gram.|Oppgi mengden i gram.|Angiv mængden i gram.
Anna määrä kiloina.|Enter the amount in kilos.|Ange mängden i kilo.|Oppgi mengden i kilo.|Angiv mængden i kilo.
Paina kotinäyttöä pitkään, valitse Widgetit ja etsi Nomps.|Press and hold your home screen, choose Widgets and find Nomps.|Håll fingret på hemskärmen, välj Widgetar och leta upp Nomps.|Hold fingeren på startskjermen, velg Widgeter og finn Nomps.|Hold fingeren på startskærmen, vælg Widgets og find Nomps.
Uusi punnitus|New weigh-in|Ny vägning|Ny veiing|Ny vejning
Paino tänään|Weight today|Vikt i dag|Vekt i dag|Vægt i dag
Tarkista paino.|Check the weight.|Kontrollera vikten.|Sjekk vekten.|Tjek vægten.
Paino muuttui selvästi. Tarkista ruoan määrä asetuksista.|The weight changed noticeably. Check the food amount in Settings.|Vikten har ändrats tydligt. Kontrollera matmängden i inställningarna.|Vekten har endret seg tydelig. Sjekk matmengden i innstillingene.|Vægten har ændret sig tydeligt. Tjek madmængden i indstillingerne.
Paino tallennettu|Weight saved|Vikten är sparad|Vekten er lagret|Vægten er gemt
Muistuta minua|Remind me|Påminn mig|Minn meg på|Påmind mig
Valmis|Done|Klar|Ferdig|Færdig
Poistutaanko perheestä?|Leave the family?|Lämna familjen?|Forlate familien?|Forlad familien?
Tähän puhelimeen jää kopio tiedoista, mutta et enää näe muiden kirjauksia.|A copy of the data stays on this phone, but you won't see others' entries any more.|En kopia av uppgifterna finns kvar på den här telefonen, men du ser inte längre andras markeringar.|En kopi av opplysningene blir værende på denne telefonen, men du ser ikke lenger andres registreringer.|En kopi af oplysningerne bliver på denne telefon, men du kan ikke længere se andres registreringer.
Poistu|Leave|Lämna|Forlat|Forlad
Poistuit perheestä.|You left the family.|Du har lämnat familjen.|Du har forlatt familien.|Du har forladt familien.
Milloin ruoka loppuu?|When does the food run out?|När tar maten slut?|Når tar maten slutt?|Hvornår slipper maden op?
Yksi kupillinen painaa|One cup weighs|Ett mått väger|Én kopp veier|Ét mål vejer
Punnitse keittiövaa’alla yksi kupillinen ruokaa ilman kuppia.|Use a kitchen scale to weigh one cup of food without the cup.|Väg ett mått foder på en köksvåg, utan själva måttet.|Vei én kopp fôr på en kjøkkenvekt, uten selve koppen.|Vej ét mål foder på en køkkenvægt, uden selve målet.
Paljonko ruokaa on nyt? (vapaaehtoinen)|How much food do you have now? (optional)|Hur mycket mat finns det nu? (valfritt)|Hvor mye mat er det nå? (valgfritt)|Hvor meget mad er der nu? (valgfrit)
Tarkista paino: 5–1000 g.|Check the weight: 5–1000 g.|Kontrollera vikten: 5–1000 g.|Sjekk vekten: 5–1000 g.|Tjek vægten: 5–1000 g.
Lisäannos|Extra portion|Extra portion|Ekstra porsjon|Ekstra portion
Montako kuppia annoit?|How many cups did you give?|Hur många mått gav du?|Hvor mange kopper ga du?|Hvor mange mål gav du?
Paljonko annoit?|How much did you give?|Hur mycket gav du?|Hvor mye ga du?|Hvor meget gav du?
Kirjaa|Log|Markera|Registrer|Registrer
Lisäannos kirjattu|Extra portion logged|Extra portion markerad|Ekstra porsjon registrert|Ekstra portion registreret
Lisäannos poistettu|Extra portion removed|Extra portion borttagen|Ekstra porsjon fjernet|Ekstra portion fjernet
Uusi pakkaus|New bag|Ny påse|Ny pose|Ny pose
Paljonko ruokaa tuli lisää?|How much food did you add?|Hur mycket mat fyllde du på?|Hvor mye mat fylte du på?|Hvor meget mad fyldte du på?
Lisätään jäljellä olevan ruoan päälle.|Added on top of the food you have left.|Läggs till det som finns kvar.|Legges til det som er igjen.|Lægges oven i det, der er tilbage.
Lisää|Add|Lägg till|Legg til|Tilføj
{0} kg lisätty|{0} kg added|{0} kg tillagt|{0} kg lagt til|{0} kg tilføjet
Paljonko ruokaa on nyt?|How much food do you have now?|Hur mycket mat finns det nu?|Hvor mye mat er det nå?|Hvor meget mad er der nu?
Jäljellä|Left|Kvar|Igjen|Tilbage
Arvio riittää.|A rough estimate is fine.|En uppskattning räcker.|Et anslag er nok.|Et skøn er nok.
Arvio riittää|A rough estimate is fine|En uppskattning räcker|Et anslag er nok|Et skøn er nok
Poistetaanko {0}?|Remove {0}?|Ta bort {0}?|Fjerne {0}?|Fjern {0}?
Tiedot ja kirjaukset poistuvat kaikilta perheenjäseniltä. Tätä ei voi perua.|The data and entries will be removed for all family members. This can't be undone.|Uppgifter och markeringar tas bort för alla i familjen. Det går inte att ångra.|Opplysninger og registreringer fjernes for alle i familien. Dette kan ikke angres.|Oplysninger og registreringer fjernes for alle i familien. Det kan ikke fortrydes.
Tiedot ja kirjaukset poistuvat. Tätä ei voi perua.|The data and entries will be removed. This can't be undone.|Uppgifter och markeringar tas bort. Det går inte att ångra.|Opplysninger og registreringer fjernes. Dette kan ikke angres.|Oplysninger og registreringer fjernes. Det kan ikke fortrydes.
{0} poistettu|{0} removed|{0} är borttagen|{0} er fjernet|{0} er fjernet
🐶 Koira|🐶 Dog|🐶 Hund|🐶 Hund|🐶 Hund
🐱 Kissa|🐱 Cat|🐱 Katt|🐱 Katt|🐱 Kat
Nimi|Name|Namn|Navn|Navn
esim. Misu|e.g. Misty|t.ex. Misse|f.eks. Pus|f.eks. Misser
esim. Musti|e.g. Buddy|t.ex. Bella|f.eks. Bella|f.eks. Bella
Ikä|Age|Ålder|Alder|Alder
Pentu|Young|Unge|Unge|Unge
Aikuinen|Adult|Vuxen|Voksen|Voksen
Seniori|Senior|Senior|Senior|Senior
Ulkoilee paljon eikä ole leikattu|Outdoors a lot and not neutered|Är mycket ute och inte kastrerad|Mye ute og ikke kastrert|Meget ude og ikke neutraliseret
Liikkuu paljon joka päivä|Very active every day|Rör sig mycket varje dag|Beveger seg mye hver dag|Bevæger sig meget hver dag
Kenen pakkauksesta?|From whose bag?|Ur vems påse?|Fra hvem sin pose?|Fra hvis pose?
Oma ruoka|Own food|Eget foder|Eget fôr|Eget foder
Sama kuin {0}|Same as {0}|Samma som {0}|Samme som {0}|Samme som {0}
{0} Ruoan tiedot ja jäljellä oleva määrä ovat yhteisiä.|{0} The food details and remaining amount are shared.|{0} Fodrets uppgifter och mängden som är kvar är gemensamma.|{0} Opplysninger om fôret og mengden som er igjen, er felles.|{0} Foderets oplysninger og den resterende mængde er fælles.
Tai valitse merkki:|Or choose a brand:|Eller välj märke:|Eller velg merke:|Eller vælg mærke:
Mikään näistä ei ole oikea|None of these|Inget av dessa|Ingen av disse|Ingen af disse
Ei löytynyt|Not found|Hittades inte|Ikke funnet|Ikke fundet
Käytä nimeä ”{0}”. Me täydennämme tiedot.|Use the name “{0}”. We'll fill in the details.|Använd namnet ”{0}”. Vi fyller i uppgifterna.|Bruk navnet «{0}». Vi fyller inn opplysningene.|Brug navnet “{0}”. Vi udfylder oplysningerne.
Näytä pussin viivakoodi|Show the barcode on the bag|Visa påsens streckkod|Vis strekkoden på posen|Vis stregkoden på posen
Tämä on kissan ruokaa: {0}|This is cat food: {0}|Det här är kattfoder: {0}|Dette er kattefôr: {0}|Dette er kattefoder: {0}
Tämä on koiran ruokaa: {0}|This is dog food: {0}|Det här är hundfoder: {0}|Dette er hundefôr: {0}|Dette er hundefoder: {0}
Tätä viivakoodia ei ole vielä listalla. Kirjoita ruoan nimi.|This barcode isn't on the list yet. Type the food's name.|Streckkoden finns inte i listan än. Skriv fodrets namn.|Strekkoden er ikke på listen ennå. Skriv navnet på fôret.|Stregkoden er ikke på listen endnu. Skriv foderets navn.
Täydennämme tiedot myöhemmin.|We'll fill in the details later.|Vi fyller i uppgifterna senare.|Vi fyller inn opplysningene senere.|Vi udfylder oplysningerne senere.
Vaihda|Change|Byt|Bytt|Skift
Mikä ruoka?|Which food?|Vilket foder?|Hvilket fôr?|Hvilket foder?
Merkki tai nimi, esim. {0}|Brand or name, e.g. {0}|Märke eller namn, t.ex. {0}|Merke eller navn, f.eks. {0}|Mærke eller navn, f.eks. {0}
📷 Skannaa viivakoodi|📷 Scan barcode|📷 Skanna streckkoden|📷 Skann strekkoden|📷 Scan stregkoden
Et tarvitse nimeä nyt. Voit lisätä sen myöhemmin.|You don't need the name now. You can add it later.|Du behöver inte namnet nu. Du kan lägga till det senare.|Du trenger ikke navnet nå. Du kan legge det til senere.|Du behøver ikke navnet nu. Du kan tilføje det senere.
Pussin ohje, kun paino on {0} kg|Bag guide for a weight of {0} kg|Påsens råd vid vikten {0} kg|Posens råd for {0} kg|Posens anvisning ved {0} kg
g / päivä|g / day|g / dag|g / dag|g / dag
Katso ruokintataulukko pussin kyljestä. Jos siinä lukee esimerkiksi 150–180 g, kirjoita 165. Voit myös jättää tyhjäksi, niin laskemme arvion.|See the feeding table on the bag. If it says 150–180 g, for example, enter 165. You can also leave it empty and we'll estimate.|Se foderguiden på påsen. Står det till exempel 150–180 g, skriv 165. Du kan också lämna tomt så gör vi en uppskattning.|Se fôringstabellen på posen. Står det for eksempel 150–180 g, skriv 165. Du kan også la feltet stå tomt, så anslår vi mengden.|Se fodringstabellen på posen. Står der for eksempel 150–180 g, så skriv 165. Du kan også lade feltet være tomt, så giver vi et skøn.
Täytä tiedot itse|Enter details yourself|Fyll i själv|Fyll inn selv|Udfyld selv
Energia pakkauksen kyljestä (vapaaehtoinen)|Energy from the bag (optional)|Energi enligt påsen (valfritt)|Energi fra posen (valgfritt)|Energi fra posen (valgfrit)
1 dl ruokaa painaa (vapaaehtoinen)|1 dl of food weighs (optional)|1 dl foder väger (valfritt)|1 dl fôr veier (valgfritt)|1 dl foder vejer (valgfrit)
Täytä, jos mittaat ruoan desilitroina.|Fill in if you measure food in decilitres.|Fyll i om du mäter fodret i deciliter.|Fyll inn hvis du måler fôret i desiliter.|Udfyld, hvis du måler foderet i deciliter.
Käytä samaa kuppia joka kerta.|Use the same cup every time.|Använd samma mått varje gång.|Bruk samme kopp hver gang.|Brug samme mål hver gang.
{0}: kellonaika|{0}: time|{0}: klockslag|{0}: klokkeslett|{0}: tidspunkt
{0}: kuppeja|{0}: cups|{0}: antal mått|{0}: antall kopper|{0}: antal mål
{0}: grammaa|{0}: grams|{0}: gram|{0}: gram|{0}: gram
Vähemmän|Less|Mindre|Mindre|Mindre
Enemmän|More|Mer|Mer|Mere
Kupin paino grammoina (vapaaehtoinen)|Cup weight in grams (optional)|Måttets vikt i gram (valfritt)|Vekten av koppen i gram (valgfritt)|Målets vægt i gram (valgfrit)
Montako kertaa päivässä?|How many times a day?|Hur många gånger om dagen?|Hvor mange ganger om dagen?|Hvor mange gange om dagen?
Miten mittaat ruoan?|How do you measure the food?|Hur mäter du fodret?|Hvordan måler du fôret?|Hvordan måler du foderet?
Mittakupilla|With a cup|Med mått|Med kopp|Med mål
Grammoina|In grams|I gram|I gram|I gram
Muistuta ruoka-aikoina|Remind me at meal times|Påminn vid mattider|Minn meg på mattidene|Påmind ved spisetider
Muistuta klo 19 ottamaan huomisen ruoka sulamaan|Remind me at 7 pm to thaw tomorrow's food|Påminn kl. 19 om att tina morgondagens mat|Minn meg på kl. 19 å tine morgendagens mat|Påmind kl. 19 om at tø morgendagens mad op
Ruokaa päivässä|Food per day|Mat per dag|Mat per dag|Mad pr. dag
Jos jätät tyhjäksi, käytetään tyypillistä arvoa {0} kcal / 100 g.|If left empty, a typical value of {0} kcal / 100 g is used.|Lämnas det tomt används ett typiskt värde, {0} kcal / 100 g.|Hvis feltet er tomt, brukes en typisk verdi på {0} kcal / 100 g.|Hvis feltet er tomt, bruges en typisk værdi på {0} kcal / 100 g.
Tarkista luku ja yksikkö. Arvo näyttää epätavalliselta.|Check the number and unit. The value looks unusual.|Kontrollera siffran och enheten. Värdet ser ovanligt ut.|Sjekk tallet og enheten. Verdien ser uvanlig ut.|Tjek tallet og enheden. Værdien ser usædvanlig ud.
Punnitse yksi kupillinen, niin näet grammat ja milloin ruoka loppuu.|Weigh one cup to see the grams and when the food runs out.|Väg ett mått så ser du gram och när maten tar slut.|Vei én kopp, så ser du gram og når maten tar slutt.|Vej ét mål, så kan du se gram, og hvornår maden slipper op.
Yhteensä {0} g päivässä.|{0} g per day in total.|Totalt {0} g per dag.|Totalt {0} g per dag.|I alt {0} g pr. dag.
Katso pennun määrä ruokapakkauksesta.|Check the food bag for the right amount for young animals.|Se mängden för ungdjur på foderpåsen.|Se mengden for unge dyr på fôrposen.|Se mængden til unge dyr på foderposen.
Pussin ohje on noin {0} g päivässä, eli {1} kuppia.|The bag's guide is about {0} g a day, or {1} cups.|Påsens råd är ungefär {0} g per dag, alltså {1} mått.|Posens råd er omtrent {0} g per dag, altså {1} kopper.|Posens anvisning er cirka {0} g pr. dag, altså {1} mål.
Pussin ohje on noin {0} g päivässä.|The bag's guide is about {0} g a day.|Påsens råd är ungefär {0} g per dag.|Posens råd er omtrent {0} g per dag.|Posens anvisning er cirka {0} g pr. dag.
Sopiva määrä painon mukaan on noin {0} g päivässä, eli {1} kuppia.|A suitable amount for the weight is about {0} g a day, or {1} cups.|Lagom mängd för vikten är ungefär {0} g per dag, alltså {1} mått.|Passende mengde for vekten er omtrent {0} g per dag, altså {1} kopper.|En passende mængde til vægten er cirka {0} g pr. dag, altså {1} mål.
Sopiva määrä painon mukaan on noin {0} g päivässä.|A suitable amount for the weight is about {0} g a day.|Lagom mängd för vikten är ungefär {0} g per dag.|Passende mengde for vekten er omtrent {0} g per dag.|En passende mængde til vægten er cirka {0} g pr. dag.
Pussin ohje on {0} g päivässä. Seuraa painoa ja noudata eläinlääkärin ohjetta.|The bag's guide is {0} g a day. Keep an eye on the weight and follow your vet's advice.|Påsens råd är {0} g per dag. Håll koll på vikten och följ veterinärens råd.|Posens råd er {0} g per dag. Følg med på vekten og følg veterinærens råd.|Posens anvisning er {0} g pr. dag. Hold øje med vægten og følg dyrlægens råd.
Laskettu arvio on {0} g painon ja ruoan energian mukaan. Seuraa painoa ja noudata eläinlääkärin ohjetta.|The estimate is {0} g based on weight and the food's energy. Keep an eye on the weight and follow your vet's advice.|Uppskattningen är {0} g utifrån vikt och fodrets energi. Håll koll på vikten och följ veterinärens råd.|Anslaget er {0} g ut fra vekt og energien i fôret. Følg med på vekten og følg veterinærens råd.|Skønnet er {0} g ud fra vægt og foderets energi. Hold øje med vægten og følg dyrlægens råd.
Pennun tarve muuttuu nopeasti. Katso määrä ruokapakkauksen taulukosta.|A young animal's needs change quickly. See the table on the food bag.|Ungdjurs behov ändras snabbt. Se tabellen på foderpåsen.|Unge dyrs behov endrer seg raskt. Se tabellen på fôrposen.|Unge dyrs behov ændrer sig hurtigt. Se tabellen på foderposen.
Kirjoita kissan nimi ja paino.|Enter your cat's name and weight.|Skriv kattens namn och vikt.|Skriv kattens navn og vekt.|Skriv kattens navn og vægt.
Kirjoita koiran nimi ja paino.|Enter your dog's name and weight.|Skriv hundens namn och vikt.|Skriv hundens navn og vekt.|Skriv hundens navn og vægt.
Kirjoita kissan nimi.|Enter your cat's name.|Skriv kattens namn.|Skriv kattens navn.|Skriv kattens navn.
Kirjoita koiran nimi.|Enter your dog's name.|Skriv hundens namn.|Skriv hundens navn.|Skriv hundens navn.
Tarkista paino: enintään {0} kg.|Check the weight: {0} kg at most.|Kontrollera vikten: högst {0} kg.|Sjekk vekten: høyst {0} kg.|Tjek vægten: højst {0} kg.
Kirjoita kissan paino kiloina.|Enter your cat's weight in kilos.|Skriv kattens vikt i kilo.|Skriv kattens vekt i kilo.|Skriv kattens vægt i kilo.
Kirjoita koiran paino kiloina.|Enter your dog's weight in kilos.|Skriv hundens vikt i kilo.|Skriv hundens vekt i kilo.|Skriv hundens vægt i kilo.
Tarkista pussin ohje: 5–5000 g päivässä.|Check the bag's guide: 5–5000 g a day.|Kontrollera påsens råd: 5–5000 g per dag.|Sjekk posens råd: 5–5000 g per dag.|Tjek posens anvisning: 5–5000 g pr. dag.
Tarkista ruoan energia, tai jätä se tyhjäksi.|Check the food's energy, or leave it empty.|Kontrollera fodrets energi eller lämna tomt.|Sjekk energien i fôret, eller la feltet stå tomt.|Tjek foderets energi, eller lad feltet være tomt.
Tarkista kupin paino, tai jätä se tyhjäksi.|Check the cup weight, or leave it empty.|Kontrollera måttets vikt eller lämna tomt.|Sjekk vekten av koppen, eller la feltet stå tomt.|Tjek målets vægt, eller lad feltet være tomt.
Kirjoita aterioiden kellonajat.|Enter the meal times.|Skriv måltidernas tider.|Skriv tidene for måltidene.|Skriv tiderne for måltiderne.
Tarkista määrä: yhdellä aterialla enintään 5000 g.|Check the amount: 5000 g at most per meal.|Kontrollera mängden: högst 5000 g per måltid.|Sjekk mengden: høyst 5000 g per måltid.|Tjek mængden: højst 5000 g pr. måltid.
Kirjoita, montako grammaa kissa syö.|Enter how many grams your cat eats.|Skriv hur många gram katten äter.|Skriv hvor mange gram katten spiser.|Skriv, hvor mange gram katten spiser.
Kirjoita, montako grammaa koira syö.|Enter how many grams your dog eats.|Skriv hur många gram hunden äter.|Skriv hvor mange gram hunden spiser.|Skriv, hvor mange gram hunden spiser.
Kuka tuli lisää?|Who's new?|Vem är ny?|Hvem er ny?|Hvem er ny?
Kuka syö?|Who's eating?|Vem äter?|Hvem spiser?|Hvem spiser?
Mitä ruokaa?|What food?|Vilken mat?|Hvilken mat?|Hvilken mad?
Paljonko {0} syö?|How much does {0} eat?|Hur mycket äter {0}?|Hvor mye spiser {0}?|Hvor meget spiser {0}?
Vaihe {0} / 3|Step {0} of 3|Steg {0} av 3|Steg {0} av 3|Trin {0} af 3
Nomps muistuttaa ruoasta ja näyttää koko perheelle, onko lemmikki jo syönyt.|Nomps reminds you about meals and shows the whole family whether your pet has eaten.|Nomps påminner om maten och visar hela familjen om djuret redan har ätit.|Nomps minner om maten og viser hele familien om dyret allerede har spist.|Nomps minder om maden og viser hele familien, om dyret allerede har spist.
Sain kutsun perheeltä|I got an invite from my family|Jag har fått en inbjudan|Jeg har fått en invitasjon|Jeg har fået en invitation
Käyttämällä Nompsia hyväksyt käyttöehdot|By using Nomps you accept the terms of use|Genom att använda Nomps godkänner du villkoren|Ved å bruke Nomps godtar du vilkårene|Ved at bruge Nomps accepterer du vilkårene
{0} lisätty|{0} added|{0} är tillagd|{0} er lagt til|{0} er tilføjet
Valmista!|All set!|Klart!|Klart!|Klar!
Muutoksia ei tallennettu, koska jokin tieto puuttui.|Changes weren't saved because something was missing.|Ändringarna sparades inte eftersom något saknades.|Endringene ble ikke lagret fordi noe manglet.|Ændringerne blev ikke gemt, fordi noget manglede.
Muutokset tallennettu|Changes saved|Ändringarna är sparade|Endringene er lagret|Ændringerne er gemt
Lemmikki|Pet|Djur|Dyr|Dyr
Vaihda kuva|Change photo|Byt bild|Bytt bilde|Skift billede
Ateriat|Meals|Måltider|Måltider|Måltider
Varoita, kun ruokaa on alle|Warn me when food is under|Varna när maten räcker mindre än|Varsle når det er mat til under|Advar, når der er mad til under
pv|days|dagar|dager|dage
Lemmikit|Pets|Djur|Dyr|Dyr
{0} päivässä|{0} per day|{0} per dag|{0} per dag|{0} pr. dag
Valinnat koskevat vain tätä puhelinta. Muut valitsevat omansa.|These choices apply only to this phone. Others choose their own.|Valen gäller bara den här telefonen. Andra väljer sina egna.|Valgene gjelder bare denne telefonen. Andre velger sine egne.|Valgene gælder kun denne telefon. Andre vælger deres egne.
Kotinäyttö|Home screen|Hemskärm|Startskjerm|Startskærm
Näet widgetistä suoraan, onko ruoka jo annettu.|The widget shows at a glance whether the food has been given.|Widgeten visar direkt om maten redan är given.|Widgeten viser med en gang om maten allerede er gitt.|Widgeten viser med det samme, om maden allerede er givet.
Näet widgetistä suoraan, onko ruoka jo annettu. Paina kotinäyttöä tai lukitusnäyttöä pitkään, valitse muokkaus ja etsi Nomps.|The widget shows at a glance whether the food has been given. Press and hold your Home Screen or Lock Screen, choose edit and find Nomps.|Widgeten visar direkt om maten redan är given. Håll fingret på hemskärmen eller låsskärmen, välj ändra och leta upp Nomps.|Widgeten viser med en gang om maten allerede er gitt. Hold fingeren på Hjem-skjermen eller låseskjermen, velg rediger og finn Nomps.|Widgeten viser med det samme, om maden allerede er givet. Hold fingeren på hjemmeskærmen eller låseskærmen, vælg rediger, og find Nomps.
Lisää widget|Add widget|Lägg till widget|Legg til widget|Tilføj widget
Tietosi|Your data|Dina uppgifter|Dine opplysninger|Dine oplysninger
Tiedot ovat perheenne puhelimissa ja palvelimella EU:ssa. Kun viimeinen aikuinen poistuu perheestä, ne poistetaan palvelimelta.|Your data is on your family's phones and on a server in the EU. When the last adult leaves the family, it is deleted from the server.|Uppgifterna finns på familjens telefoner och på en server i EU. När den sista vuxna lämnar familjen raderas de från servern.|Opplysningene ligger på familiens telefoner og på en server i EU. Når den siste voksne forlater familien, slettes de fra serveren.|Oplysningerne ligger på familiens telefoner og på en server i EU. Når den sidste voksne forlader familien, slettes de fra serveren.
Lemmikkien tiedot ovat vain tässä puhelimessa.|Your pets' data is only on this phone.|Djurens uppgifter finns bara på den här telefonen.|Dyrenes opplysninger ligger bare på denne telefonen.|Dyrenes oplysninger ligger kun på denne telefon.
Poista kaikki tiedot|Delete all data|Radera alla uppgifter|Slett alle opplysninger|Slet alle oplysninger
Poista lemmikki|Remove pet|Ta bort djuret|Fjern dyret|Fjern dyret
Tallennettu|Saved|Sparat|Lagret|Gemt
Lemmikki oli jo poistettu.|The pet had already been removed.|Djuret var redan borttaget.|Dyret var allerede fjernet.|Dyret var allerede fjernet.
Poistetaanko kaikki tiedot?|Delete all data?|Radera alla uppgifter?|Slette alle opplysninger?|Slet alle oplysninger?
Lemmikkien tiedot, ateriat ja kirjaukset poistuvat tästä puhelimesta. Tätä ei voi perua.|Your pets' details, meals and entries will be deleted from this phone. This can't be undone.|Djurens uppgifter, måltider och markeringar raderas från den här telefonen. Det går inte att ångra.|Dyrenes opplysninger, måltider og registreringer slettes fra denne telefonen. Dette kan ikke angres.|Dyrenes oplysninger, måltider og registreringer slettes fra denne telefon. Det kan ikke fortrydes.
Poistut samalla perheestä. Muut pitävät tietonsa.|You will also leave the family. The others keep their data.|Du lämnar samtidigt familjen. De andra behåller sina uppgifter.|Du forlater samtidig familien. De andre beholder sine opplysninger.|Du forlader samtidig familien. De andre beholder deres oplysninger.
Kuvaa ei voitu lukea.|Couldn't read the photo.|Bilden kunde inte läsas.|Bildet kunne ikke leses.|Billedet kunne ikke læses.
Lemmikkiä ei enää ole.|That pet no longer exists.|Djuret finns inte längre.|Dyret finnes ikke lenger.|Dyret findes ikke længere.
{0} on jo kirjattu|{0} is already logged|{0}: redan markerad|{0}: allerede registrert|{0}: allerede registreret
Tallennettuja tietoja ei voitu lukea.|Couldn't read the saved data.|De sparade uppgifterna kunde inte läsas.|De lagrede opplysningene kunne ikke leses.|De gemte oplysninger kunne ikke læses.
Kieli|Language|Språk|Språk|Sprog
ja|and|och|og|og
{0} on jo tehty|{0} is already done|{0}: redan klart|{0}: allerede gjort|{0}: allerede gjort
{0} tehty|{0} done|{0}: klart|{0}: gjort|{0}: gjort
Poista merkintä|Remove entry|Ta bort markeringen|Fjern registreringen|Fjern registreringen
Muokkaa muistutusta|Edit reminder|Ändra påminnelsen|Rediger påminnelsen|Rediger påmindelsen
Uusi muistutus|New reminder|Ny påminnelse|Ny påminnelse|Ny påmindelse
Mitä?|What?|Vad?|Hva?|Hvad?
Nimi (vapaaehtoinen)|Name (optional)|Namn (valfritt)|Navn (valgfritt)|Navn (valgfrit)
esim. valmisteen nimi|e.g. product name|t.ex. preparatets namn|f.eks. navnet på preparatet|f.eks. præparatets navn
Seuraava|Next|Nästa|Neste|Næste
Kello|Time|Tid|Tid|Tid
Toistuu|Repeats|Upprepas|Gjentas|Gentages
Noudata eläinlääkärin ja pakkauksen ohjetta.|Follow your vet's advice and the instructions on the package.|Följ veterinärens råd och anvisningarna på förpackningen.|Følg rådene fra veterinæren og anvisningen på pakningen.|Følg dyrlægens råd og anvisningen på pakken.
Poista muistutus|Remove reminder|Ta bort påminnelsen|Fjern påminnelsen|Fjern påmindelsen
Muistutus poistettu|Reminder removed|Påminnelsen är borttagen|Påminnelsen er fjernet|Påmindelsen er fjernet
Hoitomuistutukset ovat pois päältä. Saat ne päälle asetuksista.|Care reminders are off. You can turn them on in Settings.|Vårdpåminnelser är av. Du kan slå på dem i inställningarna.|Stellpåminnelser er av. Du kan slå dem på i innstillingene.|Plejepåmindelser er slået fra. Du kan slå dem til i indstillingerne.
Annettu {0}/{1}|Given {0}/{1}|Givet {0}/{1}|Gitt {0}/{1}|Givet {0}/{1}
{0} klo {1}|{0} at {1}|{0} kl. {1}|{0} kl. {1}|{0} kl. {1}
{0} antoi: {1} klo {2}|{0} gave {1} at {2}|{0} gav {1} kl. {2}|{0} ga {1} kl. {2}|{0} gav {1} kl. {2}
{0} perui kirjauksen: {1}|{0} undid an entry: {1}|{0} ångrade markeringen: {1}|{0} angret registreringen: {1}|{0} fortrød registreringen: {1}
{0} merkitsi tehdyksi: {1} klo {2}|{0} marked as done: {1} at {2}|{0} markerade som klart: {1} kl. {2}|{0} markerte som gjort: {1} kl. {2}|{0} markerede som gjort: {1} kl. {2}
lisäannos|an extra portion|en extra portion|en ekstra porsjon|en ekstra portion
`;
  const NAMES = { fi: 'Suomi', en: 'English', sv: 'Svenska', nb: 'Norsk', da: 'Dansk' }, ORDER = ['en', 'sv', 'nb', 'da'];
  /** Puhelimen kielilistan ensimmäinen tuettu kieli. Muille englanti. */
  const pick = langs => langs.map(l => String(l).toLowerCase().split('-')[0]).map(l => l === 'no' || l === 'nn' ? 'nb' : l).find(l => NAMES[l]) || 'en';
  const node = typeof module !== 'undefined' && module.exports;
  let saved = null; if (!node) try { saved = localStorage.getItem('kieli'); } catch { /* ei tallennustilaa */ }
  const LANG = node ? process.env.KIELI || 'fi' : NAMES[saved] ? saved : pick(navigator.languages?.length ? navigator.languages : [navigator.language]);
  const rows = TXT.trim().split('\n').map(l => l.split('|')), col = ORDER.indexOf(LANG) + 1, dict = new Map(col ? rows.map(r => [r[0], r[col]]) : []);
  const T = (key, ...a) => (dict.get(key) ?? key).replace(/\{(\d)\}/g, (m, i) => a[i] ?? m);
  const LOC = { fi: 'fi-FI', en: 'en-GB', sv: 'sv-SE', nb: 'nb-NO', da: 'da-DK' }[LANG], SEP = LANG === 'fi' || LANG === 'da' ? '.' : ':';
  const dayMonth = (d, m, y) => LANG === 'en' || LANG === 'sv' ? `${d}/${m}${y ? `/${y}` : ''}` : `${d}.${m}.${y || ''}`;
  /** Maa, jonka ruoat näytetään ensin: puhelimen alue tai kielen mukaan. Norjassa ja Tanskassa myydään paljolti samoja kuin Ruotsissa. */
  const land = (langs, lang) => { const c = langs.map(l => String(l).split('-').pop().toUpperCase()).find(x => /^(FI|SE|GB|IE|NO|DK)$/.test(x)); return { IE: 'GB', NO: 'SE', DK: 'SE' }[c] || c || { fi: 'FI', en: 'GB' }[lang] || 'SE'; };
  const COUNTRY = node ? 'FI' : land(saved ? [] : navigator.languages?.length ? navigator.languages : [navigator.language], LANG);
  const choose = l => localStorage.setItem('kieli', l);
  const api = { T, LANG, LOC, SEP, NAMES, ORDER, rows, pick, land, COUNTRY, dayMonth, choose };
  if (node) module.exports = api; else root.Kielet = api;
})(typeof self !== 'undefined' ? self : this);
