import { once } from 'node:events';
import { readFile, writeFile } from 'node:fs/promises';
import { createServer } from 'node:net';
import path from 'node:path';
import { expect, top, action, button, household, field } from './fixtures.ts';

import { addDays, dateKey } from '../../src/domain/dates.ts';
import {
  test,
  client,
  configure,
  calendarScopes,
  sampleEvent,
  showCalendar,
  connectCalendar,
  openCalendarSettings,
  closeCalendarSettings,
} from '../google.ts';

test('Home leaves Google account controls in Settings and keeps Add event handy', async ({
  calendar,
  google,
}) => {
  const p = calendar.page;
  google.events[google.account] = [];
  await household(p);
  await expect(p.getByRole('button', { name: /Google calendar/i })).toHaveCount(0);
  await button(p, 'Settings').click();
  await top(p)
    .getByRole('button', { name: /Google calendars/ })
    .click();
  await action(p, 'Choose client file').click();
  await action(p, 'Connect a Google account').click();
  await showCalendar(p, 'Alex’s calendar');
  await action(p, 'Close').click();
  await action(p, 'Close').click();
  await expect(button(p, 'Add event')).toBeVisible();
  await expect(p.getByRole('button', { name: /Google calendar/i })).toHaveCount(0);
});

test('Google setup accepts a desktop client only, keeps it out of household saves, and survives restart', async ({
  calendar,
  folder,
}) => {
  let p = calendar.page;
  await household(p);
  await openCalendarSettings(p);
  await expect(top(p)).toHaveAccessibleName('Google calendars');
  const file = path.join(folder, 'google-client.json');
  await writeFile(file, JSON.stringify({ web: client.installed }));
  await action(p, 'Choose client file').click();
  await expect(top(p).getByRole('alert')).toContainText('Desktop app');
  await writeFile(file, JSON.stringify(client));
  await action(p, 'Choose client file').click();
  await expect(action(p, 'Connect a Google account')).toBeVisible();
  const bytes = await readFile(path.join(folder, 'Google', 'connections.bin'));
  expect(bytes.includes(client.installed.client_secret)).toBe(false);
  expect(bytes.includes(client.installed.client_id)).toBe(false);
  expect(await readFile(path.join(folder, 'Data', 'family.json'), 'utf8')).not.toContain(
    client.installed.client_secret,
  );
  await writeFile(file, '{}');
  p = await calendar.restart();
  await button(p, 'Settings').click();
  await top(p)
    .getByRole('button', { name: /Google calendars/ })
    .click();
  await expect(action(p, 'Connect a Google account')).toBeVisible();
  await expect(p.locator('body')).not.toContainText(client.installed.client_secret);
  await expect(p.locator('body')).not.toContainText(client.installed.client_id);
});

test('one sign-in offers personal and shared Google calendars across pages, with editing only where granted', async ({
  calendar,
  google,
}) => {
  const p = calendar.page;
  await configure(p);
  await action(p, 'Connect a Google account').click();
  await expect(top(p)).toContainText('alex@example.test');
  await expect(top(p)).toContainText('Alex’s calendar');
  await expect(top(p)).toContainText('School calendar');
  await expect(top(p)).toContainText('View only');
  expect(google.scopes.split(' ').sort()).toEqual([...calendarScopes].sort());
  await expect(p.locator('body')).not.toContainText('fake-refresh-');
  await expect(p.locator('body')).not.toContainText('fake-access-');
});

test('the Windows app starts a TLS handshake when refreshing Google calendars', async ({
  calendar,
  folder,
  google,
}) => {
  const p = calendar.page;
  await configure(p);
  await action(p, 'Connect a Google account').click();
  await expect(top(p)).toContainText(google.account);

  // The ordinary Google fixture uses plain HTTP. Exercise HTTPS in the actual
  // Windows process without installing a certificate or changing trust settings.
  let handshake = false;
  const probe = createServer((socket) => {
    socket.once('data', (packet) => {
      handshake = packet[0] === 0x16; // TLS handshake record
      socket.destroy();
    });
  });
  probe.listen(0, '127.0.0.1');
  await once(probe, 'listening');
  try {
    const { port } = probe.address() as { port: number };
    await writeFile(path.join(folder, 'google-test.https-port'), String(port));
    await action(p, 'Refresh now').click();
    await expect(top(p)).toContainText('Could not reach Google');
    expect(handshake).toBe(true);
  } finally {
    probe.close();
  }
});

test('two people can share their Google schedules with independent access and the same school calendar only once', async ({
  calendar,
  google,
  folder,
}) => {
  const p = calendar.page;
  const today = dateKey();
  google.events[google.account] = [
    sampleEvent('Coffee at the park', today, 9),
    sampleEvent('Museum workshop', today, 15, 'abc456'),
    { ...sampleEvent('Canceled appointment', today, 14, 'abc789'), status: 'cancelled' },
  ];
  google.events['school@group.calendar.google.com'] = [sampleEvent('School break', today)];
  await configure(p);
  await action(p, 'Connect a Google account').click();
  await showCalendar(p, 'Alex’s calendar', 'Alex');
  await showCalendar(p, 'School calendar');
  google.account = 'devon@example.test';
  google.events[google.account] = [sampleEvent('Bike ride', today, 11)];
  await top(p).getByRole('checkbox', { name: 'Request editing access' }).uncheck();
  await action(p, 'Connect a Google account').click();
  await showCalendar(p, 'Devon’s calendar', 'Devon');
  expect(google.scopes).toContain('calendar.events.readonly');
  await expect(top(p)).toContainText('Already shown');
  await closeCalendarSettings(p);
  const schedule = p.locator('.event-rows');
  await expect(schedule.locator('.event-row')).toHaveCount(4);
  await expect(schedule).not.toContainText('Canceled appointment');
  await expect(schedule.locator('.event-row').nth(0)).toContainText('School breakEveryone');
  await expect(schedule.locator('.event-row').nth(1)).toContainText('9:00 AMCoffee at the parkAlex');
  await expect(schedule.locator('.event-row').nth(2)).toContainText('11:00 AMBike rideDevon');
  await expect(schedule.locator('.event-row').nth(3)).toContainText('3:00 PMMuseum workshopAlex');
  for (const name of ['School break', 'Bike ride']) {
    await schedule.getByText(name).click();
    await expect(top(p)).toContainText('View only');
    await expect(action(p, 'Edit event')).toHaveCount(0);
    await action(p, 'Close').click();
  }
  const save = await readFile(path.join(folder, 'Data', 'family.json'), 'utf8');
  const protectedBytes = await readFile(path.join(folder, 'Google', 'connections.bin'));
  for (const privateValue of [
    'Bike ride',
    'Coffee at the park',
    'alex@example.test',
    'fake-refresh-',
    'fake-access-',
  ]) {
    expect(save).not.toContain(privateValue);
    expect(protectedBytes.includes(privateValue)).toBe(false);
  }
});

