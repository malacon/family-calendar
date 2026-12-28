import path from 'node:path';
import { readdir } from 'node:fs/promises';
import { test, expect, button, action, field, freeze, household, nav, top } from './fixtures.ts';
import { addDays, dateKey } from '../../src/domain/dates.ts';

test('one day keeps breakfast, lunch and dinner independently after a restart', async ({ calendar }) => {
  let p = calendar.page;
  await household(p);
  await nav(p, 'Meals');
  for (const [slot, name, time] of [
    ['Dinner', 'Tacos', '18:30'],
    ['Breakfast', 'Oatmeal', '08:00'],
    ['Lunch', 'Tomato soup', '12:00'],
  ]) {
    const add = button(p, slot + ' Add');
    await expect(add).toBeVisible();
    await add.click();
    await expect(field(p, 'Date')).toHaveValue(dateKey());
    await expect(field(p, 'Time')).toHaveValue(time);
    await field(p, 'Meal name').fill(name);
    await action(p, 'Plan meal').click();
  }

  p = await calendar.restart();
  await nav(p, 'Meals');
  await expect(button(p, 'Breakfast Oatmeal')).toBeVisible();
  await expect(button(p, 'Dinner Tacos')).toBeVisible();
  await button(p, 'Lunch Tomato soup').click();
  await button(p, 'Change meal').click();
  await expect(field(p, 'Meal name')).toHaveValue('Tomato soup');
  await action(p, 'Delete').click();
  await action(p, 'Remove meal').click();
  await expect(button(p, 'Lunch Add')).toBeVisible();
  await expect(button(p, 'Breakfast Oatmeal')).toBeVisible();
  await expect(button(p, 'Dinner Tacos')).toBeVisible();
});

test('weekly groceries uses every mealtime and adds only selected ingredients without duplicate rows', async ({
  calendar,
}) => {
  let p = calendar.page;
  await nav(p, 'Meals');
  await p.getByLabel('Meal to plan').selectOption('Breakfast');
  await button(p, 'Plan a meal').click();
  await field(p, 'Recipe').selectOption({ label: 'Lemon chicken & potatoes' });
  await action(p, 'Plan meal').click();
  await button(p, 'Weekly groceries').click();
  const chicken = top(p).getByRole('checkbox', { name: /^Chicken / });
  await expect(chicken).toHaveCount(1);
  await expect(chicken).toHaveAccessibleName(/^Chicken [2-9] meals/);
  await expect(top(p).getByRole('checkbox', { name: /^Lemons / })).toBeDisabled();
  await action(p, 'Clear selection').click();
  await expect(action(p, 'Add selected (0)')).toBeDisabled();
  await chicken.check();
  await action(p, 'Add selected (1)').click();
  await expect(p.locator('.list-detail .task-line')).toHaveCount(9);
  await expect(p.getByRole('checkbox', { name: 'Chicken', exact: true })).toHaveCount(1);
  p = await calendar.restart();
  await nav(p, 'Meals');
  await button(p, 'Weekly groceries').click();
  await expect(top(p).getByRole('checkbox', { name: /^Chicken / })).toBeDisabled();
  await action(p, 'Cancel').click();
  await button(p, 'Next week').click();
  await button(p, 'Next week').click();
  await button(p, 'Weekly groceries').click();
  await expect(top(p)).toContainText('Plan a meal with a recipe');
});

test('moving a meal to a filled date offers a swap and preserves both dinners', async ({ calendar }) => {
  let p = calendar.page;
  await nav(p, 'Meals');
  await button(p, 'Change meal').click();
  const first = dateKey(),
    second = addDays(first, 1);
  await field(p, 'Date').fill(second);
  await expect(field(p, 'Swap meals to keep both')).toBeChecked();
  await expect(top(p)).toContainText('Chicken tacos');
  await field(p, 'Swap meals to keep both').uncheck();
  await expect(action(p, 'Replace meal')).toBeVisible();
  await field(p, 'Swap meals to keep both').check();
  await action(p, 'Swap meals').click();
  await expect(p.locator('.meal-hero')).toContainText('Lemon chicken & potatoes');
  await button(p, 'Change meal').click();
  await expect(field(p, 'Date')).toHaveValue(second);
  await action(p, 'Cancel').click();
  p = await calendar.restart();
  await nav(p, 'Meals');
  await expect(p.locator('.meal-hero')).toContainText('Chicken tacos');
  await button(p, 'Change meal').click();
  await expect(field(p, 'Date')).toHaveValue(first);
});

test('canceling a cookbook-page preview leaves no image in the household data folder', async ({
  calendar,
  folder,
}) => {
  const p = calendar.page;
  await nav(p, 'Meals');
  await button(p, 'Cookbooks').click();
  await action(p, 'Choose scan or photo').click();
  await top(p).locator('input[type=file]').setInputFiles(path.resolve('assets/peaks.jpg'));
  await expect(top(p).locator('.page-preview img')).toHaveAttribute('src', /^blob:/);
  await action(p, 'Preview cookbook page').click();
  await action(p, 'Enlarge page').click();
  await expect(action(p, 'Fit to window')).toBeVisible();
  await action(p, 'Close').click();
  await action(p, 'Cancel').click();
  await expect(top(p)).toHaveAccessibleName('Family cookbooks');
  expect(await readdir(path.join(folder, 'Data', 'Pictures'))).toEqual([]);
});

