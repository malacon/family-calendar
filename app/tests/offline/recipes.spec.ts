import { access, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { expect, nav, button, top, action, field, household } from '../windows/fixtures.ts';
import { test, offerPairing, pair } from '../windows/phones.ts';
import { printedPage } from '../printed.ts';

test.beforeEach(async ({ folder }) => {
  try {
    await access('.cache/offline-tools/recipes-b13643/mmproj-Qwen3VL-2B-Instruct-Q8_0.gguf');
  } catch {
    throw Error(
      'Provision the test Recipes pack with scripts/setup-offline.ps1 -TestTools -Pack Recipes',
    );
  }
  await writeFile(path.join(folder, 'use-test-packs'), '');
});

test('local vision reads a synthetic cursive-style card through the Windows host', async ({
  calendar,
}) => {
  const p = calendar.page;
  const image = await p.evaluate(() => {
    const c = document.createElement('canvas');
    c.height = 580;
    c.width = 810;
    const cx = c.getContext('2d')!;
    cx.fillStyle = '#fffef5';
    cx.fillRect(0, 0, c.width, c.height);
    cx.font = '36px "Segoe Print"';
    cx.fillStyle = '#24243a';
    [
      'Honey biscuits',
      'Serves 6',
      'Ingredients',
      '1 1/2 cups flour',
      '2 tsp honey',
      '3/4 cup milk',
      'Directions',
      'Mix gently. Bake at 375 F for 15 minutes.',
    ].forEach((line, i) => cx.fillText(line, 21, i * 68 + 52, 770));
    return c.toDataURL('image/png').split(',')[1];
  });
  await nav(p, 'Meals');
  await button(p, 'Cookbooks').click();
  await action(p, 'Choose scan or photo').click();
  await top(p)
    .locator('input[type=file]')
    .setInputFiles({ name: 'card.png', mimeType: 'image/png', buffer: Buffer.from(image, 'base64') });
  const start = Date.now();
  await action(p, 'Read with local AI').click();
  await expect(field(p, 'Recognized text')).toBeEnabled({ timeout: 250000 });
  console.log('Recipe transcription including startup, ms', Date.now() - start);
  await expect(field(p, 'Recognized text')).toHaveValue(/Honey biscuits/i);
  await expect(field(p, 'Recognized text')).toHaveValue(/1\s*1\/2 cups flour|1½ cups flour/i);
  await expect(action(p, 'Use corrected text')).toBeDisabled();
  await field(p, 'I checked the amounts and directions against this page').check();
  await action(p, 'Use corrected text').click();
  await expect(field(p, 'Recipe name')).toHaveValue(/Honey biscuits/i);
  await expect(field(p, 'Servings')).toHaveValue('6');
  await expect(field(p, 'Method & notes')).toHaveValue(/375.*15/);
  await expect(field(p, 'Ingredients (one per line)')).toHaveValue(/2 tsp honey/i);
});
test('the offline model finds a saved meal and waits for a choice', async ({ calendar }) => {
  const p = calendar.page;
  await nav(p, 'Meals');
  await p.getByLabel('Meal to plan').selectOption('Breakfast');
  await button(p, 'Plan a meal').click();
  await action(p, 'Suggest a recipe').click();
  await field(p, 'What sounds good?').fill('Choose the chicken tacos with lime.');
  const start = Date.now();
  await action(p, 'Find with local AI').click();
  const suggestion = top(p).getByRole('region', { name: 'Local AI suggestion' });
  await expect(suggestion.or(top(p).getByRole('alert'))).toBeVisible({ timeout: 250000 });
  console.log('Local suggestion including startup, ms', Date.now() - start);
  await expect(suggestion).toContainText('Chicken tacos');
  await action(p, 'Close').click();
  await expect(field(p, 'Recipe')).toHaveValue('');
});
test('an open-ended meal request respects time and dish information without quoting the recipe title', async ({
  calendar,
}) => {
  const p = calendar.page;
  await nav(p, 'Meals');
  await p.getByLabel('Meal to plan').selectOption('Breakfast');
  await button(p, 'Plan a meal').click();
  await action(p, 'Suggest a recipe').click();
  await field(p, 'What sounds good?').fill('Something with chicken that is ready in under 25 minutes.');
  await action(p, 'Find with local AI').click();
  const result = top(p).getByRole('region', { name: 'Local AI suggestion' });
  await expect(result.or(top(p).getByRole('alert'))).toContainText('Chicken tacos', { timeout: 90000 });
  await result.getByRole('button', { name: 'Use recipe' }).click();
  await expect(field(p, 'Recipe')).not.toHaveValue('');
});

test('a printed page from a paired phone reaches the local model and waits for an edited, checked recipe', async ({
  calendar,
  phone,
}) => {
  const p = calendar.page;
  await household(p);
  await pair(p, phone, await offerPairing(p), true);
  await action(p, 'Close').click();
  await action(p, 'Close').click();
  await button(phone, 'Photos').click();
  await phone.getByLabel('Choose cookbook pages').setInputFiles(await printedPage(phone));
  const start = Date.now();
  await button(phone, 'Read with local AI').click();
  const draft = phone.getByLabel('Recognized text');
  await expect(draft).toBeEnabled({ timeout: 250000 });
  console.log('Phone through local vision including transfer, ms', Date.now() - start);
  await expect(draft).toHaveValue(/Summer Soup/i);
  await expect(draft).toHaveValue(/2 cups milk/i);
  await expect(draft).toHaveValue(/Add the carrots/i);
  await expect(button(phone, 'Use corrected text')).toBeDisabled();
  await draft.fill((await draft.inputValue()).replace(/2 cups milk/i, '2 1/2 cups milk'));
  await phone.getByLabel('I checked the amounts and directions against this page').check();
  await button(phone, 'Use corrected text').click();
  await button(phone, 'Save to Cookbooks').click();
  await expect(phone.getByText('Saved to Cookbooks')).toBeVisible();
  const next = await calendar.restart();
  await nav(next, 'Meals');
  await button(next, 'Cookbooks').click();
  await top(next)
    .locator('.recipe-link')
    .filter({ hasText: /Summer Soup/i })
    .click();
  await expect(top(next)).toContainText('2 1/2 cups milk');
  await expect(action(next, 'View page')).toBeVisible();
});
