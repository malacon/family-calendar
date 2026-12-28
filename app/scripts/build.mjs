import { build, context } from 'esbuild';
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { gunzipSync } from 'node:zlib';
import { createRequire } from 'node:module';
import { writeGuide } from './guide.mjs';
import { writeShop } from './shop.mjs';

async function prepareReader() {
  const fromOCR = createRequire(import.meta.resolve('tesseract-wasm'));
  const apache = fromOCR.resolve('comlink/LICENSE');
  const model = await readFile('node_modules/@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz');
  await writeFile('build/eng.traineddata', gunzipSync(model));
  await writeFile(
    'build/OCR.txt',
    [
      'tesseract-wasm 0.11.0 · https://github.com/robertknight/tesseract-wasm',
      await readFile('node_modules/tesseract-wasm/LICENSE.md', 'utf8'),
      'Tesseract OCR · https://github.com/tesseract-ocr/tesseract',
      'English trained data · https://github.com/tesseract-ocr/tessdata_fast',
      'Comlink · https://github.com/GoogleChromeLabs/comlink',
      await readFile(apache, 'utf8'),
    ].join('\n\n'),
  );
}

const watch = process.argv.includes('--watch');
const config = {
  entryPoints: ['src/dashboard.tsx', 'src/phone.tsx', 'src/shop.tsx'],
  bundle: true,
  format: 'iife',
  target: 'edge110',
  outdir: 'build',
  minify: !watch,
  sourcemap: watch ? 'inline' : false,
  logLevel: 'info',
  legalComments: 'eof',
  plugins: [
    {
      // The library also carries the engine that runs inside its worker. Both
      // pages only use its client. Mark the engine so esbuild can leave it out.
      name: 'reader-client',
      setup(builder) {
        builder.onLoad({ filter: /tesseract-wasm[\\/]dist[\\/]lib\.js$/ }, async ({ path }) => {
          const source = await readFile(path, 'utf8');
          const engine = 'var Module = (() => {';
          if (!source.includes(engine)) throw Error('Check the tesseract-wasm engine in build.mjs.');
          return { contents: source.replace(engine, 'var Module = /* @__PURE__ */ (() => {') };
        });
      },
    },
    {
      name: 'phone-shell',
      setup(builder) {
        builder.onEnd(async (result) => {
          if (result.errors.length) return;
          await Promise.all([prepareReader(), writeGuide(), writeShop()]);
          const hash = createHash('sha256');
          for (const file of [
            'build/phone.js',
            'build/phone.css',
            'phone.html',
            'assets/icon.svg',
            'companion.webmanifest',
            'assets/phone-192.png',
            'assets/phone-512.png',
            'phone-worker.js',
          ]) {
            hash.update(await readFile(file));
          }
          const worker = await readFile('phone-worker.js', 'utf8');
          await writeFile('build/phone-worker.js', worker.replace('BUILD_ID', hash.digest('hex')));
        });
      },
    },
  ],
};
if (watch) {
  const dev = await context(config);
  await dev.watch();
} else {
  await build(config);
}
