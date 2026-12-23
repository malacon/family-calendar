import {
  test,
  expect,
  top,
  nav,
  action,
  button,
  field,
  freeze,
  household,
  setting,
} from './fixtures.ts';
import { dateKey, addDays } from '../../src/domain/dates.ts';

test('dinner has side dishes, serves guests and reserves only the lunches available after a swap', async ({
  calendar,
}) => {
  let p = calendar.page;
  await nav(p, 'Meals');
  await button(p, 'Change meal').click();
  await expect(field(p, 'Servings for this meal')).toHaveValue('4');
  await action(p, 'Add dish').click();
  await p.keyboard.press('Escape');
  await expect(action(p, 'Keep editing')).toBeVisible({ timeout: 2000 });
  await action(p, 'Keep editing').click();
  await field(p, 'Servings for this meal').fill('6');
  await field(p, 'Extra servings').fill('2');
  await field(p, 'Dish 2 recipe').selectOption({ label: 'Penne marinara' });
  await field(p, 'Dish 2 servings').fill('3');
  await action(p, 'Add dish').click();
  await action(p, 'Quick dish').last().click();
  await field(p, 'Dish 3 name').fill('Garden salad');
  const next = addDays(dateKey(), 1);
  await field(p, 'Date').fill(next);
  await action(p, 'Swap meals').click();
  await expect(p.locator('.meal-hero h2')).toHaveText(
    'Lemon chicken & potatoes + Penne marinara + Garden salad',
  );
  await expect(p.locator('.meal-hero')).toContainText('Serves 6');
  await expect(p.locator('.meal-hero')).toContainText('2 extra');
  await button(p, 'Open recipes').click();
  await action(p, 'Penne marinara').click();
  await expect(top(p)).toHaveAccessibleName('Penne marinara');
  await action(p, 'Close').click();
  await action(p, 'Close').click();
  await p.getByLabel('Meal to plan').selectOption('Lunch');
  await button(p, 'Plan a meal').click();
  await field(p, 'Date').fill(addDays(next, 1));
  await action(p, 'Leftovers').click();
  await field(p, 'Leftovers from').selectOption({ index: 1 });
  await field(p, 'Servings for this meal').fill('3');
  await action(p, 'Plan meal').click();
  await expect(top(p).getByRole('alert')).toContainText('reserved servings');
  await field(p, 'Servings for this meal').fill('2');
  await action(p, 'Plan meal').click();
  await expect(p.locator('.meal-hero h2')).toHaveText('Leftover Lemon chicken & potatoes');
  p = await calendar.restart();
  await nav(p, 'Meals');
  await expect(p.locator('.meal-hero h2')).toHaveText('Chicken tacos');
  await button(p, 'Change meal').click();
  await field(p, 'Date').fill(next);
  await field(p, 'Swap meals to keep both').uncheck();
  await action(p, 'Replace meal').click();
  await expect(top(p).getByRole('alert')).toContainText('uses these leftovers');
});

test('a five-day grocery trip reviews scaled amounts, changes meal filters and checks staples before adding', async ({
  calendar,
}) => {
  const p = calendar.page;
  await freeze(p, '2026-12-31T09:00:00');
  await household(p);
  await nav(p, 'Meals');
  await button(p, 'Cookbooks').click();
  await action(p, 'Type recipe').click();
  await field(p, 'Recipe name').fill('Cornbread');
  await field(p, 'Servings').fill('4');
  await field(p, 'Ingredients (one per line)').fill('½ cup milk\n1 cup flour\n1–2 chilies');
  await action(p, 'Save recipe').click();
  await top(p)
    .getByRole('button', { name: /Use for/ })
    .click();
  await field(p, 'Servings for this meal').fill('6');
  await action(p, 'Plan meal').click();
  await button(p, 'Weekly groceries').click();
  await action(p, 'Next 5 days').click();
  await expect(field(p, 'Start date')).toHaveValue('2026-12-31');
  await expect(field(p, 'Through date')).toHaveValue('2027-01-04');
  await field(p, 'Dinner').uncheck();
  await expect(top(p)).toContainText('Plan a meal with a recipe');
  await field(p, 'Dinner').check();
  const flour = top(p).getByRole('checkbox', { name: /^1 1\/2 cups flour/ });
  await expect(flour).not.toBeChecked();
  await expect(top(p)).toContainText('Have it at home?');
  await expect(top(p).getByRole('checkbox', { name: /^1–2 chilies/ })).not.toBeChecked();
  await action(p, 'Check amount for 3/4 cup milk').click();
  await expect(top(p)).toContainText('½ cup milk');
  await expect(top(p)).toContainText('3/4 cup milk');
  await action(p, 'Close').click();
  await flour.check();
  await action(p, 'Add selected (2)').click();
  await expect(p.locator('.list-detail')).toContainText('3/4 cup');
  await expect(p.locator('.list-detail')).toContainText('1 1/2 cups');
  await expect(p.locator('.list-detail')).not.toContainText('chilies');
  await nav(p, 'Meals');
  await button(p, 'Weekly groceries').click();
  await expect(top(p).getByRole('checkbox', { name: /^3\/4 cup milk/ })).toBeDisabled();
  await action(p, 'Next 7 days').click();
  await expect(field(p, 'Through date')).toHaveValue('2027-01-06');
});