test('a new household event goes directly to the chosen Google calendar with an exclusive all-day end', async ({
  calendar,
  google,
  folder,
}) => {
  const p = calendar.page;
  await connectCalendar(p);
  await button(p, 'Add event').click();
  await expect(field(p, 'Google calendar')).toHaveValue(/.+/);
  await expect(field(p, 'Google calendar').locator('option')).toHaveCount(1);
  await field(p, 'Event name').fill('Family day');
  await top(p).getByRole('checkbox', { name: 'All day' }).check();
  await field(p, 'Location (optional)').fill('The lake');
  await field(p, 'Notes (optional)').fill('Pack a picnic');
  await action(p, 'Save to Google').click();
  await expect(p.locator('dialog')).toHaveCount(0);
  await expect(p.locator('.event-row')).toContainText('All dayFamily dayAlex');
  const writes = google.requests.filter(
    (r) => r.method === 'POST' && r.url.pathname.endsWith('/events'),
  );
  expect(writes).toHaveLength(1);
  expect(decodeURIComponent(writes[0].url.pathname)).toBe(
    '/calendar/v3/calendars/alex@example.test/events',
  );
  expect(JSON.parse(writes[0].body)).toEqual({
    id: expect.stringMatching(/^[0-9a-v]{5,1024}$/),
    summary: 'Family day',
    description: 'Pack a picnic',
    location: 'The lake',
    start: { date: dateKey() },
    end: { date: addDays(dateKey(), 1) },
  });
  expect(await readFile(path.join(folder, 'Data', 'family.json'), 'utf8')).not.toContain('Family day');
});

test('an edit patches the visible Google occurrence with its version and leaves the other dates untouched', async ({
  calendar,
  google,
}) => {
  const p = calendar.page;
  const events = (google.events[google.account] = [0, 1].map((offset) => ({
    ...sampleEvent(
      'Piano lesson',
      addDays(dateKey(), offset),
      17,
      'abc123_2027010' + (1 + offset) + 'T010000Z',
    ),
    recurringEventId: 'abc123',
    location: 'Music room',
    description: 'Take sheet music',
  })));
  await connectCalendar(p);
  await p.locator('.event-row').click();
  await expect(top(p)).toContainText('Alex’s calendar');
  await expect(top(p)).toContainText('occurrence');
  await action(p, 'Edit occurrence').click();
  await field(p, 'Event name').fill('Piano recital');
  await action(p, 'Save to Google').click();
  await expect(p.locator('dialog')).toHaveCount(0);
  await expect(p.locator('.event-row')).toContainText('Piano recital');
  expect(events.map((e) => e.summary)).toEqual(['Piano recital', 'Piano lesson']);
  const patches = google.requests.filter((r) => r.method === 'PATCH');
  expect(patches).toHaveLength(1);
  expect(patches[0].headers['if-match']).toBe('"7701"');
  expect(JSON.parse(patches[0].body)).toEqual({ summary: 'Piano recital' });
});

test('deleting an occurrence requires confirmation and removes it only after Google accepts the correct version', async ({
  calendar,
  google,
}) => {
  const p = calendar.page;
  google.events[google.account] = [
    {
      ...sampleEvent('Team supper', dateKey(), 19),
      recurringEventId: 'abc111',
      attendees: [{ self: true }, { responseStatus: 'accepted' }],
    },
  ];
  await connectCalendar(p);
  await p.locator('.event-row').click();
  await action(p, 'Edit occurrence').click();
  await action(p, 'Delete').click();
  await expect(top(p)).toContainText('Team supper');
  await expect(top(p)).toContainText('occurrence');
  await expect(top(p)).toContainText('guests');
  await action(p, 'Cancel').click();
  expect(google.requests.some((r) => r.method === 'DELETE')).toBe(false);
  await action(p, 'Delete').click();
  await action(p, 'Delete from Google').click();
  await expect(p.locator('dialog')).toHaveCount(0);
  await expect(p.locator('.event-row')).toHaveCount(0);
  expect(google.events[google.account]).toHaveLength(0);
  const deletes = google.requests.filter((r) => r.method === 'DELETE');
  expect(deletes).toHaveLength(1);
  expect(deletes[0].headers['if-match']).toBe('"7701"');
  expect(deletes[0].url.searchParams.get('sendUpdates')).toBe('all');
});