test('a new plan shows the earliest upcoming meal on Home, rolls forward, and clears to the illustration', async ({
  calendar,
}) => {
  const p = calendar.page;
  await freeze(p, '2026-12-22T10:45:00');
  await household(p);
  await p.locator('.next-meal').click();
  await field(p, 'Meal name').fill('Skillet dinner');
  await field(p, 'Time').fill('18:45');
  await action(p, 'Plan meal').click();
  await expect(p.locator('.next-meal')).toContainText('Skillet dinner');
  await p.locator('.next-meal').click();
  await expect(p.locator('.meal-hero h2')).toHaveText('Skillet dinner');
  await p.getByLabel('Meal to plan').selectOption('Lunch');
  await p.locator('.meal-row[aria-pressed=true]').click();
  await field(p, 'Time').fill('10:46');
  await field(p, 'Meal name').fill('Early picnic');
  await action(p, 'Plan meal').click();
  await expect(p.locator('.meal-hero h2')).toHaveText('Early picnic');
  await nav(p, 'Home');
  await expect(p.locator('.next-meal')).toContainText('Early picnic');
  await p.clock.fastForward(65_000);
  await expect(p.locator('.next-meal')).toContainText('Early picnic');
  await p.clock.fastForward(51_000);
  await expect(p.locator('.next-meal')).toContainText('Skillet dinner');
  await p.locator('.next-meal').click();
  await button(p, 'Change meal').click();
  await action(p, 'Delete').click();
  await action(p, 'Remove meal').click();
  await expect(p.locator('.meal-hero')).toContainText('Plan a meal');
  await nav(p, 'Home');
  await expect(p.locator('.next-meal')).toContainText('Plan a meal');
  await expect(p.locator('.next-meal .farm')).toBeVisible();
});

test('cookbook selection, scanned page, grocery transfer and restart stay consistent', async ({
  calendar,
}) => {
  let p = calendar.page;
  await household(p);
  await nav(p, 'Meals');
  await button(p, 'Cookbooks').click();
  await action(p, 'Choose scan or photo').click();
  await top(p).locator('input[type=file]').setInputFiles(path.resolve('assets/pasta.jpg'));
  await expect(top(p).locator('.page-preview img')).toBeVisible();
  await field(p, 'Recipe name').fill('Picnic pasta');
  await field(p, 'Cookbook').fill('Family Favorites');
  await field(p, 'Page').fill('37');
  await field(p, 'Servings').fill('5');
  await field(p, 'Total minutes').fill('25');
  await field(p, 'Ingredients (one per line)').fill('Pasta\nParsley\nLemons');
  await field(p, 'Method & notes').fill('Toss with dressing.');
  await action(p, 'Save recipe').click();
  await expect(top(p)).toHaveAccessibleName('Picnic pasta');
  await expect(top(p)).toContainText('Family Favorites · p. 37');
  await action(p, 'View page').click();
  const pagePhoto = top(p).locator('img');
  await expect
    .poll(() => pagePhoto.evaluate((i) => (i as HTMLImageElement).naturalWidth))
    .toBeGreaterThan(100);
  await action(p, 'Close').click();
  await top(p)
    .getByRole('button', { name: /Use for / })
    .click();
  await field(p, 'Time').fill('23:59');
  await action(p, 'Plan meal').click();
  await expect(p.locator('.meal-hero h2')).toHaveText('Picnic pasta');
  await nav(p, 'Home');
  await expect(p.locator('.next-meal')).toContainText('Picnic pasta');
  p = await calendar.restart();
  await p.locator('.next-meal').click();
  await button(p, 'Open recipe').click();
  await expect(top(p)).toContainText('Toss with dressing.');
  await expect(top(p)).toContainText('Serves 5');
  await expect(top(p)).toContainText('25 min');
  await expect
    .poll(() =>
      top(p)
        .locator('.paper-page')
        .evaluate((i) => (i as HTMLImageElement).naturalWidth),
    )
    .toBeGreaterThan(100);
  await action(p, 'Add to groceries').click();
  await top(p).getByRole('checkbox', { name: 'Parsley' }).uncheck();
  await action(p, 'Add selected (2)').click();
  await expect(p.locator('.list-detail')).toContainText('Pasta');
  await expect(p.locator('.list-detail')).toContainText('Lemons');
  await expect(p.locator('.list-detail')).not.toContainText('Parsley');
  await nav(p, 'Meals');
  await button(p, 'Open recipe').click();
  await action(p, 'Add to groceries').click();
  await expect(top(p).getByRole('checkbox', { name: /Pasta/ })).toBeDisabled();
  await action(p, 'Add selected (1)').click();
  await expect(p.locator('.list-detail .task-line')).toHaveCount(3);
});

test('replace a demo meal without changing another day and delete a recipe without losing the plan', async ({
  calendar,
}) => {
  const p = calendar.page;
  await nav(p, 'Meals');
  await button(p, 'Cookbooks').click();
  await top(p).getByLabel('Search recipes').fill('Taco bowls');
  await expect(top(p).locator('.recipe-link')).toHaveCount(1);
  await top(p).locator('.recipe-link').click();
  await top(p)
    .getByRole('button', { name: /Use for / })
    .click();
  await expect(top(p)).toContainText('This will replace');
  await action(p, 'Replace meal').click();
  await expect(p.locator('.meal-hero h2')).toHaveText('Taco bowls');
  await expect(p.locator('.meal-row[aria-pressed=true]')).toContainText('Taco bowls');
  await button(p, 'Open recipe').click();
  await action(p, 'Edit').click();
  await action(p, 'Delete').click();
  await action(p, 'Delete').click();
  await expect(p.locator('dialog')).toHaveCount(0);
  await expect(p.locator('.meal-hero h2')).toHaveText('Taco bowls');
  await expect(button(p, 'Open recipe')).toHaveCount(0);
});
