import { connectedTest, sampleEvent } from '../google.ts';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { test, expect, button, action, field, freeze, nav, top, tap } from './fixtures.ts';
import { parseCalendar } from '../../src/domain/model.ts';
import { dateKey, fmt } from '../../src/domain/dates.ts';

test('month and week move across the year, retain the selected date and handle leap days', async ({
  calendar,
}) => {
  const p = calendar.page;
  await freeze(p, '2027-12-31T15:12:00');
  await nav(p, 'Calendar');
  const title = p.getByRole('heading', { level: 1 });
  await expect(title).toHaveText('December 2027');
  await button(p, 'Next month').click();
  await expect(title).toHaveText('January 2028');
  await expect(p.locator('.month-cell.selected')).toHaveAttribute('data-day', '2028-01-31');
  await button(p, 'Next month').click();
  await expect(p.locator('.month-cell.selected')).toHaveAttribute('data-day', '2028-02-29');
  await button(p, 'Next month').click();
  await expect(p.locator('.month-cell.selected')).toHaveAttribute('data-day', '2028-03-31');
  await button(p, 'Today').click();
  await button(p, 'Week').click();
  await expect(title).toHaveText('Dec 26, 2027 – Jan 1, 2028');
  await button(p, 'Next week').click();
  await expect(title).toHaveText('Jan 2 – 8, 2028');
  await button(p, 'Previous week').click();
  await button(p, 'Expand').click();
  await expect(p.getByRole('navigation')).toHaveCount(0);
  await p.keyboard.press('Escape');
  await expect(p.getByRole('navigation')).toBeVisible();
  await button(p, 'Agenda').click();
  await p.getByTitle('Go to date').click();
  await field(p, 'Date').fill('2028-02-29');
  await action(p, 'Go to date').click();
  await expect(p.locator('.agenda-details h2')).toHaveText('Tuesday, February 29');
  await expect(p.locator('.agenda-days [aria-pressed=true]')).toHaveAccessibleName(
    'Tuesday, February 29, 2028',
  );
  await button(p, 'Month').click();
  await expect(p.locator('[data-day="2028-02-29"]')).toBeVisible();
});

connectedTest(
  'add, move and delete an appointment through Home and Agenda, including restart',
  async ({ calendar, folder }) => {
    let p = calendar.page;
    await button(p, 'Add event').click();
    await field(p, 'Event name').fill('Haircut & lunch <A>');
    await field(p, 'Start time').fill('11:15');
    await field(p, 'End time (optional)').fill('12:45');
    await expect(field(p, 'Google calendar').locator('option:checked')).toHaveText('Alex’s calendar');
    await field(p, 'Location (optional)').fill('Downtown');
    await field(p, 'Notes (optional)').fill('Bring book\n2nd floor');
    await action(p, 'Save to Google').click();
    const name = 'Haircut & lunch <A>';
    await expect(p.locator('.event-row').filter({ hasText: name })).toContainText('Alex');
    await expect(p.locator('.event-row').filter({ hasText: name })).toContainText('11:15 AM');
    p = await calendar.restart();
    await p.locator('.event-row').filter({ hasText: name }).click();
    await action(p, 'Edit event').click();
    await expect(field(p, 'Notes (optional)')).toHaveValue('Bring book\n2nd floor');
    await field(p, 'Date').fill('2028-02-29');
    await field(p, 'Event name').fill('Leap day haircut');
    await action(p, 'Save to Google').click();
    await expect(p.locator('dialog')).toHaveCount(0);
    await expect(p.locator('.event-row').filter({ hasText: name })).toHaveCount(0);
    await button(p, 'Calendar for today').click();
    await p.getByTitle('Go to date').click();
    await field(p, 'Date').fill('2028-02-29');
    await action(p, 'Go to date').click();
    await expect(p.locator('.agenda-details')).toContainText('Downtown');
    await p.locator('.event-row').filter({ hasText: 'Leap day haircut' }).click();
    await action(p, 'Edit event').click();
    await action(p, 'Delete').click();
    await action(p, 'Delete from Google').click();
    await expect(p.locator('dialog')).toHaveCount(0);
    const saved = parseCalendar(await readFile(path.join(folder, 'Data', 'family.json'), 'utf8'));
    expect(saved.events.some((e) => e.title.includes('haircut'))).toBe(false);
  },
);

