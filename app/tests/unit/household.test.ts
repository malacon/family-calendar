import assert from 'node:assert/strict';
import { test } from 'node:test';
import { blankCalendar, demoCalendar } from '../../src/domain/seed.ts';
import { parseCalendar, validated } from '../../src/domain/model.ts';
import { ingredientLines } from '../../src/domain/ingredients.ts';
import { addShopping } from '../../src/domain/shopping.ts';
import {
  addListItems,
  reviewListItems,
  clearMeal,
  due,
  homeChores,
  mealAt,
  mealName,
  nextMeal,
  planMeal,
  removeMember,
  removeRecipe,
  suggestedDinner,
  toggleChore,
} from '../../src/domain/planner.ts';

const today = '2026-12-22';

test('the Home meal prompt never edits an earlier dinner when no future meal remains', () => {
  const d = blankCalendar('Our home', ['Sam']);
  assert.equal(suggestedDinner(d, '2026-12-22', '18:30'), '2026-12-22');
  assert.equal(suggestedDinner(d, '2026-12-22', '18:31'), '2026-12-23');
  planMeal(d, {
    day: '2026-12-22',
    slot: 'Dinner',
    time: '16:30',
    title: 'Early supper',
    recipeId: null,
  });
  assert.equal(nextMeal(d, '2026-12-22', '17:30'), undefined);
  assert.equal(suggestedDinner(d, '2026-12-22', '17:30'), '2026-12-23');
});

test('the shopping review groups exact ingredients per meal, keeping distinct quantities separate', () => {
  const recipes = [
    { name: 'Supper', ingredients: ['1 cup rice', ' Rice ', 'rice', 'Black  beans'] },
    { name: 'Picnic', ingredients: ['RICE', 'black beans', '2 cups rice'] },
    { name: 'Picnic', ingredients: ['Rice'] },
  ];
  const lines = ingredientLines(recipes.map((recipe) => ({ recipe: { ...recipe, servings: null } })));
  assert.deepEqual(
    lines.map(({ name, sources }) => ({ name, sources: sources.map((s) => s.recipe) })),
    [
      { name: '1 cup rice', sources: ['Supper'] },
      { name: 'Rice', sources: ['Supper', 'Picnic', 'Picnic'] },
      { name: 'Black  beans', sources: ['Supper', 'Picnic'] },
      { name: '2 cups rice', sources: ['Picnic'] },
    ],
  );
});

test('a shared chore has the same identity and completion on both screens across reloads', () => {
  const d = demoCalendar(today);
  const shown = homeChores(d, today);
  assert.equal(shown.length, 3);
  const unpinned = structuredClone(d);
  unpinned.chores.forEach((c) => (c.pinned = false));
  assert.equal(homeChores(unpinned, today).length, 0);
  assert.ok(unpinned.chores.some((c) => due(c, today)));
  const item = shown.find((c) => !c.doneOn)!;
  toggleChore(d, item.id, today);
  const restored = parseCalendar(JSON.stringify(d));
  assert.equal(restored.chores.find((c) => c.id === item.id)?.doneOn, today);
  assert.equal(homeChores(restored, today).filter((c) => c.doneOn === today).length, 2);
  toggleChore(restored, item.id, today);
  assert.equal(homeChores(restored, today).filter((c) => c.doneOn === today).length, 1);
  assert.equal(due(item, '2026-12-23'), true);
  assert.equal(due({ ...item, repeat: 'once' }, '2026-12-23'), false);
  assert.equal(due({ ...item, repeat: 'weekly' }, '2026-12-29'), true);
  assert.equal(due({ ...item, repeat: 'weekdays' }, '2026-12-26'), false);
});

