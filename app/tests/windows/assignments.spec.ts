import { dateKey } from '../../src/domain/dates.ts';
import { closeCalendarSettings, configure, connectCalendar, sampleEvent, test } from '../google.ts';
import { action, button, expect, field, top } from './fixtures.ts';

test('one calendar can belong to two people while a clear title still takes precedence', async ({
  calendar,
  google,
}) => {
  let p = calendar.page;
  google.events[google.account] = [
    sampleEvent('Swim lesson', dateKey(), 10),
    sampleEvent('Devon at the dentist', dateKey(), 12, 'def456'),
  ];
  await configure(p);
  await action(p, 'Connect a Google account').click();
  await action(p, 'Add Alex’s calendar').click();
  const defaults = top(p).getByRole('group', { name: 'Show events for' });
  for (const name of ['Alex', 'Devon'])
    await defaults.getByRole('checkbox', { name, exact: true }).check();
  await expect(defaults.getByRole('checkbox', { name: 'Everyone' })).not.toBeChecked();
  await action(p, 'Show calendar').click();
  await expect(top(p)).toContainText('Alex & Devon');
  await closeCalendarSettings(p);
  p = await calendar.restart();
  const rows = p.locator('.event-row');
  await expect(rows.locator('.badge')).toHaveText(['Alex & Devon', 'Devon']);
  const stripe = await rows
    .first()
    .locator('.event-stripe')
    .evaluate((el) => getComputedStyle(el).backgroundImage);
  await button(p, 'Calendar').click();
  for (const name of ['Alex', 'Devon']) {
    const color = await button(p, name + ' and shared events')
      .locator('i')
      .evaluate((el) => getComputedStyle(el).backgroundColor);
    expect(stripe).toContain(color);
  }
  await button(p, 'Agenda').click();
  await button(p, 'Alex and shared events').click();
  await expect(rows).toHaveCount(1);
  await expect(rows).toContainText('Swim lesson');
  await button(p, 'Devon and shared events').click();
  await expect(rows).toHaveCount(2);
  await button(p, 'Everyone · shared events only').click();
  await expect(rows).toHaveCount(0);
  expect(google.requests.some((r) => r.url.pathname.includes('/calendars/') && r.method !== 'GET')).toBe(
    false,
  );
});

test('label a whole series for two people, keep one exception and return it to the series after restart', async ({
  calendar,
  google,
}) => {
  let p = calendar.page;
  google.events[google.account] = [10, 16].map((hour) => ({
    ...sampleEvent('Rehearsal', dateKey(), hour, 'parent123_' + hour),
    recurringEventId: 'parent123',
  }));
  await connectCalendar(p);
  const label = async (nth: number, entire: boolean, names: string[]) => {
    await p.locator('.event-row').nth(nth).click();
    await action(p, 'Show for').click();
    if (entire) await field(p, 'Apply to').selectOption('series');
    for (const name of names) await top(p).getByRole('checkbox', { name, exact: true }).check();
    await action(p, 'Apply to display').click();
    await action(p, 'Close').click();
  };
  await label(0, true, ['Alex', 'Devon']);
  await expect(p.locator('.event-row .badge')).toHaveText(['Alex & Devon', 'Alex & Devon']);
  await label(1, false, ['Everyone']);
  p = await calendar.restart();
  await expect(p.locator('.event-row .badge')).toHaveText(['Alex & Devon', 'Everyone']);
  await label(1, false, ['Automatic · Alex & Devon']);
  await expect(p.locator('.event-row .badge')).toHaveText(['Alex & Devon', 'Alex & Devon']);
  expect(google.requests.some((r) => r.url.pathname.includes('/calendars/') && r.method !== 'GET')).toBe(
    false,
  );
});

test('choose people while creating or editing a series without sending names or invitations to Google', async ({
  calendar,
  google,
}) => {
  let p = calendar.page;
  google.events[google.account] = [];
  google.expandedSeries = [sampleEvent('Band practice', dateKey(), 16, 'weekly123_a')];
  await connectCalendar(p);
  await button(p, 'Add event').click();
  await field(p, 'Event name').fill('Band practice');
  await field(p, 'Repeat').selectOption('weekly');
  await action(p, 'Show for').click();
  for (const name of ['Alex', 'Devon'])
    await top(p).getByRole('checkbox', { name, exact: true }).check();
  await expect(top(p)).toContainText('Shown for Alex & Devon');
  await action(p, 'Save to Google').click();
  await expect(p.locator('.event-row .badge')).toHaveText('Alex & Devon');
  const create = google.requests.find((r) => r.method === 'POST' && r.url.pathname.endsWith('/events'))!;
  expect(Object.keys(JSON.parse(create.body)).sort()).toEqual([
    'description',
    'end',
    'id',
    'location',
    'recurrence',
    'start',
    'summary',
  ]);
  await p.locator('.event-row').click();
  // The details and the series editor both have a "Show for" button.
  // An early second tap must not open an occurrence picker during the fetch.
  let release!: () => void;
  google.holdSeries = new Promise<void>((resolve) => {
    release = resolve;
  });
  try {
    await action(p, 'Edit series').click();
    await expect(action(p, 'Loading…')).toBeVisible();
    await expect(action(p, 'Show for')).toBeDisabled({ timeout: 1800 });
  } finally {
    release();
  }
  await expect(top(p)).toHaveAccessibleName('Edit series');
  await action(p, 'Show for').click();
  await expect(top(p).getByRole('checkbox', { name: 'Devon', exact: true })).toBeChecked();
  await top(p).getByRole('checkbox', { name: 'Alex', exact: true }).uncheck();
  await field(p, 'Location (optional)').fill('Hall');
  await action(p, 'Save series').click();
  await action(p, 'Update series').click();
  await expect(p.locator('dialog[open]')).toHaveCount(0);
  await expect(p.locator('.event-row .badge')).toHaveText('Devon');
  const edits = google.requests.filter((r) => r.method === 'PATCH');
  expect(edits).toHaveLength(1);
  expect(JSON.parse(edits[0].body)).toEqual({ location: 'Hall' });
  p = await calendar.restart();
  await expect(p.locator('.event-row .badge')).toHaveText('Devon');
});

test('editing only the people on an event with guests is a local change', async ({
  calendar,
  google,
}) => {
  const p = calendar.page;
  google.events[google.account] = [
    { ...sampleEvent('Practice', dateKey(), 14), attendees: [{ responseStatus: 'accepted' }] },
  ];
  await connectCalendar(p);
  await p.locator('.event-row').click();
  await action(p, 'Edit event').click();
  await action(p, 'Show for').click();
  for (const name of ['Alex', 'Devon'])
    await top(p).getByRole('checkbox', { name, exact: true }).check();
  await action(p, 'Save to Google').click();
  await expect(p.locator('dialog')).toHaveCount(0);
  await expect(p.locator('.event-row .badge')).toHaveText('Alex & Devon');
  await expect(p.locator('body')).toContainText('Updated on this display');
  expect(
    google.requests.filter((r) => r.url.pathname.includes('/calendars/') && r.method !== 'GET'),
  ).toHaveLength(0);
});