test('restart keeps a complete protected schedule through a partial outage, refreshes other calendars, and picks up remote changes', async ({
  calendar,
  google,
}) => {
  let p = calendar.page;
  const school = 'school@group.calendar.google.com',
    home = google.account;
  google.events[home] = [
    sampleEvent('Earlier name', dateKey(), 12),
    sampleEvent('Second page', dateKey(), 18, 'abc456'),
  ];
  google.events[school] = [sampleEvent('School break', dateKey())];
  await configure(p);
  await action(p, 'Connect a Google account').click();
  await showCalendar(p, 'Alex’s calendar', 'Alex');
  await showCalendar(p, 'School calendar');
  await closeCalendarSettings(p);
  google.events[home][0].summary = 'Title from phone';
  google.events[school][0].summary = 'Back to school';
  google.failPage[home] = 503;
  p = await calendar.restart();
  await expect(p.locator('.event-rows')).toContainText('Earlier name');
  await expect(p.locator('.event-rows')).toContainText('Second page');
  await expect(p.locator('.event-rows')).toContainText('Back to school');
  await expect(p.locator('.event-rows')).not.toContainText('Title from phone');
  await expect(button(p, 'Add event')).toHaveCount(0);
  expect(
    google.requests.some(
      (r) =>
        r.url.host === 'oauth2.googleapis.com' &&
        new URLSearchParams(r.body).get('grant_type') === 'refresh_token',
    ),
  ).toBe(true);
  await openCalendarSettings(p);
  await expect(top(p)).toContainText('Last refreshed');
  await expect(top(p)).toContainText('Offline copy');
  delete google.failPage[home];
  google.events[home].pop();
  await action(p, 'Refresh now').click();
  await expect(top(p)).not.toContainText('Offline copy');
  await closeCalendarSettings(p);
  await expect(p.locator('.event-rows')).toContainText('Title from phone');
  await expect(p.locator('.event-rows')).not.toContainText('Earlier name');
  await expect(p.locator('.event-rows')).not.toContainText('Second page');
  await expect(button(p, 'Add event')).toBeEnabled();
});

test('an edit saved first on a phone wins a conflict and the display keeps the unsent draft for review', async ({
  calendar,
  google,
  folder,
}) => {
  const p = calendar.page;
  google.events[google.account] = [sampleEvent('Tea at home', dateKey(), 15)];
  await connectCalendar(p);
  await p.locator('.event-row').click();
  await action(p, 'Edit event').click();
  await field(p, 'Event name').fill('Draft from the display');
  Object.assign(google.events[google.account][0], { etag: '"phone"', summary: 'Brunch from the phone' });
  await action(p, 'Save to Google').click();
  await expect(top(p).getByRole('alert')).toContainText('changed');
  await expect(field(p, 'Event name')).toHaveValue('Draft from the display');
  expect(await readFile(path.join(folder, 'Data', 'family.json'), 'utf8')).not.toContain(
    'Draft from the display',
  );
  await action(p, 'Cancel').click();
  await expect(p.locator('.event-row')).toContainText('Brunch from the phone');
  expect(google.requests.filter((r) => r.method === 'PATCH')).toHaveLength(1);
});

test('an unconfirmed save keeps the timed draft, retries with the same ID, and never creates a local event', async ({
  calendar,
  google,
  folder,
}) => {
  const p = calendar.page;
  await connectCalendar(p);
  google.failWrite = 503;
  await button(p, 'Add event').click();
  await field(p, 'Event name').fill('After school walk');
  await field(p, 'Start time').fill('14:30');
  await field(p, 'End time (optional)').fill('15:15');
  await action(p, 'Save to Google').click();
  await expect(top(p).getByRole('alert')).toContainText('did not confirm');
  await expect(field(p, 'Event name')).toHaveValue('After school walk');
  await expect(p.locator('.event-row')).toHaveCount(0);
  expect(await readFile(path.join(folder, 'Data', 'family.json'), 'utf8')).not.toContain(
    'After school walk',
  );
  google.failWrite = 0;
  await action(p, 'Save to Google').click();
  await expect(p.locator('.event-row')).toContainText('2:30 PMAfter school walk');
  const attempts = google.requests
    .filter((r) => r.method === 'POST' && r.url.pathname.endsWith('/events'))
    .map((r) => JSON.parse(r.body));
  expect(attempts).toHaveLength(2);
  expect(attempts[0].id).toBe(attempts[1].id);
  expect(attempts[1].start.dateTime).toBe(new Date(dateKey() + 'T14:30:00').toISOString());
  expect(attempts[1].end.dateTime).toBe(new Date(dateKey() + 'T15:15:00').toISOString());
  expect(google.events[google.account]).toHaveLength(1);
});

test('people can lock and remove calendars or disconnect one account without deleting Google events', async ({
  calendar,
  google,
}) => {
  let p = calendar.page;
  google.events[google.account] = [sampleEvent('Chess meet', dateKey())];
  await connectCalendar(p);
  await openCalendarSettings(p);
  await action(p, 'Manage Alex’s calendar').click();
  await top(p).getByRole('checkbox', { name: 'Allow edits on this display' }).uncheck();
  await action(p, 'Save settings').click();
  await closeCalendarSettings(p);
  await expect(button(p, 'Add event')).toHaveCount(0);
  await p.locator('.event-row').click();
  await expect(top(p)).toContainText('View only');
  await action(p, 'Close').click();
  await openCalendarSettings(p);
  await action(p, 'Manage Alex’s calendar').click();
  await action(p, 'Stop showing').click();
  await action(p, 'Remove from display').click();
  await expect(action(p, 'Add Alex’s calendar')).toBeVisible();
  await expect(p.locator('.event-row')).toHaveCount(0);
  await showCalendar(p, 'Alex’s calendar', 'Alex');
  google.account = 'devon@example.test';
  google.events[google.account] = [sampleEvent('Park picnic', dateKey(), 12)];
  await action(p, 'Connect a Google account').click();
  await showCalendar(p, 'Devon’s calendar', 'Devon');
  await action(p, 'Disconnect alex@example.test').click();
  await action(p, 'Disconnect account').click();
  await expect(top(p)).not.toContainText('alex@example.test');
  await closeCalendarSettings(p);
  p = await calendar.restart();
  await expect(p.locator('.event-row')).toContainText('Park picnic');
  await expect(p.locator('.event-rows')).not.toContainText('Chess meet');
  expect(google.events['alex@example.test']).toHaveLength(1);
  expect(google.requests.filter((r) => r.method === 'DELETE')).toHaveLength(0);
});