connectedTest(
  'all-day ranges span New Year and weekly series can skip one date',
  async ({ calendar, google }) => {
    const p = calendar.page;
    await google.setSyncDay('2027-12-30');
    await freeze(p, '2027-12-30T12:30:00');
    await nav(p, 'Calendar');
    await button(p, 'Add event').click();
    await field(p, 'Event name').fill('Cabin trip');
    await field(p, 'All day').check();
    await field(p, 'Last day (optional)').fill('2028-01-02');
    await action(p, 'Save to Google').click();
    await expect(p.locator('[data-day="2027-12-31"]')).toContainText('Cabin trip');
    await button(p, 'Next month').click();
    await expect(p.locator('[data-day="2028-01-02"]')).toContainText('Cabin trip');
    await expect(p.locator('[data-day="2028-01-03"]')).not.toContainText('Cabin trip');
    await p.locator('[data-day="2028-01-02"]').click();
    await top(p).getByText('Cabin trip').click();
    await action(p, 'Edit event').click();
    await field(p, 'Notes (optional)').fill('Bring boots');
    await action(p, 'Save to Google').click();
    await top(p).getByText('Cabin trip').click();
    await action(p, 'Edit event').click();
    await action(p, 'Delete').click();
    await expect(top(p)).toHaveAccessibleName('Delete all days of this event?');
    await expect(top(p)).toContainText('Dec 30, 2027 through Jan 2, 2028');
    await action(p, 'Cancel').click();
    await action(p, 'Cancel').click();
    await action(p, 'Close').click();
    await expect(p.locator('.month-cell.selected')).toHaveAttribute('data-day', '2028-01-02');
    await p.locator('[data-day="2028-01-05"]').click();
    google.expandedSeries = ['05', '12', '19', '26'].map((n, i) =>
      sampleEvent('Instrument lesson', '2028-01-' + n, 16.75, 'abc' + i),
    );
    await action(p, 'Add event').click();
    await field(p, 'Event name').fill('Instrument lesson');
    await field(p, 'Start time').fill('16:45');
    await field(p, 'Repeat').selectOption('weekly');
    await field(p, 'Repeat until (optional)').fill('2028-01-26');
    await action(p, 'Save to Google').click();
    await expect(top(p)).toContainText('Instrument lesson');
    await action(p, 'Close').click();
    await p.locator('[data-day="2028-01-12"]').click();
    await top(p).getByText('Instrument lesson').click();
    await action(p, 'Edit occurrence').click();
    await field(p, 'Date').fill('2028-01-13');
    await field(p, 'Event name').fill('Makeup lesson');
    await action(p, 'Save to Google').click();
    await expect(top(p)).toContainText('No events planned');
    await action(p, 'Close').click();
    await expect(p.locator('[data-day="2028-01-12"]')).not.toContainText('Instrument lesson');
    await expect(p.locator('[data-day="2028-01-13"]')).toContainText('Makeup lesson');
    await expect(p.locator('[data-day="2028-01-19"]')).toContainText('Instrument lesson');
    await button(p, 'Week').click();
    await expect(p.locator('.week-tag').filter({ hasText: 'Makeup lesson' })).toContainText('4:45 PM');
  },
);

test('month overflow count opens every event and change to 24-hour Monday week survives restart', async ({
  calendar,
}) => {
  let p = calendar.page;
  await p.setViewportSize({ width: 1366, height: 685 });
  await nav(p, 'Calendar');
  const cell = p.locator('[aria-current=date].month-cell');
  await expect(cell.locator('.more-events')).toBeVisible();
  const displayed = await cell.locator('.event-tag').count();
  expect(Number((await cell.locator('.more-events').innerText()).slice(1)) + displayed).toBe(4);
  const box = (await cell.boundingBox())!;
  await tap(p, box.x + 30, box.y + 25);
  await expect(top(p).locator('.event-row')).toHaveCount(4);
  await p.keyboard.press('Escape');
  await nav(p, 'Home');
  await button(p, 'Settings').click();
  await top(p).getByText('Display & time').click();
  await field(p, 'Week starts on').selectOption('1');
  await field(p, 'Clock').selectOption('24');
  await action(p, 'Save').click();
  await expect(top(p)).toHaveAccessibleName('Settings');
  await action(p, 'Close').click();
  p = await calendar.restart();
  await expect(p.locator('.event-row').first()).toContainText('08:15');
  await expect(p.locator('.week-strip button').first()).toContainText('Mon');
  await nav(p, 'Calendar');
  await button(p, 'Week').click();
  await expect(p.locator('.week-day').first()).toContainText('Monday');
  await expect(p.getByRole('region', { name: fmt(dateKey()) })).toContainText('16:45');
});

