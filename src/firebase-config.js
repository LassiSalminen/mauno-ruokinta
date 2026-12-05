/* Firebasen web-config. Nämä arvot EIVÄT ole salaisuuksia (ne näkyvät joka tapauksessa selaimelle);
 * pääsy dataan rajataan Firestoren security rulesilla (firestore.rules).
 *
 * Täytä arvot: Firebase-konsoli → Project settings → General → Your apps → Web app → SDK setup and configuration → Config.
 * Niin kauan kuin apiKey on tyhjä, sovellus toimii pelkässä paikallisessa tilassa (localStorage).
 */
window.FIREBASE_CONFIG = {
  apiKey: 'AIzaSyDZUFxPXMc_6G9zOYWW-kWCf4CcKURhn9U',
  authDomain: 'mauno-ruokinta-5611e.firebaseapp.com',
  projectId: 'mauno-ruokinta-5611e',
  storageBucket: 'mauno-ruokinta-5611e.firebasestorage.app',
  messagingSenderId: '361512013019',
  appId: '1:361512013019:web:8b3ee52952bc845a3210fe',
};

/* Web push -avain: Firebase-konsoli → Project settings → Cloud Messaging → Web Push certificates → Key pair. */
window.FIREBASE_VAPID_KEY = 'BLYV4_wjvcU7V4lj8sBTasRRJC4Q8_UNgtc27reaEI2nolh4-ZF50om6xd2L3mDuG52fYKS--Qi0a7w8f-Smg2k';

/* Kotitalous, jonka alle kaikki data tallennetaan (households/<id>/...). */
window.MAUNO_HOUSEHOLD = 'mauno';

/* Omistaja voi luoda kotitalouden ja lisätä jäseniä sovelluksesta. Sama osoite on firestore.rules-tiedostossa. */
window.MAUNO_OWNER = 'lassi.salminen3@gmail.com';
