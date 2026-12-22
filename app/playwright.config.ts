import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests/windows',
  timeout: 60_000,
  expect: { timeout: 7000 },
  workers: 1,
  reporter: 'list',
  retries: 0,
  outputDir: './test-results',
  forbidOnly: true,
});