test('revocation clears the offline copy and reconnect accepts only the same account', async ({
  calendar,
  google,
}) => {
  let p = calendar.page;
  google.events[google.account] = [sampleEvent('Book group', dateKey(), 19)];
  await connectCalendar(p);
  google.revoke = true;
  p = await calendar.restart();
  await expect(p.getByText('Check sync', { exact: true })).toBeVisible();
  await expect(p.locator('.event-row')).toHaveCount(0);
  await expect(button(p, 'Add event')).toHaveCount(0);
  await openCalendarSettings(p);
  await expect(top(p)).toContainText('new sign-in');
  google.revoke = false;
  google.account = 'devon@example.test';
  await action(p, 'Reconnect alex@example.test').click();
  await expect(top(p).getByRole('alert')).toContainText('same Google account');
  await expect(top(p)).not.toContainText('devon@example.test');
  google.account = 'alex@example.test';
  await action(p, 'Reconnect alex@example.test').click();
  await expect(top(p)).not.toContainText('new sign-in');
  await closeCalendarSettings(p);
  await expect(p.locator('.event-row')).toContainText('Book groupAlex');
});

test('a weekly Google series uses the household time zone and displays only Google’s expanded occurrences', async ({
  calendar,
  google,
}) => {
  const p = calendar.page;
  const today = dateKey();
  await connectCalendar(p);
  google.expandedSeries = [
    sampleEvent('Weekly hike', today, 10, 'abc_001'),
    sampleEvent('Weekly hike', addDays(today, 7), 10, 'abc_002'),
  ];
  await button(p, 'Add event').click();
  await field(p, 'Event name').fill('Weekly hike');
  await field(p, 'Start time').fill('10:00');
  await field(p, 'Repeat').selectOption('weekly');
  const last = addDays(today, 14);
  await field(p, 'Repeat until (optional)').fill(last);
  await action(p, 'Save to Google').click();
  await expect(p.locator('.event-row')).toHaveCount(1);
  const write = google.requests.find((r) => r.method === 'POST' && r.url.pathname.endsWith('/events'))!;
  const data = JSON.parse(write.body);
  expect(data.start.timeZone).toBe(Intl.DateTimeFormat().resolvedOptions().timeZone);
  expect(data.end.timeZone).toBe(data.start.timeZone);
  // Read the iCalendar timestamp independently. The cutoff must include the
  // last local second of the chosen day and no part of tomorrow.
  expect(data.recurrence).toHaveLength(1);
  const until = /^RRULE:FREQ=WEEKLY;UNTIL=(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z$/.exec(
    data.recurrence[0],
  );
  expect(until).toBeTruthy();
  const [, year, month, day, hour, minute, second] = until!.map(Number);
  const cutoff = Date.UTC(year, month - 1, day, hour, minute, second);
  expect(dateKey(new Date(cutoff))).toBe(last);
  expect(dateKey(new Date(cutoff + 1000))).toBe(addDays(last, 1));
  await button(p, 'Calendar for today').click();
  await button(p, 'Find an event').click();
  await expect(top(p).locator('.option-row')).toHaveCount(2);
});

test('an overnight event shows the local finish and retains its next-day end when edited', async ({
  calendar,
  google,
}) => {
  const p = calendar.page;
  const today = dateKey(),
    yesterday = addDays(today, -1);
  const train = sampleEvent('Night train', yesterday, 22);
  train.end = { dateTime: new Date(today + 'T04:30:00').toISOString() };
  const midnight = sampleEvent('Ends at midnight', yesterday, 23, 'bcd234');
  midnight.end = { dateTime: new Date(today + 'T00:00:00').toISOString() };
  google.events[google.account] = [train, midnight];
  await connectCalendar(p);
  await expect(p.locator('.event-row')).toHaveCount(1);
  await expect(p.locator('.event-row')).toContainText('Until 4:30 AM');
  await p.locator('.event-row').click();
  await action(p, 'Edit event').click();
  await expect(field(p, 'End date (optional)')).toHaveValue(today);
  await field(p, 'End time (optional)').fill('06:15');
  await action(p, 'Save to Google').click();
  await expect(p.locator('.event-row')).toContainText('Until 6:15 AM');
  expect(google.events[google.account][0].end.dateTime).toBe(
    new Date(today + 'T06:15:00').toISOString(),
  );
});

async function appointmentsFor(p: import('@playwright/test').Page, names: string[]) {
  await button(p, 'Settings').click();
  await action(p, 'Use my household').click();
  await field(p, 'Household name').fill('Our household');
  for (const [index, name] of names.entries()) {
    if (index) await action(p, 'Add person').click();
    await field(p, 'Person ' + (index + 1)).fill(name);
  }
  await action(p, 'Create household').click();
  await openCalendarSettings(p);
  await action(p, 'Choose client file').click();
  await action(p, 'Connect a Google account').click();
  await showCalendar(p, 'Alex’s calendar', names[0]);
  await closeCalendarSettings(p);
}

test('a named child is the only person shown for an appointment on a parent’s calendar', async ({
  calendar,
  google,
}) => {
  const p = calendar.page;
  const visit = 'Dentist appointment Claire';
  google.events[google.account] = [
    sampleEvent(visit, dateKey(), 10),
    sampleEvent('Groceries', dateKey(), 12, 'abc124'),
  ];
  await appointmentsFor(p, ['Christina', 'Claire']);
  await expect(p.locator('.event-row').filter({ hasText: visit }).locator('.badge')).toHaveText(
    'Claire',
  );
  await expect(p.locator('.event-row').filter({ hasText: 'Groceries' }).locator('.badge')).toHaveText(
    'Christina',
  );
  await p.getByText(visit).click();
  await expect(top(p)).toContainText('Alex’s calendar');
  await expect(top(p)).toContainText('Claire');
  await action(p, 'Close').click();
  await button(p, 'Family').click();
  await expect(p.getByRole('region', { name: 'Claire' })).toContainText(visit);
  await expect(p.getByRole('region', { name: 'Christina' })).not.toContainText(visit);
  expect(
    google.requests.filter((r) => r.url.pathname.includes('/calendars/') && r.method !== 'GET'),
  ).toHaveLength(0);
});

test('a unique close spelling can identify a child but short, embedded and ambiguous words stay with the calendar default', async ({
  calendar,
  google,
}) => {
  const p = calendar.page;
  const examples = [
    ['Dentist • Clarie', 'Claire'],
    ['Piano for CLÁIRE’s recital', 'Claire'],
    ['Dance – Clare', 'Claire'],
    ['Clairemont visit', 'Christina'],
    ['See Jo at the gym', 'Christina'],
    ['Lunch with Johan', 'Christina'],
    ['Pickup for Marina', 'Christina'],
    ['Pickup for Mariana', 'Mariana'],
    ['Doctor', 'Christina'],
  ];
  google.events[google.account] = examples.map(([summary], i) => ({
    ...sampleEvent(summary, dateKey(), 8 + i, 'aab12' + i),
    description: 'Claire',
    location: 'Claire',
  }));
  await appointmentsFor(p, ['Christina', 'Claire', 'Joan', 'Mariana', 'Marisa']);
  const rows = p.locator('.event-row');
  await expect(rows).toHaveCount(examples.length);
  expect(await rows.locator('.badge').allTextContents()).toEqual(examples.map(([, name]) => name));
});

test('an appointment can name two children once each and follows both filters without including the parent', async ({
  calendar,
  google,
}) => {
  const p = calendar.page;
  const outing = 'Claire & Ben — pick up Claire';
  google.events[google.account] = [sampleEvent(outing, dateKey(), 10)];
  await appointmentsFor(p, ['Christina', 'Claire', 'Ben']);
  await expect(p.locator('.event-row')).toHaveCount(1);
  expect(await p.locator('.event-row .badge').allTextContents()).toContain('Claire & Ben');
  await button(p, 'Calendar').click();
  await button(p, 'Agenda').click();
  for (const [label, visible] of [
    ['Christina', false],
    ['Claire', true],
    ['Ben', true],
  ] as const) {
    await button(p, label + ' and shared events').click();
    await expect(p.locator('.event-row').filter({ hasText: outing })).toHaveCount(visible ? 1 : 0);
  }
  await button(p, 'Everyone · shared events only').click();
  await expect(p.locator('.event-row')).toHaveCount(0);
  await button(p, 'Family').click();
  for (const name of ['Claire', 'Ben'])
    await expect(p.getByRole('region', { name })).toContainText(outing);
  await expect(p.getByRole('region', { name: 'Christina' })).not.toContainText(outing);
});

test('a familiar name and a unique first name work across restarts without changing the Google event', async ({
  calendar,
  google,
}) => {
  let p = calendar.page;
  const examples = [
    'Cici – appointment',
    'Music with Claire',
    'Mom & Cici',
    'Ben at 5',
    'Ben Smith at 6',
  ];
  google.events[google.account] = examples.map((title, i) =>
    sampleEvent(title, dateKey(), 8 + i, 'aab12' + i),
  );
  await appointmentsFor(p, ['Christina', 'Claire Baker', 'Ben Smith', 'Ben Jones']);
  await button(p, 'Family').click();
  for (const [name, aliases] of [
    ['Christina', 'Mom, Mama'],
    ['Claire Baker', 'Cici, Cece'],
  ]) {
    await p.getByTitle('Edit member ' + name).click();
    await expect(field(p, 'Other names (optional)')).toBeVisible({ timeout: 1600 });
    await field(p, 'Other names (optional)').fill(aliases);
    await action(p, 'Save changes').click();
  }
  p = await calendar.restart();
  await expect(p.locator('.event-row')).toHaveCount(examples.length);
  expect(await p.locator('.event-row .badge').allTextContents()).toEqual([
    'Claire Baker',
    'Claire Baker',
    'Christina & Claire Baker',
    'Christina',
    'Ben Smith',
  ]);
  expect(
    google.requests.filter((r) => r.url.pathname.includes('/calendars/') && r.method !== 'GET'),
  ).toHaveLength(0);
});

test('correct a title match on a view-only calendar for this display, keep it after refresh, then restore automatic matching', async ({
  calendar,
  google,
  folder,
}) => {
  let p = calendar.page;
  const school = 'school@group.calendar.google.com';
  google.events[school] = [sampleEvent('Visit Devon school', dateKey(), 10)];
  await configure(p);
  await action(p, 'Connect a Google account').click();
  await showCalendar(p, 'School calendar', 'Alex');
  await closeCalendarSettings(p);
  await expect(p.locator('.event-row .badge')).toHaveText('Devon');
  await p.locator('.event-row').click();
  await expect(action(p, 'Edit event')).toHaveCount(0);
  await expect(action(p, 'Show for')).toBeVisible({ timeout: 1600 });
  await action(p, 'Show for').click();
  await expect(top(p)).toContainText('Automatic · Devon');
  await top(p).getByRole('checkbox', { name: 'Alex', exact: true }).check();
  await action(p, 'Apply to display').click();
  await expect(top(p)).toContainText('Alex');
  await action(p, 'Close').click();
  await expect(p.locator('.event-row .badge')).toHaveText('Alex');
  google.events[school][0].summary = 'Tour Devon school';
  p = await calendar.restart();
  await expect(p.locator('.event-row')).toContainText('Tour Devon school');
  await expect(p.locator('.event-row .badge')).toHaveText('Alex');
  await p.locator('.event-row').click();
  await action(p, 'Show for').click();
  await top(p).getByRole('checkbox', { name: 'Automatic · Devon' }).check();
  await action(p, 'Apply to display').click();
  await action(p, 'Close').click();
  await expect(p.locator('.event-row .badge')).toHaveText('Devon');
  expect(
    google.requests.filter((r) => r.url.pathname.includes('/calendars/') && r.method !== 'GET'),
  ).toHaveLength(0);
  expect(await readFile(path.join(folder, 'Data', 'family.json'), 'utf8')).not.toContain(
    'Tour Devon school',
  );
});

test('show the display label before saving, keeping a child’s appointment visible under the parent’s Google calendar', async ({
  calendar,
  google,
}) => {
  const p = calendar.page;
  await appointmentsFor(p, ['Christina', 'Claire']);
  await button(p, 'Calendar').click();
  await button(p, 'Agenda').click();
  await button(p, 'Christina and shared events').click();
  await button(p, 'Add event').click();
  await field(p, 'Event name').fill('Dentist appointment Claire');
  await expect(top(p)).toContainText('Shown for Claire', { timeout: 1800 });
  await action(p, 'Save to Google').click();
  await expect(p.locator('.event-row .badge')).toHaveText('Claire');
  expect(google.events[google.account].map((e) => e.summary)).toEqual(['Dentist appointment Claire']);
  const writes = google.requests.filter(
    (r) => r.method === 'POST' && r.url.pathname.endsWith('/events'),
  );
  expect(writes).toHaveLength(1);
  expect(JSON.parse(writes[0].body)).not.toHaveProperty('attendees');
  expect(JSON.parse(writes[0].body)).not.toHaveProperty('extendedProperties');
});

test('a temporary Google quota limit keeps the last complete calendar and the next refresh restores editing', async ({
  calendar,
  google,
}) => {
  const p = calendar.page;
  google.events[google.account] = [sampleEvent('Family walk', dateKey(), 10)];
  await connectCalendar(p);
  google.listFailure = {
    status: 403,
    data: { error: { code: 403, errors: [{ domain: 'usageLimits', reason: 'userRateLimitExceeded' }] } },
  };
  await openCalendarSettings(p);
  await action(p, 'Refresh now').click();
  await expect(top(p)).toContainText('Google is busy', { timeout: 2400 });
  await expect(top(p)).toContainText('Offline copy');
  await closeCalendarSettings(p);
  await expect(p.locator('.event-row')).toContainText('Family walk');
  await expect(button(p, 'Add event')).toHaveCount(0);
  google.listFailure = undefined;
  google.events[google.account][0].summary = 'Family walk at the park';
  await openCalendarSettings(p);
  await action(p, 'Refresh now').click();
  await expect(top(p)).not.toContainText('Offline copy');
  await closeCalendarSettings(p);
  await expect(p.locator('.event-row')).toContainText('Family walk at the park');
  await expect(button(p, 'Add event')).toBeVisible();
});

test('an access token that expires early is renewed once for refresh or save without a second consent', async ({
  calendar,
  google,
}) => {
  const p = calendar.page;
  google.events[google.account] = [sampleEvent('Reminder', dateKey(), 8)];
  await connectCalendar(p);
  google.expired = 1;
  google.events[google.account][0].summary = 'Phone reminder';
  await openCalendarSettings(p);
  await action(p, 'Refresh now').click();
  await expect(action(p, 'Refresh now')).toBeEnabled();
  await closeCalendarSettings(p);
  await expect(p.locator('.event-row')).toContainText('Phone reminder', { timeout: 2800 });
  google.expired = 1;
  await button(p, 'Add event').click();
  await field(p, 'Event name').fill('Walk home');
  await action(p, 'Save to Google').click();
  await expect(p.locator('.event-rows')).toContainText('Walk home');
  expect(google.events[google.account].map((e) => e.summary)).toEqual(['Phone reminder', 'Walk home']);
  expect(google.requests.filter((r) => r.url.host === 'accounts.google.com')).toHaveLength(1);
  expect(
    google.requests.filter(
      (r) =>
        r.url.pathname === '/token' && new URLSearchParams(r.body).get('grant_type') === 'refresh_token',
    ),
  ).toHaveLength(2);
});

test('the setup guide opens only Google setup pages, and a client can be corrected before connecting', async ({
  calendar,
  google,
}) => {
  const p = calendar.page;
  await household(p);
  await openCalendarSettings(p);
  await expect(action(p, 'Google setup')).toBeVisible({ timeout: 2200 });
  await action(p, 'Google setup').click();
  await expect(top(p)).toContainText('Desktop app');
  await expect(top(p)).toContainText('Test users');
  const guides = [
    ['Create project', '/projectcreate'],
    ['Calendar API', '/apis/library/calendar-json.googleapis.com'],
    ['Photos Picker API', '/apis/library/photospicker.googleapis.com'],
    ['App details', '/auth/branding'],
    ['Audience', '/auth/audience'],
    ['Data access', '/auth/scopes'],
    ['Clients', '/auth/clients'],
  ];
  for (const [name, destination] of guides) {
    await action(p, name).click();
    await expect
      .poll(() => google.requests.at(-1)?.url.href)
      .toBe('https://console.cloud.google.com' + destination);
  }
  await action(p, 'Close').click();
  await action(p, 'Choose client file').click();
  await action(p, 'Google setup').click();
  await action(p, 'Change client file').click();
  await action(p, 'Close').click();
  await action(p, 'Connect a Google account').click();
  await expect(top(p)).toContainText('alex@example.test');
  await action(p, 'Google setup').click();
  await expect(action(p, 'Change client file')).toHaveCount(0);
  await action(p, 'Review Google access').click();
  await expect
    .poll(() => google.requests.at(-1)?.url.href)
    .toBe('https://myaccount.google.com/connections');
});

test('a confirmed write leaves the editor closed even when Windows cannot replace its offline copy', async ({
  calendar,
  google,
  folder,
}) => {
  const p = calendar.page;
  const { chmod } = await import('node:fs/promises');
  await connectCalendar(p);
  const bin = path.join(folder, 'Google', 'connections.bin');
  await button(p, 'Add event').click();
  await field(p, 'Event name').fill('Once only');
  await chmod(bin, 0o444);
  try {
    await action(p, 'Save to Google').click();
    await expect.poll(() => google.events[google.account]?.[0].summary).toBe('Once only');
    await expect(p.locator('dialog')).toHaveCount(0, { timeout: 2500 });
    await expect(p.locator('.event-row')).toContainText('Once only');
    await expect(p.getByRole('button', { name: /Check sync/ })).toBeVisible();
    await p.getByRole('button', { name: /Check sync/ }).click();
    await expect(top(p)).toContainText('Google confirmed the change');
  } finally {
    await chmod(bin, 0o666);
  }
  await action(p, 'Refresh now').click();
  await expect(top(p)).not.toContainText('Google confirmed the change');
  await action(p, 'Close').click();
  await expect(p.locator('.event-row')).toContainText('Once only');
  expect(
    google.requests.filter((r) => r.method === 'POST' && r.url.pathname.endsWith('/events')),
  ).toHaveLength(1);
});

test('the ten-minute refresh follows a changed title and withdraws editing when access changes while viewing an event', async ({
  calendar,
  google,
}) => {
  const p = calendar.page;
  const day = dateKey();
  const { freeze } = await import('./fixtures.ts');
  await freeze(p, day + 'T12:00:00');
  google.events[google.account] = [sampleEvent('Alex — cleaning', day, 14)];
  await connectCalendar(p);
  await p.locator('.event-row').click();
  await expect(action(p, 'Edit event')).toBeVisible();
  const before = google.requests.filter((r) => r.url.pathname.endsWith('/events')).length;
  google.personalRole = 'reader';
  google.events[google.account][0].summary = 'Devon — dental cleaning';
  await p.clock.fastForward(599000);
  expect(google.requests.filter((r) => r.url.pathname.endsWith('/events'))).toHaveLength(before);
  await p.clock.fastForward(1500);
  await expect(top(p)).toContainText('Devon — dental cleaning');
  await expect(top(p)).toContainText('View only');
  await expect(action(p, 'Edit event')).toHaveCount(0);
  await action(p, 'Close').click();
  await expect(button(p, 'Add event')).toHaveCount(0);
  await expect(p.locator('.event-row .badge')).toHaveText('Devon');
  google.listFailure = {
    status: 403,
    data: { error: { code: 403, errors: [{ reason: 'forbidden' }] } },
  };
  await p.locator('.event-row').click();
  await p.clock.fastForward(600000);
  await expect(top(p)).toHaveAccessibleName('Event unavailable');
  await expect(p.locator('body')).not.toContainText('dental cleaning');
});

test('abandoned consent, denial, and callbacks from an unrelated tab cannot add a Google account', async ({
  calendar,
  google,
}) => {
  const p = calendar.page;
  await configure(p);
  google.signIn = 'wait';
  await action(p, 'Connect a Google account').click();
  await expect.poll(() => google.requests.some((r) => r.url.host === 'accounts.google.com')).toBe(true);
  await action(p, 'Cancel sign-in').click();
  await expect(top(p).getByRole('alert')).toContainText('canceled');
  await expect(top(p)).not.toContainText(google.account);
  google.signIn = 'deny';
  await action(p, 'Connect a Google account').click();
  await expect(top(p).getByRole('alert')).toContainText('No account was added');
  expect(google.requests.some((r) => r.url.pathname === '/token')).toBe(false);
  google.signIn = 'wrong-state';
  await action(p, 'Connect a Google account').click();
  await expect(top(p)).toContainText(google.account);
  expect(google.requests.filter((r) => r.url.pathname === '/token')).toHaveLength(1);
});

test('a revoked calendar closes active editors and confirmation dialogs, while an outage preserves the draft', async ({
  calendar,
  google,
}) => {
  const p = calendar.page;
  const { freeze } = await import('./fixtures.ts');
  const today = dateKey();
  await freeze(p, today + 'T12:00:00');
  google.events[google.account] = [
    { ...sampleEvent('Private visit', today, 14), description: 'Personal directions' },
  ];
  await connectCalendar(p);
  await p.locator('.event-row').click();
  await action(p, 'Edit event').click();
  await field(p, 'Event name').fill('Adjusted appointment');
  google.listFailure = { status: 503 };
  await p.clock.fastForward(600000);
  await expect(p.getByRole('button', { name: /Check sync/, includeHidden: true })).toHaveCount(1);
  await expect(field(p, 'Event name')).toHaveValue('Adjusted appointment');
  await expect(action(p, 'Save to Google')).toBeDisabled({ timeout: 1600 });
  google.listFailure = undefined;
  await p.clock.fastForward(600000);
  await expect(action(p, 'Save to Google')).toBeEnabled();
  await action(p, 'Delete').click();
  await expect(top(p)).toContainText('Private visit');
  google.listFailure = {
    status: 403,
    data: { error: { code: 403, errors: [{ reason: 'forbidden' }] } },
  };
  await p.clock.fastForward(600000);
  await expect(p.locator('dialog')).toHaveCount(0);
  await expect(p.locator('body')).not.toContainText('Private visit');
  await expect(p.locator('body')).not.toContainText('Personal directions');
  expect(google.requests.some((r) => r.method === 'DELETE')).toBe(false);
});

test('while a save is in flight the original destination, title and date stay locked', async ({
  calendar,
  google,
}) => {
  const p = calendar.page;
  await connectCalendar(p);
  await button(p, 'Add event').click();
  await field(p, 'Event name').fill('One title');
  let finish!: () => void;
  google.holdWrite = new Promise<void>((resolve) => {
    finish = resolve;
  });
  try {
    await action(p, 'Save to Google').click();
    await expect
      .poll(() => google.requests.some((r) => r.method === 'POST' && r.url.pathname.endsWith('/events')))
      .toBe(true);
    for (const control of [
      field(p, 'Event name'),
      field(p, 'Google calendar'),
      action(p, 'Choose date'),
      action(p, 'Choose start time'),
      action(p, 'Cancel'),
    ]) {
      await expect(control).toBeDisabled({ timeout: 1300 });
    }
  } finally {
    finish();
  }
  await expect(p.locator('.event-row')).toContainText('One title');
  expect(google.events[google.account]).toHaveLength(1);
});

test('incomplete Google replies preserve the earlier schedule and corrected display labels', async ({
  calendar,
  google,
}) => {
  const p = calendar.page;
  google.events[google.account] = [sampleEvent('Park walk', dateKey(), 11)];
  await connectCalendar(p);
  await p.locator('.event-row').click();
  await action(p, 'Show for').click();
  await top(p).getByRole('checkbox', { name: 'Devon', exact: true }).check();
  await action(p, 'Apply to display').click();
  await action(p, 'Close').click();
  google.events[google.account][0].summary = 'Riverside walk';
  for (const incomplete of ['time', 'calendar', undefined] as const) {
    google.incomplete = incomplete;
    await openCalendarSettings(p);
    await action(p, 'Refresh now').click();
    await expect(action(p, 'Refresh now')).toBeEnabled();
    if (incomplete) await expect(top(p)).toContainText('incomplete', { timeout: 1800 });
    else await expect(top(p)).not.toContainText('Offline copy');
    await closeCalendarSettings(p);
    await expect(p.locator('.event-row')).toContainText(incomplete ? 'Park walk' : 'Riverside walk');
    await expect(p.locator('.event-row .badge')).toHaveText('Devon');
  }
});

test('an appointment spanning the repeated hour keeps its instants when the family changes just its title', async ({
  calendar,
  google,
}) => {
  const p = calendar.page;
  const { freeze } = await import('./fixtures.ts');
  const zone = await p.context().newCDPSession(p);
  try {
    await zone.send('Emulation.setTimezoneOverride', { timezoneId: 'America/Chicago' });
    await google.setSyncDay('2026-11-01');
    await freeze(p, '2026-11-01T18:00:00Z');
    const start = { dateTime: '2026-11-01T06:30:00Z' },
      end = { dateTime: '2026-11-01T07:30:00Z' };
    google.events[google.account] = [{ ...sampleEvent('Overnight duty', '2026-11-01'), start, end }];
    await connectCalendar(p);
    await p.locator('.event-row').click();
    await action(p, 'Edit event').click();
    await expect(field(p, 'Start time')).toHaveValue('01:30');
    await expect(field(p, 'End time (optional)')).toHaveValue('01:30');
    await field(p, 'Event name').fill('Night duty');
    await action(p, 'Save to Google').click();
    await expect(p.locator('dialog')).toHaveCount(0, { timeout: 2400 });
    const patch = google.requests.find((r) => r.method === 'PATCH')!;
    expect(JSON.parse(patch.body)).toEqual({ summary: 'Night duty' });
    await p.locator('.event-row').click();
    await action(p, 'Edit event').click();
    await field(p, 'Start time').fill('00:45');
    await action(p, 'Save to Google').click();
    await expect(p.locator('dialog')).toHaveCount(0);
    expect(new Date(google.events[google.account][0].end.dateTime!).toISOString()).toBe(
      '2026-11-01T07:30:00.000Z',
    );
  } finally {
    await zone.detach();
  }
});

test('an appointment outside the downloaded window carries a warning before it is saved in Google', async ({
  calendar,
  google,
}) => {
  const p = calendar.page;
  await connectCalendar(p);
  await button(p, 'Add event').click();
  await field(p, 'Event name').fill('Future plans');
  await field(p, 'Date').fill(addDays(dateKey(), 760));
  await expect(top(p)).toContainText('Outside the display range', { timeout: 1800 });
  await expect(top(p)).toContainText('Google Calendar');
  await field(p, 'Date').fill(dateKey());
  await expect(top(p)).not.toContainText('Outside the display range');
  await field(p, 'Date').fill(addDays(dateKey(), 760));
  await action(p, 'Save to Google').click();
  await expect(p.locator('dialog')).toHaveCount(0);
  expect(google.events[google.account]).toHaveLength(1);
  await expect(p.locator('body')).toContainText('Outside the display range');
  await openCalendarSettings(p);
  await action(p, 'Refresh now').click();
  await closeCalendarSettings(p);
  await button(p, 'Calendar').click();
  await button(p, 'Find an event').click();
  await expect(top(p)).not.toContainText('Future plans');
});

test('consent revoked during a save hides the protected appointment and requests sign-in', async ({
  calendar,
  google,
}) => {
  const p = calendar.page;
  google.events[google.account] = [
    { ...sampleEvent('School meeting', dateKey(), 12), description: 'Meeting notes' },
  ];
  await connectCalendar(p);
  await p.locator('.event-row').click();
  await action(p, 'Edit event').click();
  await field(p, 'Event name').fill('Changed meeting');
  google.expired = 1;
  google.revoke = true;
  await action(p, 'Save to Google').click();
  await expect(p.locator('dialog')).toHaveCount(0, { timeout: 3500 });
  await expect(p.locator('.event-row')).toHaveCount(0);
  await p.getByRole('button', { name: /Check sync/ }).click();
  await expect(action(p, 'Reconnect alex@example.test')).toBeVisible();
  expect(google.events[google.account][0].summary).toBe('School meeting');
});

test('a refresh on leap day keeps appointments inside the rolling Google window and excludes distant ones', async ({
  calendar,
  google,
}) => {
  const p = calendar.page;
  const { freeze } = await import('./fixtures.ts');
  await google.setSyncDay('2036-02-29');
  await freeze(p, '2036-02-29T12:00:00');
  google.events[google.account] = [
    sampleEvent('Past appointment', '2034-12-20', 14, 'abc10'),
    sampleEvent('Leap day appointment', '2036-02-29', 14, 'abc11'),
    sampleEvent('Future appointment', '2038-01-18', 14, 'abc12'),
  ];
  await connectCalendar(p);
  await expect(p.locator('.event-row')).toContainText('Leap day appointment');
  const query = google.requests.find((r) => r.url.pathname.endsWith('/events'))!.url.searchParams;
  expect(query.get('timeMin')).toBe('2035-02-27T00:00:00Z');
  expect(query.get('timeMax')).toBe('2037-08-31T00:00:00Z');
  await button(p, 'Calendar').click();
  await button(p, 'Find an event').click();
  await field(p, 'Search all events').fill('appointment');
  await expect(top(p).locator('.option-row')).toHaveCount(1);
  await action(p, 'Earlier').click();
  await expect(top(p).locator('.option-row')).toHaveCount(0);
});
