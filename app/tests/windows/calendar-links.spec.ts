import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { Page } from '@playwright/test';
import { addDays, dateKey } from '../../src/domain/dates.ts';
import { client, configure } from '../google.ts';
import { test, offerPairing, pair } from './phones.ts';
import { action, button, expect, field, household, section, setting, top } from './fixtures.ts';

const secret = 'private-0123abcdef';
const address = `calendar.example.test/ical/${secret}/basic.ics`;
const compact = (day: string) => day.replaceAll('-', '');
const today = () => compact(dateKey());

function feed(...events: string[][]) {
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'X-WR-CALNAME:Swim club',
    ...events.flatMap((lines) => ['BEGIN:VEVENT', ...lines, 'END:VEVENT']),
    'END:VCALENDAR',
    '',
  ].join('\r\n');
}
const practice = () => [
  'UID:practice@club.example',
  'DTSTAMP:20260101T000000Z',
  'SUMMARY:Swim practice with Alex',
  'ORGANIZER;CN=Coach:mailto:coach@example.test',
  'ATTENDEE;CN=Hidden guest:mailto:guest@example.test',
  'DTSTART:' + compact(addDays(dateKey(), -7)) + 'T100000',
  'DTEND:' + compact(addDays(dateKey(), -7)) + 'T110000',
  'RRULE:FREQ=WEEKLY',
];
const picnic = () => ['UID:picnic@club.example', 'SUMMARY:Club picnic', 'DTSTART;VALUE=DATE:' + today()];

async function openLinks(p: Page) {
  await button(p, 'Settings').click();
  await setting(p, 'Calendar links');
  await expect(top(p)).toHaveAccessibleName('Calendar links');
}
async function addLink(p: Page, link: string, name = '') {
  await action(p, 'Add a calendar link').click();
  await field(p, 'Private iCal link').fill(link);
  if (name) await field(p, 'Calendar name').fill(name);
  await action(p, 'Show calendar').click();
}
async function home(p: Page) {
  await action(p, 'Close').click();
  await action(p, 'Close').click();
}

test('a private link shows a calendar without any Google setup and stays readable offline', async ({
  calendar,
  folder,
  google,
}) => {
  let p = calendar.page;
  google.links['short.example.test/club'] = { location: 'https://' + address };
  google.links[address] = { text: feed(practice(), picnic()) };
  await household(p);
  await openLinks(p);
  await addLink(p, 'webcal://short.example.test/club');
  await expect(top(p)).toHaveAccessibleName('Calendar links');
  await expect(top(p)).toContainText('Swim club');
  await expect(top(p)).toContainText('View only');
  await home(p);
  const rows = p.locator('.event-row');
  await expect(rows).toHaveCount(2);
  // The title names a person, as it would on a signed-in calendar.
  await expect(rows.filter({ hasText: 'Swim practice' }).locator('.badge')).toHaveText('Alex');
  await rows.filter({ hasText: 'Swim practice' }).click();
  await expect(top(p)).toContainText('View only · Swim club');
  await expect(top(p)).toContainText('Repeating event');
  await expect(action(p, 'Edit event')).toHaveCount(0);
  await action(p, 'Close').click();

  // The address and guests never leave the protected file or reach the page.
  const saved = await readFile(path.join(folder, 'Google', 'connections.bin'));
  for (const hidden of [secret, 'Swim', 'Hidden guest']) expect(saved.includes(hidden)).toBe(false);
  expect(await readFile(path.join(folder, 'Data', 'family.json'), 'utf8')).not.toMatch(
    /swim|example\.test/i,
  );
  const state = await p.evaluate(
    () =>
      new Promise<string>((resolve) => {
        const view = (
          window as unknown as { chrome: { webview: EventTarget & { postMessage(m: unknown): void } } }
        ).chrome.webview;
        view.addEventListener('message', (event) => {
          const data = JSON.stringify((event as MessageEvent).data);
          if (data.includes('Calendar links')) resolve(data);
        });
        view.postMessage({ id: 990001, action: 'google', google: { action: 'status' } });
      }),
  );
  expect(state).toContain('Swim practice');
  expect(state).not.toContain(secret);
  expect(state).not.toContain('guest@example.test');

  // Losing the service keeps the last copy.
  google.links[address] = { status: 503 };
  p = await calendar.restart();
  await expect(p.locator('.event-row')).toHaveCount(2);
  await openLinks(p);
  await action(p, 'Refresh now').click();
  await expect(top(p)).toContainText('calendar service is unavailable');
  await expect(top(p)).toContainText('Offline copy');
  await home(p);
  await expect(p.locator('.event-row')).toHaveCount(2);

  // A withdrawn link removes it.
  google.links[address] = { status: 404 };
  await openLinks(p);
  await action(p, 'Refresh now').click();
  await expect(top(p)).toContainText('no longer works');
  await home(p);
  await expect(p.locator('.event-row')).toHaveCount(0);
});

