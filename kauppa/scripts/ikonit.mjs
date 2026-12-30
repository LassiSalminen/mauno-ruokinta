// Piirtää lähdekuvat kansioon assets/: node scripts/ikonit.mjs
import { chromium } from '@playwright/test';
import { mkdir } from 'node:fs/promises';
const PAW = '<ellipse cx="6" cy="9" rx="2.2" ry="3"/><ellipse cx="10" cy="5.5" rx="2.2" ry="3"/><ellipse cx="14.5" cy="5.5" rx="2.2" ry="3"/><ellipse cx="18.5" cy="9" rx="2.2" ry="3"/><path d="M12 11c-3.5 0-6.5 4.5-6.5 7 0 2 1.6 3 3.3 3 1.3 0 2-.7 3.2-.7s1.9.7 3.2.7c1.7 0 3.3-1 3.3-3 0-2.5-3-7-6.5-7z"/>';
// Ruokakuppi, jonka kyljessä on tassu
const bowl = k => `<g transform="translate(${512 - 512 * k} ${512 - 512 * k}) scale(${k})"><ellipse cx="512" cy="400" rx="300" ry="84" fill="#17181a"/><ellipse cx="512" cy="392" rx="236" ry="52" fill="#f2f3ef"/><path d="M212 410 L150 700 Q146 750 200 750 L824 750 Q878 750 874 700 L812 410 A300 84 0 0 1 212 410Z" fill="#17181a"/><g transform="translate(402 508) scale(9.2)" fill="#f4c430">${PAW}</g></g>`;
const svg = (w, body) => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${w}" viewBox="0 0 1024 1024">${body}</svg>`;
const BG = '<rect width="1024" height="1024" fill="#f4c430"/>';
const files = { 'icon-only': [1024, BG + bowl(1)], 'icon-foreground': [1024, bowl(.72)], 'icon-background': [1024, BG],
  splash: [2732, `<rect width="1024" height="1024" fill="#f2f3ef"/><g transform="translate(400 400) scale(.21875)"><rect width="1024" height="1024" rx="230" fill="#f4c430"/>${bowl(1)}</g>`] };
await mkdir('assets', { recursive: true });
const b = await chromium.launch({ executablePath: process.env.CHROME || undefined }), p = await b.newPage();
for (const [n, [w, body]] of Object.entries(files)) { await p.setViewportSize({ width: w, height: w }); await p.setContent(`<body style="margin:0;background:transparent">${svg(w, body)}`); await p.locator('svg').screenshot({ path: `assets/${n}.png`, omitBackground: true }); }
await b.close();
