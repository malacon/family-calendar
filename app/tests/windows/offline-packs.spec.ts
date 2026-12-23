import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdir, copyFile, writeFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { test, expect } from './fixtures.ts';

test('a local pack must be complete and authentic before any engine is extracted', async ({
  folder,
}) => {
  const source = path.join(folder, 'Offline tools');
  const downloads = path.join(source, 'Downloads');
  const scripts = path.join(folder, 'scripts');
  await mkdir(downloads, { recursive: true });
  await mkdir(scripts);
  const setup = path.join(scripts, 'setup-offline.ps1');
  await copyFile('scripts/setup-offline.ps1', setup);
  const prepare = () =>
    promisify(execFile)(
      'powershell.exe',
      [
        '-NoProfile',
        '-ExecutionPolicy',
        'RemoteSigned',
        '-File',
        setup,
        '-TestTools',
        '-Pack',
        'Voice',
        '-Source',
        source,
      ],
      { windowsHide: true, timeout: 16000 },
    );
  await expect(prepare()).rejects.toThrow(/missing local pack file/i);
  await writeFile(path.join(downloads, 'whisper-v1.9.2.zip'), 'this is not an engine');
  await expect(prepare()).rejects.toThrow(/verification failed/i);
  const out = path.join(folder, '.cache', 'offline-tools');
  expect(await readdir(path.join(out, 'Downloads'))).toEqual([]);
  expect(await readdir(path.join(out, 'whisper-v1.9.2'))).toEqual([]);
});