test('labels, a new name and removal work on a linked calendar', async ({ calendar, google }) => {
  let p = calendar.page;
  const series = practice().map((line) => line.replace(' with Alex', ''));
  google.links[address] = { text: feed(series, picnic()) };
  await household(p);
  await openLinks(p);
  await addLink(p, 'https://' + address, 'Lessons');
  await expect(top(p)).toContainText('Lessons');
  // The same calendar can’t be added twice.
  await addLink(p, 'https://' + address);
  await expect(top(p).getByRole('alert')).toContainText('already shown');
  await action(p, 'Cancel').click();
  await expect(top(p)).toHaveAccessibleName('Calendar links');
  await home(p);
  const swim = () => p.locator('.event-row').filter({ hasText: 'Swim practice' });
  await swim().click();
  await action(p, 'Show for').click();
  await expect(top(p)).toContainText('The original calendar stays the same.');
  await field(p, 'Apply to').selectOption('series');
  await field(p, 'Devon').check();
  await action(p, 'Apply to display').click();
  await action(p, 'Close').click();
  await expect(swim().locator('.badge')).toHaveText('Devon');
  p = await calendar.restart();
  await expect(swim().locator('.badge')).toHaveText('Devon');

  await openLinks(p);
  await action(p, 'Manage Lessons').click();
  await field(p, 'Calendar name').fill('Pool');
  await action(p, 'Save settings').click();
  await expect(top(p)).toContainText('Pool');
  await action(p, 'Manage Pool').click();
  await action(p, 'Remove link').click();
  await action(p, 'Remove from display').click();
  await expect(top(p)).toHaveAccessibleName('Calendar links');
  await expect(top(p)).not.toContainText('Pool');
  await home(p);
  await expect(p.locator('.event-row')).toHaveCount(0);
});

test('only a secure link to a calendar is accepted, and errors never repeat it', async ({
  calendar,
  google,
}) => {
  const p = calendar.page;
  google.links['pages.example.test/' + secret] = { text: '<!doctype html><title>Sign in</title>' };
  google.links['moved.example.test/' + secret] = { location: 'http://plain.example.test/' + secret };
  await household(p);
  await openLinks(p);
  await action(p, 'Add a calendar link').click();
  for (const [link, message] of [
    ['http://calendar.example.test/' + secret, 'starts with https://'],
    ['https://127.0.0.1/' + secret, 'starts with https://'],
    ['https://printer/' + secret, 'starts with https://'],
    ['https://user:pass@calendar.example.test/' + secret, 'starts with https://'],
    ['https://calendar.example.test:8443/' + secret, 'starts with https://'],
    ['https://moved.example.test/' + secret, 'starts with https://'],
    ['https://pages.example.test/' + secret, 'did not return a calendar'],
  ]) {
    await field(p, 'Private iCal link').fill(link);
    await action(p, 'Show calendar').click();
    await expect(top(p).getByRole('alert')).toContainText(message);
    await expect(top(p).getByRole('alert')).not.toContainText(secret);
  }
  // Only the two addresses that passed the check were ever requested.
  expect(google.requests.map((r) => r.url.host).sort()).toEqual([
    'moved.example.test',
    'pages.example.test',
  ]);
});

