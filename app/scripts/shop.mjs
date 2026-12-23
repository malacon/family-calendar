import { createHash } from 'node:crypto';
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';

export async function writeShop() {
  const out = 'build/shop/';
  await mkdir(out, { recursive: true });
  const hash = createHash('sha256');
  for (const from of [
    'shop/index.html',
    'shop/shop.webmanifest',
    'shop/config.json',
    'assets/phone-192.png',
    'assets/phone-512.png',
    'assets/icon.svg',
    'build/shop.js',
    'build/shop.css',
  ]) {
    await copyFile(from, out + from.split('/').at(-1));
    hash.update(await readFile(from));
  }
  await writeFile(
    out + 'notices.txt',
    [
      'Preact',
      await readFile('node_modules/preact/LICENSE', 'utf8'),
      'Valibot',
      await readFile('node_modules/valibot/LICENSE.md', 'utf8'),
    ].join('\n\n'),
  );
  const worker = await readFile('shop/worker.js', 'utf8');
  hash.update(worker);
  await writeFile(out + 'worker.js', worker.replace('SHOP_VERSION', hash.digest('hex')));
}
