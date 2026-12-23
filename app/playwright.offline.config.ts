import { defineConfig } from '@playwright/test';
export default defineConfig({
  testDir: './tests/offline',
  workers: 1,
  reporter: 'list',
  timeout: 330000,
  expect: { timeout: 10000 },
  outputDir: '.cache/offline-results',
  retries: 0,
  forbidOnly: true,
});
