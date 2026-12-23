import { chromium, type Page } from '@playwright/test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFile, cp, mkdir, mkdtemp, readFile, realpath, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseCalendar, type Dashboard } from '../src/domain/model.ts';
import { clearTestFolder, launchNative, testFolder } from './native.ts';
import { action, button, expect, nav, top } from './windows/fixtures.ts';
import { browseAtHome, companion, startAtHome } from './home.ts';
import { pair } from './windows/phones.ts';

// Run explicitly from app/. Only the test build accepts temporary data paths.
// Never launch a supplied installation or a binary from a release archive.
const revision = '00d3e428c3e977557ba7c4d712aebdd915a33e2a';
const cache = await realpath('.cache');
const source = await mkdtemp(path.join(cache, 'upgrade-'));
const legacy = path.join(source, '.test-build', 'Family Calendar.exe');
const backup = (dir: string) => path.join(dir, 'transfer.familycalendar');
const household = (dir: string) => path.join(dir, 'Data', 'family.json');
const image = (dir: string, id: string) => path.join(dir, 'Data', 'Pictures', id + '.jpg');
const pictures = new Map<string, Buffer>();

async function buildPreviousDisplay() {
  execFileSync('git', [
    '-C',
    '..',
    'archive',
    '--format=tar',
    '--output=' + path.join(source, 'previous.tar'),
    revision + ':app',
    'scripts',
    'src',
    'assets',
    'windows',
    'index.html',
    'package.json',
  ]);
  execFileSync('tar.exe', ['-xf', 'previous.tar'], { cwd: source });
  // Reuse current dependencies from app/node_modules and the same verified SDK.
  const sdk = 'Microsoft.Web.WebView2.1.0.4402.50.nupkg';
  for (const dependency of ['node_modules/preact', 'node_modules/valibot']) {
    await cp(await realpath(dependency), path.join(source, dependency), { recursive: true });
  }
  await mkdir(path.join(source, '.cache'));
  await copyFile(path.join(cache, sdk), path.join(source, '.cache', sdk));
  execFileSync(
    'powershell.exe',
    [
      '-NoProfile',
      '-NonInteractive',
      '-ExecutionPolicy',
      'RemoteSigned',
      '-File',
      'scripts/build-windows.ps1',
      '-TestBuild',
    ],
    { cwd: source, stdio: 'inherit', windowsHide: true },
  );
}

async function withDisplay(dir: string, run: (page: Page) => Promise<void>, binary?: string) {
  const display = await launchNative(dir, true, binary);
  try {
    await run(display.page);
    assert.deepEqual(display.errors, []);
  } finally {
    await display.close();
  }
}

async function save(page: Page) {
  await button(page, 'Settings').click();
  await top(page).getByText('Backup & recovery').click();
  await action(page, 'Save backup').click();
  await expect(top(page).getByRole('status')).toHaveText('Backup saved.');
}

async function previousHousehold(dir: string): Promise<Dashboard> {
  // Keep the old version's generator and serializer independent of today's schema.
  const load = (file: string) => import(pathToFileURL(path.join(source, 'src/domain', file)).href);
  const { demoCalendar } = await load('seed.ts');
  const { validated } = await load('model.ts');
  const sample: Dashboard = demoCalendar();
  sample.household = 'Cedar Grove';
  sample.members[0].name = 'Erin';
  sample.members[0].aliases = ['E'];
  sample.lists[0].name = 'Market';
  sample.preferences.showSamples = false;
  await mkdir(path.join(dir, 'Data', 'Pictures'), { recursive: true });
  async function addPicture(name: string) {
    const data = await readFile(path.join(source, 'assets', name));
    const id = createHash('sha256').update(data).digest('hex');
    await writeFile(image(dir, id), data);
    pictures.set(id, data);
    return id;
  }
  sample.recipes[0].scan = await addPicture('pizza.jpg');
  sample.recipes[0].image = null;
  sample.photos = [{ id: await addPicture('lake.jpg'), caption: 'Lake day' }];
  const before = validated(sample);
  await writeFile(household(dir), JSON.stringify(before));
  await withDisplay(
    dir,
    async (page) => {
      await expect(page.locator('.home-heading')).toContainText(sample.household);
      await save(page);
    },
    legacy,
  );
  return before;
}

