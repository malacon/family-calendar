import { GoogleExample, sampleEvent, showSeededCalendar } from './google.ts';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { addDays, dateKey, timeKey } from '../src/domain/dates.ts';
import { blankCalendar } from '../src/domain/seed.ts';
import { validated } from '../src/domain/model.ts';
import { launchNative, testFolder, clearTestFolder } from './native.ts';
import { button, nav, tap } from './windows/fixtures.ts';

// Real-time wall test. One standalone executable, no special flags to speed
// timers, a separate household, a local album, normal restarts and touch wake.
const cycles = Number(process.argv[2] || 12);
assert.ok(Number.isInteger(cycles) && cycles > 0);
const google = new GoogleExample();
const root = await testFolder();
const binary = path.join(root, 'Family Calendar.exe');
const pictures = path.join(root, 'Data', 'Pictures');
const calendar = path.join(root, 'Data', 'family.json');
let app: Awaited<ReturnType<typeof launchNative>> | undefined;
try {
  await copyFile(path.join('.test-build', 'Family Calendar.exe'), binary);
  await mkdir(pictures, { recursive: true });
  const household = blankCalendar('Wall test', ['Kai', 'Alex', 'Remy']);
  Object.assign(household.preferences, {
    use24h: true,
    idleMinutes: 2,
    slideSeconds: 5,
    startFullscreen: true,
    startExpanded: true,
    startView: 'Week',
    showSamples: false,
    keepAwake: false,
  });
  const day = dateKey();
  household.chores.push({
    id: 'water',
    title: 'Water the plants',
    start: day,
    repeat: 'daily',
    personId: household.members[0].id,
    doneOn: null,
    pinned: true,
  });
  await google.start(root);
  google.events[google.account] = Array.from({ length: 21 }, (_, i) =>
    sampleEvent('Household schedule', addDays(day, i - 7), 17, 'abc' + i),
  );
  for (const name of ['lake', 'peaks', 'forest']) {
    const photo = await readFile(path.resolve('assets', name + '.jpg'));
    const id = createHash('sha256').update(photo).digest('hex');
    await writeFile(path.join(pictures, id + '.jpg'), photo);
    household.photos.push({ id, caption: name });
  }
  await writeFile(calendar, JSON.stringify(validated(household)));
  const start = Date.now();
  console.log('Wall test started at', new Date().toISOString(), 'for', cycles, 'five-minute cycles.');
  for (let cycle = 1; cycle <= cycles; cycle++) {
    if (!app || cycle % 4 === 0) {
      await app?.close();
      app = await launchNative(root, true, binary, true);
    }
    const p = app.page;
    await button(p, 'Show menu').waitFor();
    if (cycle === 1) await showSeededCalendar(p, 'Week');
    await p.locator('.week-tag').first().waitFor();
    assert.equal(await p.locator('.week-tag').count(), 7);
    assert.equal(await p.locator('.demo-mark').count(), 0);
    const heading = await p.locator('h1').innerText();
    const arrow = button(p, 'Next week');
    const box = (await arrow.boundingBox())!;
    const beforeIdle = Date.now();
    // A real tap on Today starts an unambiguous new inactivity interval.
    await button(p, 'Today').click();
    const frame = p.getByRole('dialog', { name: 'Idle slideshow' });
    await frame.waitFor({ timeout: 144000 });
    const idleTime = Math.round((Date.now() - beforeIdle) / 1000);
    assert.ok(idleTime >= 119 && idleTime <= 144, 'Idle time outside tolerance: ' + idleTime);
    await frame.locator('.caption').waitFor();
    const first = await frame.locator('.caption').innerText();
    assert.equal(first, 'lake');
    await p.waitForFunction(
      () => document.querySelector('.photo-frame .caption')?.textContent === 'peaks',
      null,
      { timeout: 16000 },
    );
    await delay(Math.max(0, start + cycle * 300000 - Date.now()));
    const shown = await frame.locator('time').innerText();
    assert.ok(
      [0, 2000, 5000].map((offset) => timeKey(new Date(Date.now() - offset))).includes(shown),
      'Stale wall clock: ' + shown,
    );
    const stats = await p.evaluate(() => ({
      elements: document.querySelectorAll('*').length,
      heapMB: Math.round((performance as any).memory.usedJSHeapSize / 1048576),
      photo: document.querySelector('.caption')?.textContent,
      imageWidth: document.querySelector<HTMLImageElement>('.slide')?.naturalWidth,
    }));
    assert.ok(stats.imageWidth && stats.imageWidth > 100);
    await tap(p, box.x + box.width / 2, box.y + box.height / 2);
    await frame.waitFor({ state: 'detached' });
    assert.equal(await p.locator('h1').innerText(), heading, 'Wake tap advanced a week');
    await arrow.click();
    assert.notEqual(await p.locator('h1').innerText(), heading);
    await button(p, 'Today').click();
    await button(p, 'Show menu').click();
    await nav(p, 'Home');
    const check = p.getByRole('checkbox', { name: /Water the plants/ });
    assert.equal(await check.isChecked(), (cycle - 1) % 2 === 1);
    await check.click();
    await p
      .locator('.home-chores')
      .getByText((cycle % 2) + ' of 1 done')
      .waitFor();
    await nav(p, 'Calendar');
    await button(p, 'Expand').click();
    assert.deepEqual(app.errors, []);
    console.log('Cycle', cycle, 'idle seconds', idleTime, 'clock', shown, JSON.stringify(stats));
  }
  console.log(
    'Wall test passed',
    cycles,
    'cycles in',
    Math.round((Date.now() - start) / 1000),
    'seconds.',
  );
} finally {
  await app?.close();
  await google.stop();
  await clearTestFolder(root);
}
