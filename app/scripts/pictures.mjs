import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { chromium } from '@playwright/test';
import { guidePictures } from './guide.mjs';

// The app ships small WebP copies of the sample photos and guide screenshots.
// Edge makes them. Keep the originals, which the tests and README also use.
const browser = await chromium.launch({ channel: 'msedge' });
try {
  const page = await browser.newPage();
  async function shrink(source, type, target, quality) {
    const original = await readFile(source);
    const url = 'data:' + type + ';base64,' + original.toString('base64');
    const small = await page.evaluate(
      async ([url, quality]) => {
        const picture = await createImageBitmap(await (await fetch(url)).blob());
        const canvas = document.createElement('canvas');
        canvas.width = picture.width;
        canvas.height = picture.height;
        canvas.getContext('2d').drawImage(picture, 0, 0);
        return canvas.toDataURL('image/webp', quality).split(',')[1];
      },
      [url, quality],
    );
    const bytes = Buffer.from(small, 'base64');
    if (bytes.toString('latin1', 8, 12) !== 'WEBP') throw Error('Could not convert ' + source);
    await writeFile(target, bytes);
    console.log(target, original.length, '→', bytes.length);
  }
  for (const file of await readdir('assets')) {
    if (file.endsWith('.jpg'))
      await shrink('assets/' + file, 'image/jpeg', 'assets/' + file.replace(/jpg$/, 'webp'), 0.75);
  }
  await mkdir('screenshots/guide', { recursive: true });
  // Text needs a higher quality than a photo.
  for (const name of guidePictures)
    await shrink(`screenshots/${name}.png`, 'image/png', `screenshots/guide/${name}.webp`, 0.9);
} finally {
  await browser.close();
}
