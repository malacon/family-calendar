import { writeFile, readFile } from 'node:fs/promises';
import path from 'node:path';
import { printedPage } from '../printed.ts';
import { test, offerPairing, pair } from './phones.ts';
import { expect, action, button, field, top, nav, household } from './fixtures.ts';

const result = 'Summer Soup\nServes 4\n2 cups milk\n1 cup carrots\nWarm milk. Add carrots.';
const verified = 'I checked the amounts and directions against this page';

test('interpreting a recipe page produces a draft, with mandatory review and the image available after restart', async ({
  calendar,
  folder,
}) => {
  let p = calendar.page;
  await writeFile(path.join(folder, 'recipe-sample.txt'), result);
  await nav(p, 'Meals');
  await button(p, 'Cookbooks').click();
  await action(p, 'Choose scan or photo').click();
  await top(p)
    .locator('input[type=file]')
    .setInputFiles(await printedPage(p));
  await action(p, 'Read with local AI').click();
  const text = field(p, 'Recognized text');
  await expect(text).toHaveValue(
    /Serves 4\nIngredients\n2 cups milk\n1 cup carrots\nDirections\nWarm milk/,
  );
  await expect(action(p, 'Use corrected text')).toBeDisabled();
  await field(p, verified).check();
  await expect(action(p, 'Use corrected text')).toBeEnabled();
  await text.fill(
    (await text.inputValue()).replace('2 cups', '1 1/2 cups').replace('Warm milk', 'Chill milk'),
  );
  await expect(field(p, verified)).not.toBeChecked();
  await field(p, verified).check();
  await action(p, 'Use corrected text').click();
  await expect(field(p, 'Recipe name')).toHaveValue('Summer Soup');
  await expect(field(p, 'Ingredients (one per line)')).toHaveValue('1 1/2 cups milk\n1 cup carrots');
  await expect(field(p, 'Method & notes')).toHaveValue(/Chill milk/);
  await action(p, 'Save recipe').click();
  await expect(top(p)).toHaveAccessibleName('Summer Soup');
  p = await calendar.restart();
  await nav(p, 'Meals');
  await button(p, 'Cookbooks').click();
  await top(p).locator('.recipe-link').filter({ hasText: 'Summer Soup' }).click();
  await expect(top(p)).toContainText('1 1/2 cups milk');
  await expect(top(p)).toContainText('Chill milk');
  await action(p, 'View page').click();
  await expect(top(p).getByRole('img')).toBeVisible();
});
test('a paired cook can save the camera original, review handwriting privately and commit the corrected recipe once', async ({
  calendar,
  phone,
  folder,
}) => {
  test.setTimeout(95000);
  await writeFile(path.join(folder, 'recipe-sample.txt'), result);
  const p = calendar.page;
  await phone.setViewportSize({ width: 320, height: 670 });
  await household(p);
  await pair(p, phone, await offerPairing(p), true);
  await action(p, 'Close').click();
  await action(p, 'Close').click();
  await button(phone, 'Photos').click();
  const original = await printedPage(phone);
  await phone.getByLabel('Choose cookbook pages').setInputFiles(original);
  const ready = phone.waitForEvent('download');
  await phone.getByRole('link', { name: 'Save original on this device' }).click();
  const download = await ready;
  expect((await readFile(await download.path())).equals(original.buffer)).toBeTruthy();
  await button(phone, 'Read with local AI').click();
  const draft = phone.getByLabel('Recognized text');
  await expect(draft).toHaveValue(/Ingredients\n2 cups milk/);
  await expect(button(phone, 'Use corrected text')).toBeDisabled();
  await draft.fill(
    (await draft.inputValue())
      .replace('2 cups', '1 1/2 cups')
      .replace('Warm milk.', 'Stir for 3 minutes.'),
  );
  await phone.getByLabel(verified).check();
  await button(phone, 'Use corrected text').click();
  await expect(phone.getByLabel('Recipe name')).toHaveValue('Summer Soup');
  expect(await phone.evaluate(() => JSON.stringify(localStorage))).not.toMatch(
    /Summer Soup|Stir for 3 minutes/,
  );
  expect(await phone.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  await button(phone, 'Save to Cookbooks').click();
  await expect(phone.getByText('Saved to Cookbooks')).toBeVisible();
  await nav(p, 'Meals');
  await button(p, 'Cookbooks').click();
  const recipe = top(p).locator('.recipe-link').filter({ hasText: 'Summer Soup' });
  await expect(recipe).toHaveCount(1);
  await recipe.click();
  await expect(top(p)).toContainText('1 1/2 cups milk');
  await expect(top(p)).toContainText('Stir for 3 minutes.');
  await expect(action(p, 'View page')).toBeVisible();
});
test('a meal suggestion uses an existing recipe and leaves the plan alone until it is accepted and saved', async ({
  calendar,
  folder,
}) => {
  let p = calendar.page;
  await writeFile(path.join(folder, 'meal-sample.json'), '{"choice":1}');
  await nav(p, 'Meals');
  await p.getByLabel('Meal to plan').selectOption('Breakfast');
  await button(p, 'Plan a meal').click();
  await action(p, 'Suggest a recipe').click();
  await field(p, 'What sounds good?').fill('Chicken tacos');
  await action(p, 'Find with local AI').click();
  const picked = top(p).getByRole('region', { name: 'Local AI suggestion' });
  await expect(picked).toContainText('Chicken tacos');
  await picked.getByRole('button', { name: 'Use recipe · Chicken tacos' }).click();
  await expect(field(p, 'Recipe').locator('option:checked')).toHaveText('Chicken tacos');
  await action(p, 'Plan meal').click();
  await expect(p.locator('.meal-hero')).toContainText('Chicken tacos');
  p = await calendar.restart();
  await nav(p, 'Meals');
  await p.getByLabel('Meal to plan').selectOption('Breakfast');
  await expect(p.locator('.meal-hero')).toContainText('Chicken tacos');
});

test('malformed ideas, an interrupted job or missing pack leave manual meal planning usable', async ({
  calendar,
  folder,
}) => {
  const p = calendar.page;
  await nav(p, 'Meals');
  await p.getByLabel('Meal to plan').selectOption('Breakfast');
  await button(p, 'Plan a meal').click();
  await field(p, 'Recipe').selectOption({ label: 'Penne marinara' });
  await action(p, 'Suggest a recipe').click();
  await action(p, 'Find with local AI').click();
  await expect(top(p).getByRole('alert')).toContainText('Recipes pack');
  await writeFile(path.join(folder, 'meal-sample.json'), '{"choice":9999,"title":"Invented soup"}');
  await action(p, 'Find with local AI').click();
  await expect(top(p).getByRole('alert')).toContainText('saved recipe');
  await expect(top(p)).not.toContainText('Invented soup');
  await writeFile(path.join(folder, 'meal-sample.json'), 'WAIT');
  await action(p, 'Find with local AI').click();
  await expect(top(p).getByRole('status')).toBeVisible();
  await action(p, 'Close').click();
  await expect(field(p, 'Recipe').locator('option:checked')).toHaveText('Penne marinara');
  await action(p, 'Plan meal').click();
  await expect(p.locator('.meal-hero')).toContainText('Penne marinara');
});
test('large handwritten pages retain their dimensions on the phone and wall, without the camera file metadata', async ({
  calendar,
  phone,
  folder,
}) => {
  test.setTimeout(75000);
  const p = calendar.page;
  await household(p);
  await pair(p, phone, await offerPairing(p), true);
  await action(p, 'Close').click();
  await action(p, 'Close').click();
  await button(phone, 'Photos').click();
  const encoded = await phone.evaluate(() => {
    const c = document.createElement('canvas');
    c.width = 3000;
    c.height = 1600;
    const pen = c.getContext('2d')!;
    pen.fillStyle = '#fffcef';
    pen.fillRect(0, 0, c.width, c.height);
    pen.fillStyle = '#292c4b';
    pen.font = '66px "Segoe Print"';
    pen.fillText('Grandma’s cocoa', 120, 220);
    pen.fillText('2½ tablespoons of cocoa', 120, 360);
    return c.toDataURL('image/jpeg', 0.95).split(',')[1];
  });
  // A source JPEG can carry arbitrary metadata. Keep a recognizable marker
  // in a legal JPEG comment segment to verify the two copies stay separate.
  const bytes = Buffer.from(encoded, 'base64');
  const comment = Buffer.from('Synthetic camera location');
  const original = Buffer.concat([
    bytes.subarray(0, 2),
    Buffer.from([255, 254, 0, comment.length + 2]),
    comment,
    bytes.subarray(2),
  ]);
  const file = { name: 'personal-album.jpg', mimeType: 'image/jpeg', buffer: original };
  await phone.getByLabel('Choose cookbook pages').setInputFiles(file);
  await expect(phone.getByText(/Original dimensions · 3000 × 1600/)).toBeVisible();
  await phone.getByLabel('Recipe name').fill('Grandma’s cocoa');
  await button(phone, 'Save to Cookbooks').click();
  await expect(phone.getByText('Saved to Cookbooks')).toBeVisible({ timeout: 16000 });
  const doc = JSON.parse(await readFile(path.join(folder, 'Data', 'family.json'), 'utf8'));
  const saved = await readFile(path.join(folder, 'Data', 'Pictures', doc.recipes[0].scan + '.jpg'));
  expect(saved.includes(comment)).toBe(false);
  expect(JSON.stringify(doc)).not.toContain('personal-album');
  await nav(p, 'Meals');
  await button(p, 'Cookbooks').click();
  await top(p).locator('.recipe-link').filter({ hasText: 'Grandma’s cocoa' }).click();
  await action(p, 'View page').click();
  const view = top(p).getByAltText('Cookbook page for Grandma’s cocoa');
  await expect
    .poll(() =>
      view.evaluate((e) => [
        (e as HTMLImageElement).naturalWidth,
        (e as HTMLImageElement).naturalHeight,
      ]),
    )
    .toEqual([3000, 1600]);
  await action(p, 'Close').click();
  await action(p, 'Close').click();
  await action(p, 'Choose scan or photo').click();
  await top(p).locator('input[type=file]').setInputFiles(file);
  await expect(top(p)).toContainText('Original dimensions · 3000 × 1600');
});
