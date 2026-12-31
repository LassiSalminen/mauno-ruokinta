// Julkaisee perhejaon palvelimen Lassin Cloudflareen. Ensimmäisellä kerralla luo myös tietokannan (EU).
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
// Oma kopio asetuksista, jotta git pull ei jää kiinni tietokannan tunnukseen.
const conf = 'wrangler.oma.jsonc', ZERO = '00000000-0000-0000-0000-000000000000';
writeFileSync(conf, readFileSync('wrangler.jsonc', 'utf8'));
const wr = (args, quiet) => { const r = spawnSync('npx', ['wrangler', ...args, '-c', conf], { shell: true, encoding: 'utf8', stdio: quiet ? 'pipe' : 'inherit' }); if (r.status !== 0) { console.error(r.stdout || '', r.stderr || '', `\nKeskeytyi: wrangler ${args.join(' ')}`); process.exit(1); } return r.stdout; };
const find = () => { const out = wr(['d1', 'list', '--json'], true); return JSON.parse(out.slice(out.indexOf('['))).find(d => d.name === 'mauno-db')?.uuid; };
let id = find();
if (!id) { wr(['d1', 'create', 'mauno-db', '--jurisdiction', 'eu'], true); id = find(); }
if (!id) { console.error('Tietokantaa ei löytynyt luonnin jälkeen.'); process.exit(1); }
writeFileSync(conf, readFileSync(conf, 'utf8').replace(ZERO, id));
wr(['d1', 'migrations', 'apply', 'mauno-db', '--remote']);
wr(['deploy']);
console.log('\nValmis: https://nomps.concentricapp.com/tietosuoja');
