import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { parseCalendar } from '../../src/domain/model.ts';
import { test, expect, button, action, field, household, nav, top } from './fixtures.ts';

test('Demo shows details without an edit or add action at every calendar entry point', async ({
  calendar,
}) => {
  const p = calendar.page;
  async function noWriteActions() {
    await expect(
      p.getByRole('button', {
        name: /^(Event|Add (an )?event.*|New event.*|Edit event|Save changes|Delete|Just this event|Entire series)$/i,
      }),
    ).toHaveCount(0);
    await expect(p.getByLabel('Event name')).toHaveCount(0);
  }
  async function details() {
    await expect(top(p)).toHaveAccessibleName('Dentist appointment');
    await expect(top(p)).toContainText('View only');
    await expect(top(p)).toContainText('8:15 AM');
    await expect(top(p)).toContainText('Craig');
    await noWriteActions();
    await action(p, 'Close').click();
  }
  await noWriteActions();
  await p.locator('.event-row').filter({ hasText: 'Dentist' }).click();
  await details();
  await nav(p, 'Calendar');
  await noWriteActions();
  await p.locator('.month-cell[aria-current=date]').click();
  await noWriteActions();
  await top(p).getByText('Dentist appointment').click();
  await details();
  await action(p, 'Close').click();
  await button(p, 'Week').click();
  await noWriteActions();
  await p.locator('.week-tag').filter({ hasText: 'Dentist' }).click();
  await details();
  await button(p, 'Agenda').click();
  await noWriteActions();
  await p.locator('.event-row').filter({ hasText: 'Dentist' }).click();
  await details();
  await button(p, 'Find an event').click();
  await field(p, 'Search all events').fill('Dentist');
  await top(p).locator('.option-row').click();
  await details();
  await nav(p, 'Home');
  await p.getByRole('checkbox', { name: /Unload dishwasher/ }).check();
  await expect(p.locator('.home-chores')).toContainText('2 of 3 done');
});

test('an upgrade keeps earlier entries for reference without making a local household calendar', async ({
  calendar,
  folder,
}) => {
  let p = calendar.page;
  await household(p);
  const file = path.join(folder, 'Data', 'family.json');
  const saved = parseCalendar(await readFile(file, 'utf8'));
  const sample = parseCalendar(await readFile(path.join(folder, 'Data', 'demo.json'), 'utf8'));
  saved.events.push({
    ...sample.events.find((e) => e.title === 'Dentist appointment')!,
    personId: saved.members[0].id,
    title: 'Before the upgrade',
  });
  await writeFile(file, JSON.stringify(saved));
  p = await calendar.restart();
  await expect(p.getByRole('navigation')).toBeVisible();
  await expect(p.getByText('Before the upgrade')).toHaveCount(0);
  await nav(p, 'Calendar');
  await button(p, 'Find an event').click();
  await expect(top(p)).toContainText('No matching events');
  await action(p, 'Close').click();
  await nav(p, 'Home');
  await button(p, 'Settings').click();
  await top(p)
    .getByRole('button', { name: /Earlier on this PC/ })
    .click();
  await top(p).getByText('Before the upgrade').click();
  await expect(top(p)).toContainText('View only');
  await expect(top(p)).toContainText('Alex');
  await expect(top(p).getByRole('button')).toHaveCount(1);
  expect(parseCalendar(await readFile(file, 'utf8')).events).toEqual(saved.events);
});