async function verifyRestore(from: string, expected: Dashboard) {
  const dir = await testFolder();
  try {
    await copyFile(backup(from), backup(dir));
    await withDisplay(dir, async (page) => {
      await button(page, 'Settings').click();
      await action(page, 'Use my household').click();
      await action(page, 'Restore a household backup').click();
      await expect(top(page)).toContainText(expected.household);
      await action(page, 'Restore').click();
      await expect(page.locator('.home-heading')).toContainText(expected.household);
      assert.deepEqual(parseCalendar(await readFile(household(dir), 'utf8')), expected);
      await assert.rejects(readFile(path.join(dir, 'Home', 'address.bin')), { code: 'ENOENT' });
      for (const [id, bytes] of pictures) assert.ok((await readFile(image(dir, id))).equals(bytes));
      await nav(page, 'Lists');
      await expect(page.getByRole('checkbox', { name: /Milk/ })).toBeVisible();
      await nav(page, 'Meals');
      await expect(page.locator('.meal-hero')).toContainText('Lemon chicken & potatoes');
      await button(page, 'Open recipe').click();
      await expect(top(page)).toContainText('Rosemary');
    });
  } finally {
    await clearTestFolder(dir);
  }
}

async function upgrade(dir: string) {
  await buildPreviousDisplay();
  const before = await previousHousehold(dir);
  await verifyRestore(dir, before);
  console.log('The 0.2 backup restored all records and both JPEGs.');
  const raw = await readFile(household(dir));
  await withDisplay(dir, async (wall) => {
    await expect(wall.locator('.home-heading')).toContainText(before.household);
    assert.ok((await readFile(household(dir))).equals(raw), 'Opening a profile must preserve its bytes');
    const browser = await chromium.launch({
      channel: 'msedge',
      proxy: { server: 'http://127.0.0.1:1', bypass: '127.0.0.1' },
    });
    try {
      const phone = await browser.newPage({
        viewport: { width: 360, height: 740 },
        hasTouch: true,
        serviceWorkers: 'block',
      });
      await startAtHome(wall, dir);
      await browseAtHome(phone, dir);
      await pair(wall, phone, companion);
      await action(wall, 'Close').click();
      await action(wall, 'Close').click();
      await phone.getByRole('checkbox', { name: 'Milk' }).check();
      await expect(phone.getByRole('status')).toHaveText('Synced', { timeout: 16000 });
      await save(wall);
      const protectedHome = await readFile(path.join(dir, 'Home', 'address.bin'));
      assert.ok(protectedHome.length > 500);
      assert.ok(!protectedHome.includes('cedar.test'));
      assert.ok(!protectedHome.includes('test-only-DNS-credential'));
      assert.ok(!(await readFile(backup(dir))).includes(protectedHome));
    } finally {
      await browser.close();
    }
  });
  const current = parseCalendar(await readFile(household(dir), 'utf8'));
  const { groceryJournal, ...preserved } = current;
  const milk = before.lists[0].items.find((item) => item.title === 'Milk');
  assert.ok(milk && !milk.done);
  milk.done = true;
  assert.deepEqual(preserved, before);
  assert.equal(groceryJournal?.length, before.lists[0].items.length + 1);
  const change = groceryJournal?.at(-1);
  assert.equal(change?.kind, 'edit');
  assert.deepEqual(change.item, { id: milk.id, done: true });
  await verifyRestore(dir, current);
  console.log(
    'An in-place upgrade, HTTPS phone checkmark and restore retained household history and kept the home address local.',
  );
}

const profile = await testFolder();
try {
  await upgrade(profile);
} finally {
  await clearTestFolder(profile);
  const target = await realpath(source);
  if (
    path.dirname(target) !== cache ||
    !/^upgrade-[a-z0-9]{6}$/i.test(path.basename(target)) ||
    target !== source
  )
    throw Error('Unexpected upgrade test source directory');
  await rm(target, { recursive: true, maxRetries: 8, retryDelay: 250 });
}
