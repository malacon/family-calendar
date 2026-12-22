import { build, context } from 'esbuild';

const watch = process.argv.includes('--watch');
const config = {
  entryPoints: ['src/dashboard.tsx'],
  bundle: true,
  format: 'iife',
  target: 'edge110',
  outdir: 'build',
  minify: !watch,
  sourcemap: watch ? 'inline' : false,
  logLevel: 'info',
  legalComments: 'eof',
};
if (watch) {
  const dev = await context(config);
  await dev.watch();
} else {
  await build(config);
}
