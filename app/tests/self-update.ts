// Run after build:test, build:windows and scripts/build-installer.ps1 -Trial.
// Install the trial, let it update itself with the real setup program and check
// that it opens again. A loopback server stands in for GitHub.
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { createHash, createSign, generateKeyPairSync } from 'node:crypto';
import { once } from 'node:events';
import { access, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { promisify } from 'node:util';
import { chromium } from '@playwright/test';
import { clearTestFolder, launchNative, testFolder } from './native.ts';
import { action, button, household, setting, top } from './windows/fixtures.ts';

const run = promisify(execFile);
const installer = path.resolve('.test-build/FamilyCalendarTrialSetup.exe');
const app = path.join(process.env.LOCALAPPDATA!, 'Programs', 'Family Calendar Trial');
const exe = path.join(app, 'Family Calendar.exe');
const silent = ['/VERYSILENT', '/SUPPRESSMSGBOXES', '/NORESTART'];
const exists = (file: string) =>
  access(file).then(
    () => true,
    () => false,
  );
const until = async (what: string, check: () => Promise<boolean>) => {
  const deadline = Date.now() + 60_000;
  while (!(await check())) {
    if (Date.now() > deadline) throw Error('Timed out: ' + what);
    await delay(250);
  }
};

assert.ok(!(await exists(app)), 'Remove the earlier trial first: ' + app);
const folder = await testFolder();
const env = { ...process.env, FAMILY_CALENDAR_TEST_DATA: folder };
const program = await readFile(installer);
const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const payload = Buffer.from(
  JSON.stringify({
    version: '99.1.0.0',
    name: '99.1.0',
    size: program.length,
    sha256: createHash('sha256').update(program).digest('hex').toUpperCase(),
  }),
);
const manifest = JSON.stringify({
  payload: payload.toString('base64'),
  signature: createSign('sha256').update(payload).sign(privateKey).toString('base64'),
});
const site = createServer((req, res) => {
  if (req.url?.endsWith('/latest/download/update.json')) res.end(manifest);
  else if (req.url?.endsWith('/download/v99.1.0/FamilyCalendarSetup.exe')) res.end(program);
  else res.writeHead(404).end();
});
site.listen(0, '127.0.0.1');
await once(site, 'listening');
let first: Awaited<ReturnType<typeof launchNative>> | undefined;
try {
  const { n, e } = publicKey.export({ format: 'jwk' });
  const text = (value: string) => Buffer.from(value, 'base64url').toString('base64');
  await mkdir(folder, { recursive: true });
  await writeFile(path.join(folder, 'google-test.port'), String((site.address() as AddressInfo).port));
  await writeFile(
    path.join(folder, 'update-test.key'),
    `<RSAKeyValue><Modulus>${text(n!)}</Modulus><Exponent>${text(e!)}</Exponent></RSAKeyValue>`,
  );
  await writeFile(path.join(folder, 'update-test.run'), '');
  await run(installer, [...silent, '/TASKS=regular'], { env });
  // The update has to put this file back.
  const marker = path.join(app, 'Read me.txt');
  await rm(marker);

  first = await launchNative(folder, true, exe);
  const exited = once(first.child, 'exit');
  await household(first.page);
  await button(first.page, 'Settings').click();
  await setting(first.page, 'Updates');
  await action(first.page, 'Check for updates').click();
  await top(first.page).getByText('Version 99.1.0 is ready').waitFor();
  const port = path.join(folder, 'WebView', 'EBWebView', 'DevToolsActivePort');
  const before = await readFile(port, 'utf8');
  await action(first.page, 'Update now').click();
  await Promise.race([
    exited,
    delay(60_000, undefined, { ref: false }).then(() =>
      Promise.reject(Error('The old window stayed open.')),
    ),
  ]);
  console.log('Setup closed the display.');
  await until('the program was replaced', () => exists(marker));
  await until('the display opened again', async () => {
    const now = await readFile(port, 'utf8').catch(() => '');
    return !!now && now !== before;
  });
  const [number] = (await readFile(port, 'utf8')).split(/\r?\n/);
  const browser = await chromium.connectOverCDP('http://127.0.0.1:' + number);
  let page = browser.contexts()[0].pages()[0];
  await until('the dashboard loaded', async () => {
    page = browser.contexts()[0].pages()[0] ?? page;
    return !!page && (await page.locator('.home-heading').count()) > 0;
  });
  assert.match(await page.locator('.home-heading').innerText(), /Our household/);
  console.log('The updated display opened again with its household.');
  await browser.close();
} finally {
  await first?.close();
  const uninstall = path.join(app, 'unins000.exe');
  if (await exists(uninstall)) await run(uninstall, silent, { env });
  await until('the trial was removed', async () => !(await exists(exe)));
  site.closeAllConnections();
  site.close();
  await clearTestFolder(folder);
}