test('the upcoming meal changes at the right minute and never suggests a past meal', () => {
  const d = demoCalendar(today);
  assert.equal(mealName(d, nextMeal(d, today, '18:30')!), 'Lemon chicken & potatoes');
  assert.equal(nextMeal(d, today, '18:31')?.day, '2026-12-23');
  planMeal(d, { day: today, slot: 'Lunch', recipeId: null, title: 'Sandwiches', time: '12:00' });
  assert.equal(nextMeal(d, today, '11:59')?.slot, 'Lunch');
  planMeal(d, { day: today, slot: 'Dinner', recipeId: d.recipes[0].id, title: '', time: '17:00' });
  assert.equal(mealName(d, nextMeal(d, today, '12:01')!), 'Penne marinara');
  removeRecipe(d, d.recipes[0].id);
  const saved = validated(d);
  assert.equal(mealAt(saved, today, 'Dinner')?.title, 'Penne marinara');
  assert.equal(mealAt(saved, today, 'Dinner')?.recipeId, null);
  clearMeal(saved, today, 'Dinner');
  assert.equal(nextMeal(saved, today, '12:01')?.day, '2026-12-23');
  assert.equal(nextMeal(saved, '2027-01-01', '00:00'), undefined);
});

test('ingredient selection avoids duplicates, restores checked items and keeps quantities', () => {
  const d = demoCalendar(today);
  const recipe = {
    name: 'Picnic',
    servings: null,
    ingredients: ['  apples  ', 'Lemons', 'Garlic', 'Garlic', '  '],
  };
  addShopping(d, ingredientLines([{ recipe }]));
  assert.equal(d.lists[0].items.length, 9);
  assert.equal(d.lists[0].items.find((i) => i.title === 'Apples')?.done, false);
  assert.equal(d.lists[0].items.find((i) => i.title === 'Lemons')?.quantity, '3');
});

test('several list entries share one review and prefer a matching open row over a completed one', () => {
  const d = demoCalendar(today);
  const list = d.lists[0];
  const apples = list.items.find((i) => i.title === 'Apples')!;
  list.items.push({ ...apples, id: 'extra', done: false });
  const lines = ['apples', ' APPLES  ', ' milk ', '', 'White   beans', 'white beans', 'salsa'];
  const before = structuredClone(list);
  const result = reviewListItems(list, lines);
  assert.equal(result.present, 2);
  assert.equal(result.reopen.size, 0);
  assert.deepEqual(result.add, ['White   beans', 'salsa']);
  assert.deepEqual(list, before);
  addListItems(list, lines, 'Pantry');
  assert.equal(list.items.length, before.items.length + 2);
  assert.equal(apples.done, true);
  assert.equal(list.items.at(-1)?.group, 'Pantry');
  assert.equal(list.items.at(-1)?.title, 'salsa');
});

test('a new household starts empty and member reassignment preserves linked entries', () => {
  const blank = blankCalendar('Our home', ['Pat', 'Kai']);
  assert.equal(blank.events.length + blank.chores.length + blank.meals.length + blank.recipes.length, 0);
  assert.equal(blank.lists[0].items.length, 0);
  assert.equal(blank.preferences.idleMinutes, 2);
  const d = demoCalendar(today);
  const [a, b] = d.members;
  removeMember(d, a.id, b.id);
  assert.ok(!d.chores.some((c) => c.personId === a.id));
  assert.equal(d.events[0].personId, b.id);
  assert.equal(validated(d).members.length, 2);
});

test('invalid dates, duplicate IDs, dangling assignments and malformed backups are rejected', () => {
  const d = demoCalendar(today);
  assert.throws(() => parseCalendar('{"vers'));
  assert.throws(() => validated({ ...d, version: 2 }));
  assert.throws(() => validated({ ...d, members: [d.members[0], d.members[0]] }));
  assert.throws(() => validated({ ...d, events: [{ ...d.events[0], day: '2026-02-29' }] }));
  assert.throws(() => validated({ ...d, events: [{ ...d.events[0], personId: 'unknown' }] }));
  assert.throws(() => validated({ ...d, recipes: [] }));
  assert.throws(() => validated({ ...d, photos: [{ id: '../file', caption: '' }] }));
});
