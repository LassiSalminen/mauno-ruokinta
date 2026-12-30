// Kaupan latausavain: node scripts/avain.mjs [kansio] [--github]. Aja omalla koneella, ei pilvessä. Vaatii openssl:n (tulee Gitin mukana), --github myös gh:n.
// Avain ja salasana jäävät kansioon, josta ne pitää varmuuskopioida. Niitä ei saa lähettää kenellekään eikä viedä GitHubin tiedostoihin.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
const args = process.argv.slice(2), github = args.includes('--github'), dir = args.find(a => !a.startsWith('--')) || join(homedir(), 'Nomps-avain'), key = join(dir, 'nomps.p12'), pwFile = join(dir, 'salasana.txt');
const win = 'C:/Program Files/Git/usr/bin/openssl.exe', ssl = process.platform === 'win32' && existsSync(win) ? win : 'openssl';
if (existsSync(key)) console.log('Avain on jo olemassa, sitä ei tehdä uudelleen:', key);
else {
  mkdirSync(dir, { recursive: true }); const pw = randomBytes(24).toString('hex'), t = mkdtempSync(join(tmpdir(), 'nomps-'));
  try {
    execFileSync(ssl, ['req', '-x509', '-newkey', 'rsa:4096', '-sha256', '-days', '12000', '-noenc', '-subj', '/CN=Nomps', '-keyout', join(t, 'k.pem'), '-out', join(t, 'c.pem')], { stdio: 'pipe' });
    writeFileSync(pwFile, pw, { mode: 0o600 }); execFileSync(ssl, ['pkcs12', '-export', '-name', 'nomps', '-inkey', join(t, 'k.pem'), '-in', join(t, 'c.pem'), '-out', key, '-passout', `file:${pwFile}`], { stdio: 'pipe' });
  } finally { rmSync(t, { recursive: true, force: true }); }
  console.log('Avain tehty:', dir, '\nVarmuuskopioi kansio esimerkiksi muistitikulle.');
}
if (github) {
  const set = (n, input) => execFileSync('gh', ['secret', 'set', n, '--repo', 'LassiSalminen/mauno-ruokinta'], { input, stdio: ['pipe', 'inherit', 'inherit'] });
  set('NOMPS_AVAIN', readFileSync(key).toString('base64')); set('NOMPS_SALASANA', readFileSync(pwFile, 'utf8')); console.log('Avain viety GitHubin salaisuuksiin.');
}
