import { execFile } from 'node:child_process';
import { cp, writeFile, readFile } from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';
import { test, expect } from './fixtures.ts';

test('only the static app and a blank public configuration can enter the Family lists ZIP', async ({
  folder,
}) => {
  const source = path.join(folder, 'web');
  const archive = path.join(folder, 'lists.zip');
  await cp('build/shop', source, { recursive: true });
  await writeFile(path.join(source, 'private-client.json'), 'private-sample-file');
  const pack = () =>
    promisify(execFile)(
      'powershell.exe',
      [
        '-NoProfile',
        '-ExecutionPolicy',
        'RemoteSigned',
        '-File',
        'scripts/package-lists.ps1',
        '-Source',
        source,
        '-Archive',
        archive,
      ],
      { windowsHide: true },
    );
  await pack();
  const good = await readFile(archive);
  expect(good.includes(Buffer.from('private-client.json'))).toBe(false);
  for (const name of ['worker.js', 'index.html', 'notices.txt', 'config.json', 'shop.webmanifest'])
    expect(good.includes(Buffer.from(name)), name).toBe(true);
  await writeFile(
    path.join(source, 'config.json'),
    JSON.stringify({ clientId: '', apiKey: '', client_secret: 'private' }),
  );
  await expect(pack()).rejects.toThrow('blank public settings');
  expect(await readFile(archive)).toEqual(good);
  const notices = await readFile(path.join(source, 'notices.txt'), 'utf8');
  expect(notices).toContain('Preact');
  expect(notices).toContain('Valibot');
});
