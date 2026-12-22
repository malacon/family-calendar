import { GoogleExample, sampleEvent, showSeededCalendar } from './google.ts';
import assert from 'node:assert/strict';
import path from 'node:path';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { addDays, fmt } from '../src/domain/dates.ts';
import { blankCalendar } from '../src/domain/seed.ts';
import { parseCalendar, validated } from '../src/domain/model.ts';
import { clearTestFolder, launchNative, testFolder } from './native.ts';
import { button, freeze, nav, tap } from './windows/fixtures.ts';

// Simulate long absences between uses without changing the Windows clock.
// Choose noon on each local day so a day can be 23, 24 or 25 hours long.
const days = Number(process.argv[2] ?? 400);
assert.ok(Number.isInteger(days) && days > 0 && days <= 800);
const start = '2027-02-26';
const d = blankCalendar('Rollover test', ['Terry']);
d.preferences.use24h = true;
d.chores.push({
  id: 'daily',
  title: 'Reset each day',
  personId: d.members[0].id,
  start,
  repeat: 'daily',
  doneOn: null,
  pinned: true,
});
const google = new GoogleExample();
google.events[google.account] = [];
for (let i = 0; i < days; i++) {
  const day = addDays(start, i);
  const lesson = sampleEvent('Afternoon lesson', day, 16.75, 'abc' + i);
  google.events[google.account].push({ ...lesson, recurringEventId: 'abc' });
  if (day.endsWith('-31'))
    google.events[google.account].push({
      ...lesson,
      id: 'bcd' + i,
      summary: 'Only on the 31st',
      recurringEventId: 'bcd',
    });
  if (day.endsWith('-02-29'))
    google.events[google.account].push({
      ...lesson,
      id: 'cde' + i,
      summary: 'Leap day',
      recurringEventId: 'cde',
    });
}
for (let i = 0; i < days; i++)
  d.meals.push({
    day: addDays(start, i),
    title: 'Dinner ' + (i + 1),
    slot: 'Dinner',
    time: '18:00',
    recipeId: null,
  });

const folder = await testFolder();
let app: Awaited<ReturnType<typeof launchNative>> | undefined;
try {
  const root = path.join(folder, 'Data');
  await mkdir(root);
  const file = path.join(root, 'family.json');
  await writeFile(file, JSON.stringify(validated(d)));
  await google.start(folder);
  // The app fetches a 30-month interval. Keep the whole simulated run inside it.
  await google.setSyncDay(addDays(start, Math.min(330, Math.floor(days / 2))));
  app = await launchNative(folder);
  const p = app.page;
  await showSeededCalendar(p, 'Home');
  await freeze(p, start + 'T12:00:00');
  await p.locator('.today-panel .event-rows').waitFor();
  const frame = p.getByRole('dialog', { name: 'Idle slideshow' });
  const modeNames = ['Home', 'Month', 'Week', 'Agenda'];
  let current = 'Home',
    lastNoon = new Date(start + 'T12:00:00').valueOf();
  let transitions = 0,
    leapDays = 0,
    saves = 0;
  for (let i = 0; i < days; i++) {
    const day = addDays(start, i);
    const noon = new Date(day + 'T12:00:00').valueOf();
    if (i) {
      if (noon - lastNoon !== 86400000) transitions++;
      // Let post-save effects re-arm the inactivity timer on the paused clock.
      await p.clock.runFor(300);
      await p.clock.fastForward(noon + 5000 - (await p.evaluate(() => Date.now())));
      await p.clock.runFor(160);
      if (!(await frame.isVisible())) {
        const state = await p.evaluate(() => ({
          active: document.activeElement?.outerHTML.slice(0, 180),
          hidden: document.hidden,
          title: document.querySelector('h1')?.innerText,
          time: new Date().toString(),
        }));
        throw new Error('Missing idle frame on ' + day + ' in ' + current + ' ' + JSON.stringify(state));
      }
      assert.equal(await frame.locator('time').innerText(), '12:00', day);
      assert.equal(await frame.locator('.frame-date').innerText(), fmt(day), day);
      if (i % 7 === 0) await tap(p, 320, 230);
      else await p.keyboard.press('Escape');
      await frame.waitFor({ state: 'detached', timeout: 3000 });
      await p.clock.runFor(120);
    }
    lastNoon = noon;
    if (day.endsWith('-02-29')) leapDays++;
    if (current === 'Month')
      assert.equal(await p.locator('.month-cell.selected').getAttribute('data-day'), day);
    if (current === 'Week')
      assert.equal(
        await p.locator('.week-column[aria-current=date]').getAttribute('aria-label'),
        fmt(day),
      );
    if (current === 'Agenda') assert.equal(await p.locator('.agenda-details h2').innerText(), fmt(day));
    if (current === 'Home') {
      assert.equal(await p.locator('h1').innerText(), fmt(day));
      assert.equal(await p.locator('.meal-copy strong').innerText(), 'Dinner ' + (i + 1), day);
      const text = await p.locator('.today-panel .event-rows').innerText();
      assert.ok(text.includes('16:45') && text.includes('Afternoon lesson'), day);
      assert.equal(text.includes('Only on the 31st'), day.endsWith('-31'), day);
      assert.equal(text.includes('Leap day'), day.endsWith('-02-29'), day);
      assert.equal(await p.getByRole('checkbox', { name: /Reset each day/ }).isChecked(), false, day);
      if (!i || i % 5 === 0) {
        await p.getByRole('checkbox', { name: /Reset each day/ }).check();
        await p.getByText('1 of 1 done').waitFor();
        assert.equal(parseCalendar(await readFile(file, 'utf8')).chores[0].doneOn, day);
        saves++;
      }
    }
    // Alternate views over the middle of each month, then return Home for
    // the month boundary, holiday rollover, skipped 31sts and leap day.
    const number = Number(day.slice(-2));
    const next = modeNames[number >= 4 && number < 22 ? 1 + Math.floor((number - 4) / 6) : 0];
    if (next !== current) {
      if (next === 'Home') await nav(p, 'Home');
      else {
        if (current === 'Home') await nav(p, 'Calendar');
        await button(p, next).click();
      }
      current = next;
      await p.clock.runFor(160);
    }
    if ((i + 1) % 50 === 0)
      console.log(
        'Day',
        i + 1,
        day,
        'active view',
        current,
        'time changes',
        transitions,
        'saved chores',
        saves,
      );
    assert.deepEqual(app.errors, []);
  }
  if (days >= 370) assert.equal(leapDays, 1);
  const final = parseCalendar(await readFile(file, 'utf8'));
  assert.deepEqual(final.events, d.events);
  assert.deepEqual(final.meals, d.meals);
  console.log(
    'Passed',
    days,
    'simulated days,',
    transitions,
    'clock changes,',
    leapDays,
    'leap days and',
    saves,
    'writes.',
  );
} finally {
  await app?.close();
  await google.stop();
  await clearTestFolder(folder);
}
