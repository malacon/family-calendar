import assert from 'node:assert/strict';
import path from 'node:path';
import { cp } from 'node:fs/promises';
import { setTimeout as delay } from 'node:timers/promises';
import { launchNative, testFolder, clearTestFolder } from './native.ts';
import { clock, timeKey } from '../src/domain/dates.ts';

// Run a copy so that regular testing and rebuilding can continue in parallel.
// The app uses real Windows time, including all idle timers and photo transitions.
const minutes = Number(process.argv[2] || 90);
assert.ok(minutes >= 3 && Number.isFinite(minutes));
const folder = await testFolder();
const snapshot = path.join(folder, 'Program');
await cp('.test-build', snapshot, { recursive: true });
const app = await launchNative(folder, true, path.join(snapshot, 'Family Calendar.exe'));
const start = Date.now();
const deadline = start + minutes * 60000;
const p = app.page;
const log: object[] = [];
const frame = p.getByRole('dialog', { name: 'Idle slideshow' });
try {
  await p.getByRole('navigation').waitFor();
  await p.setViewportSize({ width: 1366, height: 768 });
  console.log('Started', new Date().toISOString(), 'for', minutes, 'minutes');
  const cycleMinutes = 7;
  let cycle = 0;
  do {
    const next = Math.min(start + ++cycle * cycleMinutes * 60000, deadline);
    const remaining = next - Date.now();
    if (remaining < 135_000) {
      await delay(Math.max(0, remaining));
      break;
    }
    await frame.waitFor({ timeout: 145_000 });
    const first = await frame.locator('.slide').getAttribute('src');
    await p.waitForFunction(
      (src) => document.querySelector('.photo-frame img')?.getAttribute('src') !== src,
      first,
      { timeout: 20_000 },
    );
    await delay(Math.max(0, next - Date.now()));
    assert.ok(await frame.isVisible(), 'Slideshow stopped');
    assert.ok(await frame.locator('.slide').evaluate((i) => (i as HTMLImageElement).naturalWidth > 0));
    const display = await frame.locator('time').innerText();
    assert.ok(
      [Date.now(), Date.now() - 2500].map((t) => clock(timeKey(new Date(t)))).includes(display),
      'Clock is stale',
    );
    const sample = await p.evaluate(() => ({
      elapsed: Math.round(performance.now() / 1000),
      heapMB: Math.round((performance as any).memory.usedJSHeapSize / 1048576),
      elements: document.querySelectorAll('*').length,
      pictures: document.images.length,
      slide: document.querySelector('.slide')?.getAttribute('src'),
    }));
    log.push(sample);
    console.log('Cycle', cycle, JSON.stringify(sample));
    await p.mouse.click(1210, 706);
    await p.getByRole('navigation').waitFor();
    assert.equal(await frame.count(), 0);
    assert.equal(await p.locator('.photo-frame').count(), 0);
    for (const item of ['Calendar', 'Lists', 'Meals', 'Family', 'Home']) {
      await p.getByRole('navigation').getByRole('button', { name: item, exact: true }).click();
      assert.ok(await p.locator('main').isVisible());
    }
    assert.equal(await p.locator('.event-row').count(), 4);
    assert.deepEqual(app.errors, []);
  } while (Date.now() < deadline);
  console.log('Passed', log.length, 'cycles in', Math.round((Date.now() - start) / 1000), 'seconds.');
} finally {
  await app.close();
  await clearTestFolder(folder);
}
