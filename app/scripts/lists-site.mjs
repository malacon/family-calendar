// Prepare the static files for the shared Family lists address. Run after
// `pnpm build`, then deploy from lists-site with `wrangler deploy`.
import { copyFile, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';

const out = (process.argv[3] ?? 'build/lists-site') + '/';
const project = JSON.parse(await readFile(process.argv[2] ?? 'lists-project.json', 'utf8'));
const { clientId, apiKey } = project;
// Every visitor can read this file. Refuse anything except the two public values.
if (
  Object.keys(project).some((key) => key !== 'clientId' && key !== 'apiKey') ||
  !/^\d{3,30}-[a-zA-Z0-9_-]{1,160}\.apps\.googleusercontent\.com$/.test(clientId) ||
  !/^AIza[a-zA-Z0-9_-]{35}$/.test(apiKey)
)
  throw Error('lists-project.json must hold only a Web clientId and a restricted Picker apiKey.');

await rm(out, { recursive: true, force: true });
await mkdir(out, { recursive: true });
for (const name of await readdir('build/shop'))
  if (name !== 'config.json') await copyFile('build/shop/' + name, out + name);
await copyFile('lists-site/_headers', out + '_headers');
await writeFile(out + 'config.json', JSON.stringify({ clientId, apiKey }));
console.log('Family lists is ready in ' + out);
