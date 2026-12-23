import { mkdir, readFile, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { chromium, type Page } from '@playwright/test';
import { homeNetwork } from './home.ts';
import { openIcon, pair } from './windows/phones.ts';
import { install, chatGPT, codexResponse, signInCheck } from './reader-client.ts';
import { shoppingCloud } from './shop.ts';
import { projectPlan } from '../src/domain/day-sheet.ts';
import { printedPage } from './printed.ts';
import { demoCalendar } from '../src/domain/seed.ts';
import { clearTestFolder, launchNative, testFolder } from './native.ts';
import { GoogleExample, closeCalendarSettings, openCalendarSettings, sampleEvent } from './google.ts';
import { action, button, expect, field, nav, top } from './windows/fixtures.ts';

const homeOnly = process.argv.includes('--home-only');
const day = '2026-09-15';
const household = 'Rivera family';
const people = ['Alex', 'Sam', 'Maya'];
const images = new Map<string, Buffer>();

// Capture only the app and its test browsers. Never use the desktop or the installed profile.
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

// Create the companion examples separately so the Windows setup
// screenshots still demonstrate first use. Never publish a pairing code or URL.
async function companion(wall: Page, folder: string) {
  await wall.setViewportSize({ width: 1366, height: 768 });
  await button(wall, 'Settings').click();
  await action(wall, 'Use my household').click();
  await action(wall, 'Set up on a phone').click();
  await expect(action(wall, 'Start sharing')).toBeEnabled();
  await capture(wall, 'phone-companion', 'Phone companion');
  await homeNetwork(folder);
  await action(wall, 'Start sharing').click();
  await capture(wall, 'phone-address', 'Set up a home address');
  await action(wall, 'Cancel').click();
  if (homeOnly) return;
  // The rest of the gallery uses the plain loopback-only test fixture.
  await unlink(path.join(folder, 'home-network.json'));
  await action(wall, 'Start sharing').click();
  const address = await top(wall).getByLabel('Companion address').innerText();
  expect(address).toMatch(/^http:\/\/127\.0\.0\.1:\d+\/$/);
  const browser = await chromium.launch({ channel: 'msedge' });
  try {
    const phone = await browser.newPage({ viewport: { width: 390, height: 972 }, hasTouch: true });
    const errors: string[] = [];
    phone.on('pageerror', (error) => errors.push(error.message));
    await pair(wall, phone, address, true);
    await phone.getByLabel('Household name').fill(household);
    for (const [i, name] of people.entries()) {
      if (i) await button(phone, 'Add person').click();
      await phone.getByLabel('Person ' + (i + 1), { exact: true }).fill(name);
    }
    await phone.getByRole('heading').first().click();
    await capture(phone, 'phone-household');
    await button(phone, 'Create household').click();
    await expect(wall.locator('.home-heading')).toContainText(household);
    for (const [title, quantity] of [
      ['Lemons', '3'],
      ['Baby potatoes', '2 lb'],
      ['Milk', '3 cups'],
      ['Carrots', '1 1/2 cups'],
      ['Apples', '6'],
    ]) {
      await phone.getByLabel('Grocery item').fill(title);
      await phone.getByLabel('Quantity', { exact: true }).fill(quantity);
      await button(phone, 'Add item').click();
    }
    await phone.getByRole('checkbox', { name: 'Apples' }).check();
    await expect(phone.getByRole('status')).toHaveText('Synced');
    await expect(phone.getByText('Available offline')).toBeVisible();
    await expect(phone.getByText('Add to Home Screen', { exact: true })).toBeInViewport({ ratio: 1 });
    await capture(phone, 'phone-shopping');
    const icon = await browser.newPage({ viewport: { width: 390, height: 972 }, hasTouch: true });
    await openIcon(phone, icon);
    await expect(icon.getByRole('status')).toHaveText('Synced');
    await expect(icon.getByRole('checkbox', { name: 'Apples' })).toBeChecked();
    await button(phone, 'Photos').click();
    await phone.getByLabel('Choose cookbook pages').setInputFiles(await printedPage(phone));
    // End the example after the additional-page action, before the file picker.
    await phone.setViewportSize({ width: 390, height: 938 });
    await expect(button(phone, 'Read printed text')).toBeInViewport({ ratio: 1 });
    await expect(button(phone, 'Read with local AI')).toBeInViewport({ ratio: 1 });
    await expect(button(phone, 'Take another page')).toBeInViewport({ ratio: 1 });
    await capture(phone, 'phone-cookbook');
    await wall.setViewportSize({ width: 1366, height: 1200 });
    await button(wall, 'Settings').click();
    const { version } = JSON.parse(await readFile('package.json', 'utf8'));
    await expect(top(wall).getByText('Family Calendar ' + version, { exact: true })).toBeVisible();
    await top(wall)
      .getByRole('button', { name: /^Phone companion/ })
      .click();
    await expect(top(wall)).toContainText('Home Screen linked');
    // Stop the test listener before capturing, so the QR code and address never appear.
    await action(wall, 'Stop sharing').click();
    await expect(action(wall, 'Start sharing')).toBeVisible();
    await expect(top(wall).getByLabel('Companion address')).toHaveCount(0);
    await expect(top(wall)).toContainText('Home Screen linked');
    await capture(wall, 'phone-linked', 'Phone companion');
    await action(wall, 'Close').click();
    await action(wall, 'Close').click();
    await cookbookReader(wall, folder);
    expect(errors).toEqual([]);
  } finally {
    await browser.close();
  }
}

async function cookbookReader(wall: Page, folder: string) {
  install(folder, 'codex');
  const draft =
    'Summer Soup\nServes 4\nIngredients\n2 cups milk\n1 cup carrots\nDirections\nWarm the milk.\nAdd the carrots.';
  await writeFile(path.join(folder, 'codex-status'), chatGPT);
  await writeFile(path.join(folder, 'codex-reply'), codexResponse(draft));
  await nav(wall, 'Meals');
  await button(wall, 'Cookbooks').click();
  await action(wall, 'Choose scan or photo').click();
  await field(wall, 'Cookbook page').setInputFiles(await printedPage(wall));
  await action(wall, 'Set up online reading').click();
  await field(wall, 'Online reader').selectOption('openai');
  await expect(top(wall).getByRole('status')).toContainText('ChatGPT sign-in found', signInCheck);
  await capture(wall, 'reader-setup', 'Cookbook reader');
  await action(wall, 'Save reader').click();
  await action(wall, 'Read with ChatGPT').click();
  await capture(wall, 'reader-confirm', 'Send this page to OpenAI?');
  await action(wall, 'Send to OpenAI').click();
  await expect(field(wall, 'Recognized text')).toHaveValue(draft);
  await capture(wall, 'reader-review', 'Check the transcription');
}

// Use the same isolated Google boundary as the independent shopping tests.
// Neither phone capture needs a live household invitation or a Windows listener.
async function familyLists() {
  const cloud = await shoppingCloud();
  const browser = await chromium.launch({ channel: 'msedge' });
  try {
    const family = demoCalendar(day);
    const link = { member: family.members[1].id, sheet: 'example-day', meals: true };
    const week = {
      id: link.sheet,
      plan: JSON.stringify(await projectPlan(family, link, day, 'America/Chicago')),
      rows: [['Family Calendar chores 1']],
    };
    const p = await cloud.phone(browser, 'parent', week);
    await p.clock.setFixedTime(new Date(day + 'T12:00:00-05:00'));
    await p.setViewportSize({ width: 390, height: 972 });
    await button(p, 'Continue with Google').click();
    await button(p, 'Create shopping sheet').click();
    await button(p, 'Use this shopping sheet').click();
    await expect(p.getByText('Available offline')).toBeVisible();
    await cloud.stopHosting();
    for (const [title, quantity] of [
      ['Lemons', '3'],
      ['Baby potatoes', '2 lb'],
      ['Greek yogurt', '32 oz'],
      ['Olive oil', '1 bottle'],
    ]) {
      await p.getByLabel('Grocery item').fill(title);
      await p.getByLabel('Quantity', { exact: true }).fill(quantity);
      await button(p, 'Add item').click();
    }
    await p.getByRole('checkbox', { name: 'Lemons' }).check();
    await expect(p.getByRole('status')).toHaveText('Synced');
    await p.getByRole('heading', { name: 'Groceries' }).click();
    await capture(p, 'phone-lists');
    await button(p, 'My day').click();
    await button(p, 'Choose personal sheet').click();
    await button(p, 'Keep my week on this phone').click();
    await expect(p.getByRole('checkbox', { name: 'Feed the dog' })).toBeChecked();
    await expect(p.getByRole('heading', { name: 'Meals' })).toBeVisible();
    await expect(p.getByRole('status')).toHaveText('Synced');
    await capture(p, 'phone-day');
  } finally {
    await cloud.close();
    await browser.close();
  }
}
if (!homeOnly) await familyLists();

const companionFolder = await testFolder();
try {
  const app = await launchNative(companionFolder);
  try {
    await companion(app.page, companionFolder);
    expect(app.errors).toEqual([]);
  } finally {
    await app.close();
  }
} finally {
  await clearTestFolder(companionFolder);
}

if (!homeOnly) {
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
}

// Leave the published gallery alone if a screen fails to load or a check fails.
await mkdir('screenshots', { recursive: true });
for (const [name, image] of images) await writeFile(path.join('screenshots', name + '.png'), image);
console.log('Saved ' + images.size + ' screenshots in app/screenshots.');
