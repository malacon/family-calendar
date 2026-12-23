// Run after changing assets/icon.svg to refresh home-screen icons.
// Use the same browser already used by the companion tests.
import { chromium } from '@playwright/test';
import { readFile } from 'node:fs/promises';

const svg = await readFile('assets/icon.svg', 'base64');
const browser = await chromium.launch({ channel: 'msedge' });
try {
  const page = await browser.newPage();
  await page.setContent(
    '<style>body{margin:0}img{display:block;width:100%}</style><img src="data:image/svg+xml;base64,' +
      svg +
      '" alt="">',
  );
  for (const size of [192, 512]) {
    await page.setViewportSize({ width: size, height: size });
    await page
      .locator('img')
      .screenshot({ path: 'assets/phone-' + size + '.png', omitBackground: true });
  }
} finally {
  await browser.close();
}
