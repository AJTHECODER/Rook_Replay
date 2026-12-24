import { defineConfig, devices } from '@playwright/test';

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
    trace: 'retain-on-failure',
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