test('a linked calendar sits beside a Google account and does not block changing the project', async ({
  calendar,
  google,
}) => {
  const p = calendar.page;
  google.links[address] = { text: feed(picnic()) };
  await configure(p);
  await action(p, 'Close').click();
  await setting(p, 'Calendar links');
  await addLink(p, 'https://' + address);
  await expect(top(p)).toContainText('Swim club');
  await action(p, 'Close').click();
  await setting(p, 'Google calendars');
  await expect(top(p)).not.toContainText('Swim club');
  await expect(action(p, 'Connect a Google account')).toBeEnabled();
  await action(p, 'Google setup').click();
  await action(p, 'Change client file').click();
  await expect(top(p).getByRole('alert')).toHaveCount(0);
  await action(p, 'Close').click();
  await action(p, 'Close').click();
  await section(p, 'Connections').click();
  await expect(top(p).getByRole('button', { name: /^Google calendars/ })).toContainText('Not connected');
  await expect(top(p).getByRole('button', { name: /^Calendar links/ })).toContainText('1 shown');
});

test.describe('from a phone', () => {
  test.use({ hasTouch: true, viewport: { width: 360, height: 740 } });
  test('an approved phone adds a link, and the included sign-in stays on the display', async ({
    calendar,
    folder,
    google,
    phone,
  }) => {
    google.links[address] = { text: feed(picnic()) };
    google.links['gone.example.test/' + secret] = { status: 404 };
    await writeFile(path.join(folder, 'google-included.json'), JSON.stringify(client));
    const wall = await calendar.restart();
    await household(wall);
    const site = await offerPairing(wall);
    await pair(wall, phone, site);
    await expect(phone.getByRole('heading', { name: 'Groceries' })).toBeVisible();
    // Pairing alone does not allow it.
    const reply = await phone.evaluate(
      async (link) =>
        (
          await fetch('/exchange', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              action: 'addCalendarLink',
              token: localStorage.getItem('family-calendar.browser'),
              link,
              name: '',
            }),
          })
        ).json(),
      'https://' + address,
    );
    expect(reply).toEqual({ status: 'forbidden' });
    await action(wall, 'Allow setup on Kitchen phone').click();
    await action(wall, 'Allow for 10 minutes').click();
    await action(wall, 'Close').click();
    await action(wall, 'Close').click();
    await button(phone, 'Household setup').click();
    await expect(button(phone, 'Open calendars on display')).toBeVisible();
    await expect(button(phone, 'Connect calendars on this phone')).toHaveCount(0);
    await phone.getByText('Calendar link', { exact: true }).click();
    await phone.getByLabel('Private iCal link').fill('https://gone.example.test/' + secret);
    await button(phone, 'Add calendar').click();
    await expect(phone.getByRole('status')).toContainText('no longer works');
    await phone.getByLabel('Private iCal link').fill('https://' + address);
    await phone.getByLabel('Calendar name (optional)').fill('Club');
    await button(phone, 'Add calendar').click();
    await expect(phone.getByRole('status')).toContainText('Calendar added');
    await expect(phone.getByLabel('Private iCal link')).toHaveValue('');
    await expect(wall.locator('.event-row')).toContainText('Club picnic');
    expect(await phone.evaluate(() => JSON.stringify(localStorage))).not.toContain(secret);

    // Family lists needs no household project or home address either.
    await button(wall, 'Settings').click();
    await setting(wall, 'Family lists');
    await action(wall, 'Install Family lists').click();
    await expect(top(wall).getByLabel('Family lists address')).toHaveText(
      'https://lists.craigbaker.dev/',
    );
    await expect(top(wall).getByRole('img', { name: /Install Family lists/ })).toBeVisible();
    await action(wall, 'Install from this display with your own Google project').click();
    await expect(action(wall, 'Show installation code')).toBeVisible();
  });
});
