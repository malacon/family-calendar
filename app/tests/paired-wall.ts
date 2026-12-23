import { chromium, type Browser, type Page, expect } from '@playwright/test';
import assert from 'node:assert/strict';
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { setTimeout as delay } from 'node:timers/promises';
import path from 'node:path';
import { dateKey } from '../src/domain/dates.ts';
import { blankCalendar } from '../src/domain/seed.ts';
import { parseCalendar, validated } from '../src/domain/model.ts';
import { clearTestFolder, launchNative, testFolder } from './native.ts';
import { button, action, field, top } from './windows/fixtures.ts';

// A real-time trip. One browser stays offline, a second continues to shop,
// and the display sleeps in its normal photo frame. No real Google or private route.
const minutes = Number(process.argv[2] ?? 15);
assert.ok(minutes >= 3 && Number.isFinite(minutes));
const root = await testFolder();
const binary = path.join(root, 'Family Calendar.exe');
const file = path.join(root, 'Data', 'family.json');
let app: Awaited<ReturnType<typeof launchNative>> | undefined;
let browser: Browser | undefined;

async function join(wall: Page, phone: Page, name: string, address: string) {
  phone.setDefaultTimeout(12000);
  await phone.goto(address);
  await phone.getByLabel('Device name').fill(name + ' phone');
  await button(phone, 'Request pairing').click();
  await expect(top(wall).getByLabel('Pairing code')).toHaveText(
    await phone.getByLabel('Pairing code').innerText(),
  );
  await field(wall, 'Pair with').selectOption({ label: name });
  await action(wall, 'Approve device').click();
  await expect(phone.getByText('Available offline')).toBeVisible({ timeout: 15000 });
}
try {
  const home = blankCalendar('Long trip', ['Avery', 'Reese']);
  const firstDay = dateKey();
  home.preferences.idleMinutes = 1;
  home.chores.push({
    id: 'daily',
    title: 'Feed fish',
    personId: home.members[0].id,
    repeat: 'daily',
    start: firstDay,
    doneOn: null,
    pinned: true,
  });
  home.lists[0].items.push({
    id: 'milk',
    title: 'Milk',
    done: false,
    quantity: '1 carton',
    group: 'Dairy',
  });
  await mkdir(path.dirname(file));
  await writeFile(file, JSON.stringify(validated(home)));
  await copyFile(path.resolve('.test-build', 'Family Calendar.exe'), binary);
  app = await launchNative(root, true, binary, true);
  const p = app.page;
  await p.setViewportSize({ width: 1366, height: 768 });
  await button(p, 'Settings').click();
  await top(p)
    .getByRole('button', { name: /^Phone companion/ })
    .click();
  await action(p, 'Start sharing').click();
  const url = await top(p).getByLabel('Companion address').innerText();
  assert.match(url, /^http:\/\/127\.0\.0\.1:\d+\/$/);
  browser = await chromium.launch({ channel: 'msedge' });
  const alice = await browser.newPage({ viewport: { width: 320, height: 648 }, hasTouch: true });
  const bob = await browser.newPage({ viewport: { width: 360, height: 740 }, hasTouch: true });
  const errors: string[] = [];
  for (const phone of [alice, bob]) phone.on('pageerror', (error) => errors.push(error.message));
  await join(p, alice, 'Avery', url);
  await action(p, 'Pair another device').click();
  await join(p, bob, 'Reese', url);
  await action(p, 'Close').click();
  await action(p, 'Close').click();
  await alice.context().setOffline(true);
  await alice.getByRole('checkbox', { name: 'Milk' }).check();
  await button(alice, 'My day').click();
  await alice.getByRole('checkbox', { name: 'Feed fish' }).check();
  await expect(alice.getByRole('status')).toHaveText('Offline · 2 pending');
  await button(bob, 'Edit Milk').click();
  await bob.getByLabel('Item quantity').fill('3 cartons');
  await button(bob, 'Save changes').click();
  await expect(bob.getByRole('status')).toHaveText('Synced', { timeout: 15000 });
  const start = Date.now(),
    end = start + minutes * 60000;
  const frame = p.getByRole('dialog', { name: 'Idle slideshow' });
  console.log(new Date().toISOString(), 'Paired, offline and shopping for', minutes, 'minutes');
  let count = 0;
  while (Date.now() < end) {
    await delay(Math.max(0, Math.min(end, start + (count + 1) * 6 * 60000) - Date.now()));
    await expect(frame).toBeVisible({ timeout: 12000 });
    const title = 'Extra purchase ' + ++count;
    const then = Date.now();
    await bob.getByLabel('Grocery item').fill(title);
    await button(bob, 'Add item').click();
    await expect(bob.getByRole('status')).toHaveText('Synced', { timeout: 15000 });
    assert.ok(parseCalendar(await readFile(file, 'utf8')).lists[0].items.some((i) => i.title === title));
    assert.deepEqual([...app.errors, ...errors], []);
    console.log(
      new Date().toISOString(),
      'Frame visible. Purchase',
      count,
      'saved in',
      Date.now() - then,
      'ms',
    );
    await alice.reload();
    await expect(alice.getByRole('checkbox', { name: 'Milk' })).toBeChecked();
    await expect(alice.getByRole('status')).toHaveText('Offline · 2 pending', { timeout: 12000 });
  }
  const resumed = Date.now();
  await alice.context().setOffline(false);
  await expect(alice.getByRole('status')).toHaveText('Synced', { timeout: 18000 });
  await expect(alice.getByText('3 cartons')).toBeVisible();
  await expect(alice.getByRole('checkbox')).toHaveCount(count + 1);
  await expect(bob.getByRole('checkbox', { name: 'Milk' })).toBeChecked({ timeout: 15000 });
  const saved = parseCalendar(await readFile(file, 'utf8'));
  assert.equal(saved.lists[0].items.length, count + 1);
  assert.equal(saved.chores[0].doneOn, firstDay);
  await button(alice, 'My day').click();
  const done = await alice.getByRole('checkbox', { name: 'Feed fish' }).isChecked();
  assert.equal(done, dateKey() === firstDay);
  assert.deepEqual([...app.errors, ...errors], []);
  await frame.click({ position: { x: 58, y: 52 } });
  await p.getByRole('navigation').waitFor();
  console.log(
    'Passed',
    JSON.stringify({
      firstDay,
      lastDay: dateKey(),
      purchases: count,
      reconnectedMs: Date.now() - resumed,
      minutes,
    }),
  );
} finally {
  await browser?.close();
  await app?.close();
  await clearTestFolder(root);
}
