import { generateKeyPairSync } from 'node:crypto';
import { defineConfig, devices } from '@playwright/test';

// The tests stand in for Google (tests/google.spec.mjs) and sign with a key made for this run; the private copy of the site
// gets the public half (tests/server.mjs). The workers read this file again and keep the key of the first time.
if (!process.env.TEST_GOOGLE_KEY) {
  const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  process.env.TEST_GOOGLE_KEY = JSON.stringify(privateKey.export({ format: 'jwk' }));
}

const port = Number(process.env.TEST_PORT) || 8799; // TEST_PORT: to run two copies side by side
export default defineConfig({
  testDir: '.',
  timeout: 60_000,
  expect: { timeout: 15_000 },
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: 2,
  reporter: process.env.CI ? [['github'], ['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: `https://localhost:${port}`,
    ignoreHTTPSErrors: true, // the private copy makes its own certificate
    serviceWorkers: 'block', // otherwise pages could come from the offline cache
    trace: process.env.CI ? 'on-first-retry' : 'retain-on-failure', // recording every test costs a lot of time: a test that failed is recorded when it is tried again
  },
  projects: [
    { name: 'chrome', use: { ...devices['Desktop Chrome'] } },
    // Safari's engine, as on iPhones and Macs.
    { name: 'safari', use: { ...devices['Desktop Safari'] }, testIgnore: /phone\.spec/ },
  ],
  webServer: {
    command: `node server.mjs ${port}`,
    url: `https://localhost:${port}/`,
    ignoreHTTPSErrors: true,
    timeout: 90_000,
    gracefulShutdown: { signal: 'SIGTERM', timeout: 5_000 },
  },
});
