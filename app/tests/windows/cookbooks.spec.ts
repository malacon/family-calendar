import { test, expect, top, nav, action, button, field } from './fixtures.ts';
import { printedPage } from '../printed.ts';

test('cookbook, food type, rating and free text combine to find a recipe and its personal notes', async ({
  calendar,
}) => {
  let p = calendar.page;
  await nav(p, 'Meals');
  await button(p, 'Cookbooks').click();
  await action(p, 'Type recipe').click();
  await field(p, 'Recipe name').fill('Herb stew');
  await field(p, 'Cookbook').fill('Family Table');
  await field(p, 'Page').fill('132');
  await field(p, 'Food types').fill('Stew, Dinner, stew');
  await field(p, 'Method & notes').fill('Simmer until tender.');
  await field(p, 'Ingredients (one per line)').fill('Carrots\n2 tbsp oil');
  await field(p, 'Personal notes').fill('Leave out cilantro for Sunday.');
  await action(p, '4 stars').click();
  await action(p, 'Save recipe').click();
  await expect(top(p).getByLabel('4 out of 5 stars')).toBeVisible();
  await expect(top(p)).toContainText('Stew · Dinner');
  await expect(top(p)).toContainText('Leave out cilantro');
  p = await calendar.restart();
  await nav(p, 'Meals');
  await button(p, 'Cookbooks').click();
  await field(p, 'Filter by cookbook').selectOption({ label: 'Family Table' });
  await field(p, 'Filter by food type').selectOption({ label: 'Stew' });
  await field(p, 'Minimum rating').selectOption('5');
  await expect(top(p)).toContainText('No matching recipes');
  await field(p, 'Minimum rating').selectOption('4');
  await field(p, 'Search recipes').fill('cilantro 132 carrots Simmer');
  await expect(top(p).locator('.recipe-link')).toHaveCount(1);
  await top(p).locator('.recipe-link').click();
  await action(p, 'Edit').click();
  await expect(field(p, 'Method & notes')).toHaveValue('Simmer until tender.');
  await action(p, 'Clear rating').click();
  await action(p, 'Save recipe').click();
  await action(p, 'Close').click();
  await expect(top(p)).toContainText('No matching recipes');
  await action(p, 'Clear filters').click();
  await expect(top(p).locator('.recipe-link').filter({ hasText: 'Herb stew' })).toBeVisible();
});

test('cooking uses the whole planned batch, preserves the original yield and leaves time and temperature alone', async ({
  calendar,
}) => {
  const p = calendar.page;
  await p.clock.install();
  await nav(p, 'Meals');
  await button(p, 'Open recipe').click();
  await action(p, 'Edit').click();
  await field(p, 'Ingredients (one per line)').fill('½ cup milk\n2 eggs\n1–2 lemons');
  await field(p, 'Method & notes').fill('Mix well.\nBake at 350°F for 20 minutes.');
  await action(p, 'Save recipe').click();
  await action(p, 'Done').click();
  await button(p, 'Change meal').click();
  await field(p, 'Servings for this meal').fill('5');
  await field(p, 'Extra servings').fill('1');
  await action(p, 'Save changes').click();
  await button(p, 'Open recipe').click();
  await expect(top(p)).toContainText('3/4 cup milk');
  await expect(top(p)).toContainText('Serves 4');
  await action(p, 'Original amounts').click();
  await expect(top(p)).toContainText('½ cup milk');
  await action(p, 'Amounts for 6').click();
  await action(p, 'Start cooking').click();
  await expect(top(p).getByRole('checkbox', { name: /1–2 lemons.*Check amount/ })).toBeVisible({
    timeout: 1700,
  });
  await top(p).getByRole('checkbox', { name: '3/4 cup milk' }).check();
  await top(p)
    .getByRole('checkbox', { name: /Mix well/ })
    .check();
  await expect(top(p)).toContainText('350°F for 20 minutes');
  await field(p, 'Timer minutes').fill('1');
  await action(p, 'Start timer').click();
  await p.clock.fastForward(61000);
  await expect(top(p).getByRole('status')).toHaveText('Time’s up');
  await action(p, 'Finish cooking').click();
  await action(p, 'Add to groceries').click();
  await expect(top(p).getByRole('checkbox', { name: '3/4 cup milk' })).toBeVisible();
  await action(p, 'Cancel').click();
  await action(p, 'Edit').click();
  await expect(field(p, 'Servings')).toHaveValue('4');
  await expect(field(p, 'Ingredients (one per line)')).toHaveValue('½ cup milk\n2 eggs\n1–2 lemons');
});

