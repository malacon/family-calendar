import { createHash, createSign, generateKeyPairSync, type KeyObject } from 'node:crypto';
import { access, readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { Page } from '@playwright/test';
import type { GoogleExample } from '../google.ts';
import { test, offerPairing, pair } from './phones.ts';
import { action, button, expect, household, nav, setting, top } from './fixtures.ts';

const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const project = 'github.com/malacon/family-calendar/releases/';
const files = 'release-assets.githubusercontent.com/';

function signed(description: object, key: KeyObject = privateKey) {
  const payload = Buffer.from(JSON.stringify(description));
  return JSON.stringify({
    payload: payload.toString('base64'),
    signature: createSign('sha256').update(payload).sign(key).toString('base64'),
  });
}
function publish(google: GoogleExample, change: object = {}, key?: KeyObject) {
  const installer = 'pretend installer';
  const description = {
    version: '99.1.0.0',
    name: '99.1.0-preview.2',
    size: installer.length,
    sha256: createHash('sha256').update(installer).digest('hex').toUpperCase(),
    ...change,
  };
  // GitHub answers with a redirect to its file storage.
  google.links[project + 'latest/download/update.json'] = { location: 'https://' + files + 'one' };
  google.links[files + 'one'] = { text: signed(description, key) };
  google.links[project + `download/v${description.name}/FamilyCalendarSetup.exe`] = {
    location: 'https://' + files + 'two',
  };
  google.links[files + 'two'] = { text: installer };
}
async function installed(folder: string) {
  const { n, e } = publicKey.export({ format: 'jwk' });
  const text = (value: string) => Buffer.from(value, 'base64url').toString('base64');
  await writeFile(
    path.join(folder, 'update-test.key'),
    `<RSAKeyValue><Modulus>${text(n!)}</Modulus><Exponent>${text(e!)}</Exponent></RSAKeyValue>`,
  );
  await writeFile(path.join(folder, 'update-test.installed'), '');
}
const started = (folder: string) =>
  readFile(path.join(folder, 'update-test.started'), 'utf8').catch(() => '');
const setup = (folder: string) => path.join(folder, 'Updates', 'FamilyCalendarSetup.exe');
// Jump ahead. Effects also wait for a simulated animation frame.
async function pass(p: Page, time: string) {
  await p.clock.runFor(200);
  await p.clock.fastForward(time);
  await p.clock.runFor(200);
}
async function openUpdates(p: Page) {
  await button(p, 'Settings').click();
  await setting(p, 'Updates');
  await expect(top(p)).toHaveAccessibleName('Updates');
}

test('a copy without the setup program never contacts GitHub', async ({ calendar, google }) => {
  const p = calendar.page;
  publish(google);
  await openUpdates(p);
  await expect(top(p)).toContainText('can’t update itself');
  await expect(action(p, 'Check for updates')).toHaveCount(0);
  await p.evaluate(() =>
    (window as any).chrome.webview.postMessage({ id: 990001, action: 'updates', key: 'auto' }),
  );
  await expect(action(p, 'Close')).toBeVisible();
  expect(google.requests).toEqual([]);
});

test('automatic updates default on and can be turned off and back on in Settings', async ({
  calendar,
  folder,
}) => {
  await installed(folder);
  let p = await calendar.restart();
  await openUpdates(p);
  const automatic = () => top(p).getByRole('checkbox', { name: 'Update automatically' });
  await expect(automatic()).toBeChecked();
  await automatic().uncheck();
  await expect(top(p)).toContainText('Automatic updates are off');
  await action(p, 'Close').click();
  await expect(top(p)).not.toContainText('New versions install overnight');
  await setting(p, 'Updates');
  await automatic().check();
  await expect(automatic()).toBeEnabled();
  p = await calendar.restart();
  await openUpdates(p);
  await expect(automatic()).toBeChecked();
  await expect(top(p)).toContainText('once a day');
});

test('a signed update downloads, waits for night and an unused display, and survives a restart', async ({
  calendar,
  folder,
  google,
}) => {
  publish(google);
  await installed(folder);
  let p = await calendar.restart();
  await p.clock.install({ time: new Date('2027-01-11T21:00:00') });
  await p.reload();
  await p.getByRole('navigation').waitFor();
  await openUpdates(p);
  await expect(action(p, 'Check for updates')).toBeVisible();
  await p.clock.runFor(3 * 60_000);
  await expect(top(p)).toContainText('Version 99.1.0-preview.2 is ready');
  expect(await readFile(setup(folder), 'utf8')).toBe('pretend installer');
  await action(p, 'Close').click();
  await action(p, 'Close').click();
  // The evening is too early, even on an unused display.
  await pass(p, '02:00:00');
  await expect(p.getByRole('dialog', { name: 'Idle slideshow' })).toBeVisible();
  await pass(p, '00:30:00');
  expect(await started(folder)).toBe('');
  await button(p, 'Return to dashboard').click();
  // An open window keeps it waiting at night.
  await button(p, 'Settings').click();
  await pass(p, '03:00:00');
  await pass(p, '00:15:00');
  expect(await started(folder)).toBe('');
  await action(p, 'Close').click();
  await pass(p, '00:08:00');
  await expect(p.getByRole('dialog', { name: 'Idle slideshow' })).toBeVisible();
  expect(await started(folder)).toBe('');
  // The slideshow means nobody is using the display.
  await pass(p, '00:04:00');
  await expect.poll(() => started(folder)).toContain('/VERYSILENT');
  expect(await started(folder)).toContain('/REOPEN=1');
  // One day, one check.
  expect(google.requests.filter((r) => r.url.href.endsWith('update.json'))).toHaveLength(1);
  p = await calendar.restart();
  await openUpdates(p);
  await expect(action(p, 'Update now')).toBeVisible();
});

test('an unsigned, altered, older or mislabeled update is refused', async ({
  calendar,
  folder,
  google,
}) => {
  await installed(folder);
  const p = await calendar.restart();
  await openUpdates(p);
  const other = generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey;
  const check = async (message: string) => {
    await action(p, 'Check for updates').click();
    await expect(top(p)).toContainText(message);
    await expect(action(p, 'Check for updates')).toBeEnabled();
    await expect(access(setup(folder))).rejects.toThrow();
  };
  google.links[project + 'latest/download/update.json'] = { status: 404 };
  await check('This is the latest version.'); // Nothing published yet.
  publish(google, {}, other);
  await check('not signed by Family Calendar');
  publish(google, { sha256: 'A'.repeat(64) });
  await check('incomplete');
  publish(google, { size: 5 });
  await check('larger than expected');
  publish(google, { name: '../../evil' });
  await check('not signed by Family Calendar');
  publish(google);
  google.links[files + 'two'] = { location: 'https://files.example.test/two' };
  await check('unexpected address');
  publish(google, { version: '0.0.9.0', name: '0.0.9' });
  await check('This is the latest version.');
  expect(google.requests.some((r) => r.url.host === 'files.example.test')).toBe(false);
});

test('a downloaded update that changed on disk is never started, and turning updates off stops checks', async ({
  calendar,
  folder,
  google,
}) => {
  publish(google);
  await installed(folder);
  let p = await calendar.restart();
  await openUpdates(p);
  await action(p, 'Check for updates').click();
  await expect(action(p, 'Update now')).toBeVisible();
  await writeFile(setup(folder), 'something else  .');
  await action(p, 'Update now').click();
  await expect(top(p).getByRole('alert')).toContainText('changed, so it was not installed');
  expect(await started(folder)).toBe('');
  await top(p).getByRole('checkbox', { name: 'Update automatically' }).uncheck();
  await expect(top(p).getByRole('checkbox', { name: 'Update automatically' })).toBeEnabled();
  const before = google.requests.length;
  // Forget the earlier check so only the switch prevents another.
  await calendar.restart();
  const file = path.join(folder, 'Updates', 'state.json');
  await writeFile(
    file + '.new',
    JSON.stringify({ ...JSON.parse(await readFile(file, 'utf8')), check: null }),
  );
  await rename(file + '.new', file);
  p = await calendar.restart();
  await openUpdates(p);
  await expect(top(p).getByRole('checkbox', { name: 'Update automatically' })).not.toBeChecked();
  await p.evaluate(() =>
    (window as any).chrome.webview.postMessage({ id: 990002, action: 'updates', key: 'auto' }),
  );
  await action(p, 'Close').click();
  await expect(top(p)).toHaveAccessibleName('Settings');
  expect(google.requests.length).toBe(before);
});

test('phone sharing continues for paired devices after an update, without offering to pair', async ({
  calendar,
  folder,
  google,
  phone,
}) => {
  publish(google);
  await installed(folder);
  let p = await calendar.restart();
  await household(p);
  const address = await offerPairing(p);
  await pair(p, phone, address);
  await expect(phone.getByRole('heading', { name: 'Groceries' })).toBeVisible();
  await action(p, 'Close').click();
  await setting(p, 'Updates');
  await action(p, 'Check for updates').click();
  await expect(top(p)).toContainText('Phone sharing pauses');
  await action(p, 'Update now').click();
  await expect(top(p)).toContainText('Installing');
  p = await calendar.restart();
  await nav(p, 'Home');
  await button(p, 'Settings').click();
  await expect
    .poll(async () => {
      await setting(p, 'Phone companion');
      const text = await top(p).innerText();
      await action(p, 'Close').click();
      return text;
    })
    .toContain('Stop sharing');
  await setting(p, 'Phone companion');
  await expect(action(p, 'Pair another device')).toBeVisible();
  // An ordinary restart leaves sharing off, as before.
  p = await calendar.restart();
  await button(p, 'Settings').click();
  await setting(p, 'Phone companion');
  await expect(action(p, 'Start sharing')).toBeVisible();
});