test('person filters follow calendar modes, include shared events, and clear on navigation', async ({
  calendar,
}) => {
  const p = calendar.page;
  await nav(p, 'Calendar');
  const sam = button(p, 'Sam and shared events');
  const box = (await sam.boundingBox())!;
  await tap(p, box.x + 20, box.y + 20);
  await expect(sam).toHaveAttribute('aria-pressed', 'true');
  const today = p.locator('.month-cell[aria-current=date]');
  await expect(today).toHaveAttribute('aria-description', /2 events$/);
  await today.click();
  await expect(top(p)).toContainText('Sam and shared events');
  await expect(top(p).locator('.event-row')).toHaveCount(2);
  await expect(top(p)).toContainText('Family dinner');
  await action(p, 'Close').click();
  await button(p, 'Week').click();
  await expect(p.locator('.week-column[aria-current=date] .week-tag')).toHaveCount(2);
  await button(p, 'Agenda').click();
  await expect(p.locator('.event-rows')).toContainText('Soccer practice');
  await expect(p.locator('.event-rows')).not.toContainText('Dentist');
  await button(p, 'Everyone · shared events only').click();
  await expect(p.locator('.event-row')).toHaveCount(1);
  await button(p, 'Show all').click();
  await expect(p.locator('.event-row')).toHaveCount(4);
  await sam.click();
  await nav(p, 'Home');
  await expect(p.locator('.event-row')).toHaveCount(4);
  await button(p, 'Calendar for today').click();
  await expect(p.locator('.event-row')).toHaveCount(4);
});

connectedTest(
  'event search reaches a recurring occurrence from a different filter and preserves the series',
  async ({ calendar, google }) => {
    const p = calendar.page;
    google.events[google.account] = ['2027-08-30', '2027-09-06', '2027-09-13'].map((day, i) => ({
      ...sampleEvent('Pottery lessons', day, 16, 'abc' + i),
      recurringEventId: 'abc123',
      location: 'Café studio',
      description: 'Apron and clay',
    }));
    await google.setSyncDay('2027-09-02');
    await freeze(p, '2027-09-02T10:10:00');
    await nav(p, 'Calendar');
    await expect(p.getByText('Google calendars', { exact: true })).toBeVisible();
    await button(p, 'Devon and shared events').click();
    await button(p, 'Find an event').click();
    await field(p, 'Search all events').fill('cafe apron ALEX');
    await expect(top(p).locator('.option-row')).toHaveCount(2);
    await expect(top(p).locator('.option-row').first()).toContainText('Sep 6, 2027');
    await action(p, 'Earlier').click();
    await expect(top(p).locator('.option-row')).toContainText('Aug 30, 2027');
    await action(p, 'From today').click();
    await top(p).locator('.option-row').first().click();
    await action(p, 'Edit occurrence').click();
    await expect(field(p, 'Date')).toHaveValue('2027-09-06');
    await field(p, 'Event name').fill('Make-up class');
    await action(p, 'Save to Google').click();
    await expect(p.locator('.agenda-details')).toContainText('Make-up class');
    await expect(button(p, 'Show all')).toHaveCount(0);
    await button(p, 'Find an event').click();
    await field(p, 'Search all events').fill('Pottery');
    await expect(top(p).locator('.option-row')).toContainText('Sep 13, 2027');
    await field(p, 'Search all events').fill('thereisnomatch');
    await expect(top(p).getByRole('status')).toContainText('No matching events');
    await action(p, 'Close').click();
  },
);
