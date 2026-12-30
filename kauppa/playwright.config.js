const { defineConfig, devices } = require('@playwright/test');
module.exports = defineConfig({ testDir: 'tests', testMatch: '*.spec.js', fullyParallel: true, reporter: 'list',
  use: { actionTimeout: 8000, ...devices['Pixel 7'], baseURL: 'http://localhost:4180/', launchOptions: process.env.CHROME ? { executablePath: process.env.CHROME } : {}, locale: 'fi-FI', timezoneId: 'Europe/Helsinki' },
  webServer: [{ command: 'node serve.mjs 4180', url: 'http://localhost:4180/', reuseExistingServer: !process.env.CI },
    { command: 'npm --prefix palvelin run dev', url: 'http://127.0.0.1:8797/', reuseExistingServer: !process.env.CI, timeout: 90000 }] });