test('local printed page recognition gives a correctable draft, with the scan kept for comparison', async ({
  calendar,
}) => {
  const p = calendar.page;
  const remote: string[] = [];
  await p.route('**/*', (route) => {
    const url = new URL(route.request().url());
    if (url.protocol === 'https:' && !url.hostname.endsWith('calendar.example')) {
      remote.push(url.hostname);
      return route.abort();
    }
    return route.continue();
  });
  await nav(p, 'Meals');
  await button(p, 'Cookbooks').click();
  await action(p, 'Choose scan or photo').click();
  await top(p)
    .locator('input[type=file]')
    .setInputFiles(await printedPage(p));
  await action(p, 'Read printed text').click();
  const draft = field(p, 'Recognized text');
  await expect(draft).toHaveValue(/Summer Soup/i, { timeout: 25000 });
  await expect(draft).toHaveValue(/2 cups milk/i);
  await draft.fill('Summer Soup\nServes 4\nIngredients\n11/4 cups milk\n% cup oil\nDirections\nStir.');
  await expect(action(p, 'Use corrected text')).toBeDisabled({ timeout: 1800 });
  await expect(action(p, 'Check % cup oil')).toBeVisible();
  await action(p, 'Check 11/4 cups milk').click();
  await expect(draft).toBeFocused();
  await expect(top(p).locator('img')).toBeVisible();
  await draft.fill(
    'Summer Soup\nServes 4\nIngredients\n1/2 cup milk\n1 cup carrots\nDirections\nWarm the milk.\nAdd the carrots.',
  );
  await action(p, 'Use corrected text').click();
  await expect(field(p, 'Recipe name')).toHaveValue('Summer Soup');
  await expect(field(p, 'Servings')).toHaveValue('4');
  await expect(field(p, 'Ingredients (one per line)')).toHaveValue('1/2 cup milk\n1 cup carrots');
  await expect(field(p, 'Method & notes')).toHaveValue('Warm the milk.\nAdd the carrots.');
  await action(p, 'Save recipe').click();
  await expect(top(p)).toHaveAccessibleName('Summer Soup');
  await expect(action(p, 'View page')).toBeVisible();
  expect(remote).toEqual([]);
});

test('a two-page recipe survives restart with both pages and can be transcribed later', async ({
  calendar,
}) => {
  let p = calendar.page;
  await nav(p, 'Meals');
  await button(p, 'Cookbooks').click();
  await action(p, 'Choose scan or photo').click();
  const photo = top(p).locator('input[type=file]');
  await photo.setInputFiles(await printedPage(p, 'Page One'));
  await expect(action(p, 'Add another page')).toBeVisible();
  await action(p, 'Add another page').click();
  await photo.setInputFiles(await printedPage(p, 'Page Two'));
  await expect(top(p)).toContainText('Page 2 of 2');
  await field(p, 'Recipe name').fill('Two pages');
  await action(p, 'Save recipe').click();
  await expect(top(p)).toHaveAccessibleName('Two pages');
  p = await calendar.restart();
  await nav(p, 'Meals');
  await button(p, 'Cookbooks').click();
  await top(p).locator('.recipe-link').filter({ hasText: 'Two pages' }).click();
  await action(p, 'View pages').click();
  await expect(top(p)).toContainText('Page 1 of 2');
  const first = await top(p).locator('img').getAttribute('src');
  await action(p, 'Next page').click();
  await expect(top(p)).toContainText('Page 2 of 2');
  await expect(top(p).locator('img')).not.toHaveAttribute('src', first!);
  await action(p, 'Close').click();
  await action(p, 'Edit').click();
  await action(p, 'Next page').click();
  await action(p, 'Read printed text').click();
  await expect(field(p, 'Recognized text')).toHaveValue(/Page Two/i, { timeout: 20000 });
  await action(p, 'Cancel').click();
  await action(p, 'Remove page').click();
  await p.keyboard.press('Escape');
  await expect(action(p, 'Keep editing')).toBeVisible({ timeout: 2000 });
  await action(p, 'Keep editing').click();
  await action(p, 'Save recipe').click();
  await expect(action(p, 'View page')).toBeVisible();
});
