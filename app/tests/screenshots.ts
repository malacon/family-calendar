import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { Page } from '@playwright/test';
import { demoCalendar } from '../src/domain/seed.ts';
import { clearTestFolder, launchNative, testFolder } from './native.ts';
import { GoogleExample, closeCalendarSettings, openCalendarSettings, sampleEvent } from './google.ts';
import { action, button, expect, field, nav, top } from './windows/fixtures.ts';

const day = '2026-09-15';
const household = 'Rivera family';
const people = ['Alex', 'Sam', 'Maya'];
const images = new Map<string, Buffer>();

// Capture only WebView content from this run. Never use the desktop or the installed profile.
async function capture(p: Page, name: string, dialog?: string) {
  await p.mouse.move(1, 1);
  if (dialog) {
    await expect(top(p)).toHaveAccessibleName(dialog);
    const body = top(p).locator('.modal-body');
    expect(await body.evaluate((el) => el.scrollHeight - el.clientHeight), dialog).toBeLessThanOrEqual(
      1,
    );
  } else if (name !== 'photos') await expect(p.locator('dialog[open]')).toHaveCount(0);
  await p.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all(Array.from(document.images, (img) => img.decode()));
  });
  const target = dialog ? top(p) : p;
  const image = await target.screenshot({
    animations: 'disabled',
    caret: 'hide',
    scale: 'css',
    // A dialog's rounded corners can show a few pixels of the screen behind it.
    style: dialog ? 'dialog::backdrop { background: var(--paper) !important; }' : undefined,
  });
  images.set(name, image);
  console.log('Captured ' + name);
}

async function dashboard(p: Page) {
  await p.setViewportSize({ width: 1366, height: 768 });
  await p.clock.setFixedTime(new Date(day + 'T11:15:00'));
  await p.reload();
  await expect(p.locator('.home-heading')).toContainText(household);
  await expect(p.locator('.event-row')).toHaveCount(4);
  await capture(p, 'home');
  await nav(p, 'Calendar');
  await expect(p.locator('.month-grid')).toContainText('Soccer practice');
  await capture(p, 'month');
  await button(p, 'Week').click();
  await expect(p.locator('.week-column')).toHaveCount(7);
  await capture(p, 'week');
  for (const view of ['Lists', 'Meals', 'Family']) {
    await nav(p, view);
    await expect(p.locator('.screen-' + view.toLowerCase())).toBeVisible();
    await capture(p, view.toLowerCase());
  }
  await button(p, 'Chore').click();
  await field(p, 'Chore').fill('Water the garden');
  await field(p, 'Assigned to').selectOption({ label: 'Sam' });
  await field(p, 'Repeat').selectOption('wholeWeek');
  await action(p, 'Next week').click();
  await capture(p, 'whole-week', 'New chore');
  await action(p, 'Cancel').click();
  await nav(p, 'Photos');
  await expect(top(p).locator('img.slide')).toBeVisible();
  await capture(p, 'photos');
  await button(p, 'Back to Home').click();
}

async function setup(p: Page, google: GoogleExample) {
  // Give the longer forms room to show all their fields in a single close-up.
  await p.setViewportSize({ width: 1366, height: 1600 });
  await button(p, 'Settings').click();
  await action(p, 'Use my household').click();
  await field(p, 'Household name').fill(household);
  for (const [i, name] of people.entries()) {
    if (i) await action(p, 'Add person').click();
    await field(p, 'Person ' + (i + 1)).fill(name);
  }
  await top(p).getByRole('heading').first().click();
  await capture(p, 'household', 'Set up your household');
  await action(p, 'Create household').click();
  await expect(p.locator('dialog[open]')).toHaveCount(0);
  await button(p, 'Settings').click();
  await top(p)
    .getByRole('button', { name: /Wall display/ })
    .click();
  await field(p, 'Open the app to').selectOption('Week');
  await field(p, 'Open in full screen').check();
  await capture(p, 'wall-display', 'Wall display');
  await action(p, 'Cancel').click();
  await action(p, 'Close').click();

  // The test host routes Google requests to GoogleExample on loopback.
  await google.setSyncDay(day);
  const lesson = sampleEvent('Piano lesson', day, 16.75, 'lesson01');
  lesson.start.timeZone = lesson.end.timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  google.series[lesson.id] = { ...lesson, recurrence: ['RRULE:FREQ=WEEKLY;BYDAY=TU;COUNT=12'] };
  google.events[google.account] = [{ ...lesson, id: 'lesson01_a', recurringEventId: lesson.id }];
  await openCalendarSettings(p);
  await capture(p, 'google-setup', 'Google calendars');
  await action(p, 'Choose client file').click();
  await action(p, 'Connect a Google account').click();
  await expect(action(p, 'Add Alex’s calendar')).toBeEnabled();
  await capture(p, 'calendar-list', 'Google calendars');
  await action(p, 'Add Alex’s calendar').click();
  for (const name of ['Sam', 'Maya']) {
    await top(p).getByRole('checkbox', { name, exact: true }).check();
  }
  await capture(p, 'calendar-people', 'Alex’s calendar');
  await action(p, 'Show calendar').click();
  await expect(top(p)).toHaveAccessibleName('Google calendars');
  await closeCalendarSettings(p);
  await p.locator('.event-row').click();
  await action(p, 'Edit series').click();
  await expect(action(p, 'Save series')).toBeEnabled();
  await expect(field(p, 'Event name')).toHaveValue('Piano lesson');
  await capture(p, 'edit-series', 'Edit series');
}

const folder = await testFolder();
try {
  const demo = demoCalendar(day);
  demo.household = household;
  demo.members.forEach((member, i) => (member.name = people[i]));
  await mkdir(path.join(folder, 'Data'));
  await writeFile(path.join(folder, 'Data', 'demo.json'), JSON.stringify(demo));
  const google = new GoogleExample();
  await google.start(folder);
  try {
    const app = await launchNative(folder);
    try {
      await dashboard(app.page);
      await setup(app.page, google);
      expect(app.errors).toEqual([]);
    } finally {
      await app.close();
    }
  } finally {
    await google.stop();
  }
} finally {
  await clearTestFolder(folder);
}

// Leave the published gallery alone if a screen fails to load or a check fails.
await mkdir('screenshots', { recursive: true });
for (const [name, image] of images) await writeFile(path.join('screenshots', name + '.png'), image);
console.log('Saved ' + images.size + ' screenshots in app/screenshots.');
