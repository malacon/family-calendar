import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import { test, expect, action, button, freeze, nav, top } from './fixtures.ts';
import { blankCalendar } from '../../src/domain/seed.ts';
import { addDays, padded } from '../../src/domain/dates.ts';
import { validated } from '../../src/domain/model.ts';

const day = '2027-08-31';
const names = Array.from({ length: 12 }, (_, i) => 'Person ' + (i + 1) + ' Montgomery-Thompson');

function busyHousehold() {
  const data = blankCalendar('A household with many commitments', names);
  data.events = Array.from({ length: 27 }, (_, i) => ({
    id: 'event-' + i,
    title: 'Appointment ' + i + ' with friends at the other end of town',
    day,
    personId: i % 4 ? data.members[i % 12].id : null,
    time: padded(Math.floor(i / 2) + 4) + (i % 2 ? ':30' : ':00'),
    end: null,
    lastDay: null,
    location: 'The large building on the east side of the road',
    notes: 'Bring the whole family',
    repeat: 'daily',
    until: null,
    skip: [],
  }));
  data.chores = data.members.flatMap((member, j) =>
    Array.from({ length: 5 }, (_, i) => ({
      id: 'chore-' + j + '-' + i,
      title: 'Task ' + (5 * j + i) + ' with an extended name for the household to read',
      personId: member.id,
      start: day,
      repeat: 'daily' as const,
      doneOn: null,
      pinned: true,
    })),
  );
  data.lists[0].items = Array.from({ length: 60 }, (_, i) => ({
    id: 'item-' + i,
    title: 'Whole grain bread for breakfast and lunches, number ' + i,
    quantity: '2 large loaves',
    group: i % 2 ? 'Bakery' : 'Pantry',
    done: false,
  }));
  data.meals = Array.from({ length: 7 }, (_, i) => ({
    day: addDays(day, i),
    slot: 'Dinner',
    time: '18:00',
    recipeId: null,
    title: 'Wild mushroom risotto with olive oil, garlic, rosemary and a pile of garden vegetables',
  }));
  return validated(data);
}

test('a full house can reach the next event, final family member, last chore and list item', async ({
  calendar,
  folder,
}) => {
  const p = calendar.page;
  const d = busyHousehold();
  await p.setViewportSize({ width: 1093, height: 614 });
  await writeFile(path.join(folder, 'Data', 'demo.json'), JSON.stringify(d));
  await freeze(p, day + 'T10:45:00');
  const next = p.locator('.event-row').filter({ has: p.locator('.up-next') });
  await expect(next).toContainText('11:00 AM');
  await expect(next).toBeInViewport({ ratio: 0.98 });
  const last = p.locator('.home-chores .check').last();
  await last.getByRole('checkbox').check();
  await expect(p.locator('.home-chores')).toContainText('1 of 60 done');
  await nav(p, 'Family');
  const final = p.getByRole('region', { name: names.at(-1), exact: true });
  for (let n = 0; n < 9; n++) await button(p, 'Next member').click();
  await expect(final).toBeInViewport({ ratio: 0.98 });
  await expect(final).toContainText('1 of 5 done');
  await expect(final.getByRole('checkbox').last()).toBeChecked();
  await nav(p, 'Calendar');
  await button(p, names.at(-1) + ' and shared events').click();
  await expect(button(p, 'Show all')).toBeInViewport({ ratio: 0.95 });
  await button(p, 'Show all').click();
  await p.locator('.month-cell[aria-current=date]').click();
  await expect(top(p).locator('.event-row')).toHaveCount(27);
  await top(p).locator('.event-row').last().click();
  await action(p, 'Just this event').click();
  await expect(top(p).getByLabel('Event name')).toHaveValue(d.events[26].title);
  await action(p, 'Cancel').click();
  await action(p, 'Close').click();
  await nav(p, 'Lists');
  await p.getByRole('checkbox', { name: /number 59 / }).check();
  await expect(p.locator('.list-detail .panel-heading')).toContainText('59 left');
  await nav(p, 'Home');
  await expect(p.locator('.next-meal')).toContainText(d.meals[0].title);
  await p.locator('.next-meal').click();
  await expect(p.locator('.meal-hero')).toContainText(d.meals[0].title);
});