test('a new household on the wall defaults to the number of people and can change portions without changing recipe yield', async ({
  calendar,
}) => {
  const p = calendar.page;
  await household(p, 'Juniper', ['Ari', 'Bea', 'Chris']);
  await button(p, 'Settings').click();
  await setting(p, 'Name & servings');
  await expect(field(p, 'Household servings')).toHaveValue('3');
  await field(p, 'Household servings').fill('5');
  await action(p, 'Save').click();
  await action(p, 'Close').click();
  await nav(p, 'Meals');
  await button(p, 'Cookbooks').click();
  await action(p, 'Type recipe').click();
  await field(p, 'Recipe name').fill('Cakes');
  await field(p, 'Servings').fill('4');
  await field(p, 'Ingredients (one per line)').fill('2 cups flour');
  await action(p, 'Save recipe').click();
  await top(p)
    .getByRole('button', { name: /Use for/ })
    .click();
  await expect(field(p, 'Servings for this meal')).toHaveValue('5');
  await action(p, 'Plan meal').click();
  await button(p, 'Open recipe').click();
  await expect(top(p)).toContainText('2 1/2 cups flour');
  await action(p, 'Edit').click();
  await expect(field(p, 'Servings')).toHaveValue('4');
});

test('equal-looking amounts with different yields can be selected independently', async ({
  calendar,
}) => {
  const p = calendar.page;
  await household(p, 'Orchard', ['Quinn']);
  await nav(p, 'Meals');
  await button(p, 'Cookbooks').click();
  await action(p, 'Type recipe').click();
  await field(p, 'Recipe name').fill('A pudding');
  await field(p, 'Servings').fill('1');
  await field(p, 'Ingredients (one per line)').fill('1 cup milk');
  await action(p, 'Save recipe').click();
  await action(p, 'Close').click();
  await action(p, 'Type recipe').click();
  await field(p, 'Recipe name').fill('A custard');
  await field(p, 'Ingredients (one per line)').fill('1 cup milk');
  await action(p, 'Save recipe').click();
  await top(p)
    .getByRole('button', { name: /Use for/ })
    .click();
  await action(p, 'Add dish').click();
  await field(p, 'Dish 2 recipe').selectOption({ label: 'A pudding' });
  await action(p, 'Plan meal').click();
  await button(p, 'Weekly groceries').click();
  const custard = top(p).getByRole('checkbox', { name: /1 cup milk.*A custard/ });
  const pudding = top(p).getByRole('checkbox', { name: /1 cup milk.*A pudding/ });
  await expect(custard).not.toBeChecked();
  await expect(pudding).toBeChecked();
  await custard.check();
  await pudding.uncheck();
  await expect(custard).toBeChecked();
  await action(p, 'Add selected (1)').click();
  await expect(button(p, 'Edit 1 cup milk')).toHaveCount(1);
  await expect(button(p, 'Edit milk')).toHaveCount(0);
});

test('two batches of the same recipe use their own cooking amounts and combine only for shopping', async ({
  calendar,
}) => {
  const p = calendar.page;
  await household(p);
  await nav(p, 'Meals');
  await button(p, 'Cookbooks').click();
  await action(p, 'Type recipe').click();
  await field(p, 'Recipe name').fill('Saffron rice');
  await field(p, 'Servings').fill('4');
  await field(p, 'Ingredients (one per line)').fill('2 cups rice');
  await action(p, 'Save recipe').click();
  await top(p)
    .getByRole('button', { name: /Use for/ })
    .click();
  await field(p, 'Servings for this meal').fill('3');
  await field(p, 'Extra servings').fill('1');
  await action(p, 'Add dish').click();
  await field(p, 'Dish 2 recipe').selectOption({ label: 'Saffron rice' });
  await field(p, 'Dish 2 servings').fill('2');
  await action(p, 'Plan meal').click();
  await button(p, 'Open recipes').click();
  await action(p, 'Dish 2 · Saffron rice').click({ timeout: 2500 });
  await expect(top(p)).toContainText('Make 2 servings');
  await expect(top(p)).toContainText('1 cup rice');
  await action(p, 'Done').click();
  await action(p, 'Dish 1 · Saffron rice').click();
  await expect(top(p)).toContainText('Make 4 servings');
  await expect(top(p)).toContainText('2 cups rice');
  await action(p, 'Done').click();
  await action(p, 'Close').click();
  await button(p, 'Cookbooks').click();
  await top(p).locator('.recipe-link').filter({ hasText: 'Saffron rice' }).click();
  await action(p, 'Dish 2 · Saffron rice').click();
  await expect(top(p)).toContainText('Make 2 servings');
  await action(p, 'Done').click();
  await action(p, 'Close').click();
  await action(p, 'Close').click();
  await button(p, 'Weekly groceries').click();
  await expect(top(p)).toContainText('3 cups rice');
});
