import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import { printedPage } from '../printed.ts';
import { test, expect, action, button, field, nav, top } from './fixtures.ts';

test('the cook can jump to a likely spoon error or an unreadable step and keep the correction', async ({
  calendar,
  folder,
}) => {
  const p = calendar.page;
  await writeFile(
    path.join(folder, 'recipe-sample.txt'),
    'Orange cake\nServes 4\nIngredients\n1 tbsp salt\n1 cup flour\nDirections\nBake for [?] minutes.',
  );
  await nav(p, 'Meals');
  await button(p, 'Cookbooks').click();
  await action(p, 'Choose scan or photo').click();
  await top(p)
    .locator('input[type=file]')
    .setInputFiles(await printedPage(p));
  await action(p, 'Read with local AI').click();
  const text = field(p, 'Recognized text');
  const chosen = () =>
    text.evaluate((el: HTMLTextAreaElement) => el.value.slice(el.selectionStart, el.selectionEnd));
  await action(p, 'Check 1 tbsp salt').click({ timeout: 6500 });
  expect(await chosen()).toBe('1 tbsp salt');
  await p.keyboard.insertText('1 tsp salt');
  await action(p, 'Check Bake for [?] minutes.').click();
  expect(await chosen()).toBe('Bake for [?] minutes.');
  await p.keyboard.insertText('Bake for 20 minutes.');
  await expect(action(p, 'Check Bake for [?] minutes.')).toHaveCount(0);
  await expect(action(p, 'Use corrected text')).toBeDisabled();
  await field(p, 'I checked the amounts and directions against this page').check();
  await action(p, 'Use corrected text').click();
  await expect(field(p, 'Ingredients (one per line)')).toHaveValue('1 tsp salt\n1 cup flour');
  await expect(field(p, 'Method & notes')).toHaveValue('Bake for 20 minutes.');
  await action(p, 'Save recipe').click();
  await expect(top(p)).toHaveAccessibleName('Orange cake');
  const restored = await calendar.restart();
  await nav(restored, 'Meals');
  await button(restored, 'Cookbooks').click();
  await top(restored).locator('.recipe-link').filter({ hasText: 'Orange cake' }).click();
  await expect(top(restored)).toContainText('1 tsp salt');
  await expect(top(restored)).toContainText('Bake for 20 minutes.');
  await expect(top(restored)).not.toContainText('1 tbsp salt');
});
