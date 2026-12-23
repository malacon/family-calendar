import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { parseCalendar } from '../../src/domain/model.ts';
import { companion, startAtHome, browseAtHome } from '../home.ts';
import { printedPage, sidewaysPage } from '../printed.ts';
import { expect, button, top, action, field, household, nav } from './fixtures.ts';
import { test, offerPairing, pair } from './phones.ts';

test.use({ hasTouch: true, viewport: { width: 360, height: 740 } });

test('album uploads require separate permission, include a caption and are safe to retry', async ({
  calendar,
  phone,
  guest,
  folder,
}) => {
  let wall = calendar.page;
  await household(wall);
  // Start one place short of the limit so a lost reply also covers a full album.
  const file = path.join(folder, 'Data', 'family.json');
  const data = parseCalendar(await readFile(file, 'utf8'));
  const pictures = path.join(folder, 'Data', 'Pictures');
  await mkdir(pictures, { recursive: true });
  const source = await readFile('assets/forest.jpg');
  for (let index = 0; index < 99; index++) {
    const jpeg = Buffer.concat([
      source.subarray(0, 2),
      Buffer.from([255, 254, 0, 3, index]),
      source.subarray(2),
    ]);
    const id = createHash('sha256').update(jpeg).digest('hex');
    await writeFile(path.join(pictures, id + '.jpg'), jpeg);
    data.photos.push({ id, caption: 'Photo ' + (index + 1) });
  }
  await writeFile(file, JSON.stringify(data));
  wall = await calendar.restart();
  const address = await offerPairing(wall);

  await pair(wall, guest, address);
  await expect(guest.getByRole('heading', { name: 'Groceries' })).toBeVisible();
  await expect(button(guest, 'Photos')).toHaveCount(0);
  const forbidden = await guest.evaluate(async () => {
    const reply = await fetch('/exchange', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'chunk',
        token: localStorage.getItem('family-calendar.browser'),
        transfer: crypto.randomUUID(),
        page: 0,
        sequence: 0,
        content: 'YWJj',
      }),
    });
    return reply.json();
  });
  expect(forbidden).toEqual({ status: 'forbidden' });
  await action(wall, 'Pair another device').click();

  await phone.setViewportSize({ width: 320, height: 680 });

  await pair(wall, phone, address, true);
  await action(wall, 'Close').click();
  await top(wall)
    .getByRole('button', { name: /^Photo album/ })
    .click();
  await button(phone, 'Photos').click();
  await button(phone, 'Slideshow').click();
  await phone.getByLabel('Choose album photo').setInputFiles(await printedPage(phone, 'Farm'));
  await phone.getByLabel('Caption').fill('Summer at the farm');
  let interrupt = true;
  await phone.route('**/exchange', async (route) => {
    if (interrupt && route.request().postDataJSON().action === 'addPhoto') {
      interrupt = false;
      await route.fetch();
      return route.abort();
    }
    return route.continue();
  });
  await button(phone, 'Add to slideshow').click();
  await expect(phone.getByRole('alert')).toContainText('Save not confirmed');
  await expect(phone.getByLabel('Caption')).toBeDisabled();
  await button(phone, 'Add to slideshow').click();
  await expect(phone.getByText('Saved to the slideshow')).toBeVisible();
  await expect(top(wall)).toContainText('100 of 100');
  await expect(action(wall, 'Edit Summer at the farm')).toBeVisible();
  await phone.getByLabel('Choose album photo').setInputFiles(await printedPage(phone, 'Farm'));
  await phone.getByLabel('Caption').fill('Another caption');
  await button(phone, 'Add to slideshow').click();
  await expect(phone.getByRole('alert')).toContainText('different caption', { timeout: 4000 });
  await expect(phone.getByLabel('Caption')).toHaveValue('Another caption');
  await expect(action(wall, 'Edit Summer at the farm')).toBeVisible();
  await expect(top(wall)).toContainText('100 of 100');
  expect(await phone.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
});

test('a permitted phone reads a printed page locally and sends a reviewed recipe without changing the slideshow', async ({
  calendar,
  phone,
}) => {
  const wall = calendar.page;
  await household(wall);
  const address = await offerPairing(wall);

  await phone.setViewportSize({ width: 360, height: 760 });

  await pair(wall, phone, address, true);
  await action(wall, 'Close').click();
  await action(wall, 'Close').click();
  await button(phone, 'Photos').click();
  await phone
    .getByLabel('Choose cookbook pages')
    .setInputFiles([await printedPage(phone), await printedPage(phone, 'Second Page')]);
  await button(phone, 'Read printed text').click();
  const text = phone.getByLabel('Recognized text');
  await expect(text).toHaveValue(/Summer Soup/i, { timeout: 25000 });
  await text.fill('Summer Soup\nServes 4\nIngredients\n3 cups milk\nDirections\nStir slowly.');
  await button(phone, 'Use corrected text').click();
  await expect(phone.getByLabel('Recipe name')).toHaveValue('Summer Soup');
  await phone.getByLabel('Cookbook', { exact: true }).fill('Summer at Home');
  await phone.getByLabel('Page', { exact: true }).fill('32');
  await phone.getByText('Food types, rating & notes').click();
  await phone.getByLabel('Food types').fill('Soup, Lunch, soup');
  await phone.getByLabel('Household rating').selectOption('5');
  await phone.getByLabel('Personal notes').fill('Add dill for Sunday lunch.');
  expect(await phone.evaluate(() => document.documentElement.scrollWidth)).toBe(360);
  await button(phone, 'Save to Cookbooks').click();
  await expect(phone.getByText('Saved to Cookbooks')).toBeVisible({ timeout: 20000 });
  await nav(wall, 'Meals');
  await button(wall, 'Cookbooks').click();
  await top(wall).locator('.recipe-link').filter({ hasText: 'Summer Soup' }).click();
  await expect(top(wall)).toContainText('Summer at Home · p. 32');
  await expect(top(wall).getByRole('img', { name: '5 out of 5 stars' })).toBeVisible();
  await expect(top(wall)).toContainText('Soup · Lunch');
  await expect(top(wall)).not.toContainText('Lunch · soup');
  await expect(top(wall)).toContainText('Add dill for Sunday lunch.');
  await expect(top(wall)).toContainText('3 cups milk');
  await expect(top(wall)).toContainText('Stir slowly.');
  await expect(action(wall, 'View pages')).toBeVisible();
  await action(wall, 'Close').click();
  await action(wall, 'Close').click();
  await nav(wall, 'Home');
  await button(wall, 'Settings').click();
  await top(wall)
    .getByRole('button', { name: /^Photo album/ })
    .click();
  await expect(top(wall)).toContainText('0 of 100');
});

test('a cook can keep the exact camera original and review a pasted transcription before any photo leaves the phone', async ({
  calendar,
  folder,
  phone,
}) => {
  const wall = calendar.page;
  await household(wall);
  const address = await offerPairing(wall);

  await phone.setViewportSize({ width: 360, height: 720 });

  await pair(wall, phone, address, true);
  await action(wall, 'Close').click();
  await action(wall, 'Close').click();
  const posts: string[] = [];
  const remote: string[] = [];
  phone.on('request', (r) => {
    if (r.url().startsWith('http') && !r.url().startsWith(address)) remote.push(r.url());
    if (r.method() === 'POST') posts.push(r.postDataJSON().action);
  });
  await button(phone, 'Photos').click();
  const page = await sidewaysPage(phone, 'Winter Salad');
  await phone.getByLabel('Choose cookbook pages').setInputFiles(page);
  await expect(phone.getByRole('link', { name: 'Save original on this device' })).toBeVisible();
  const preview = phone.getByRole('img', { name: 'Cookbook page 1' });
  // The cleaned page keeps both the sensor's resolution and the EXIF rotation.
  await expect(preview).toHaveJSProperty('naturalWidth', 3024);
  await expect(preview).toHaveJSProperty('naturalHeight', 4032);
  await expect(phone.getByText(/Original dimensions · 3024 × 4032/)).toBeVisible();
  const download = phone.waitForEvent('download');
  await phone.getByRole('link', { name: 'Save original on this device' }).click();
  const copy = await download;
  expect(copy.suggestedFilename()).toBe(page.name);
  expect((await readFile(await copy.path())).equals(page.buffer)).toBe(true);
  await phone.getByText('Use my own transcription').click();
  await expect(phone.getByText(/your own AI app/)).toBeVisible();
  await button(phone, 'Paste text for review').click();
  const text = phone.getByLabel('Recognized text');
  await text.fill('Winter Salad\nIngredients\n172 cups greens\nYs cup oil\nDirections\nWash and dry.');
  await expect(button(phone, 'Use corrected text')).toBeDisabled({ timeout: 1800 });
  await button(phone, 'Enlarge page').click();
  const original = phone.getByRole('region', { name: 'Enlarged cookbook page' });
  await expect(original).toBeVisible();
  expect(await original.evaluate((el) => el.scrollWidth / el.clientWidth)).toBeGreaterThan(2);
  expect(await phone.evaluate(() => document.documentElement.scrollWidth)).toBe(360);
  await button(phone, 'Fit page').click();
  await button(phone, 'Check 172 cups greens').click();
  await expect(text).toBeFocused();
  expect(
    await text.evaluate((el) => {
      const area = el as HTMLTextAreaElement;
      return area.value.slice(area.selectionStart, area.selectionEnd);
    }),
  ).toBe('172 cups greens');
  await phone.getByRole('checkbox', { name: 'I checked these amounts against the page' }).check();
  await expect(button(phone, 'Use corrected text')).toBeEnabled();
  await text.fill('Ingredients\n' + '1 tsp spice\n'.repeat(25) + '11/4 cups greens');
  await expect(button(phone, 'Use corrected text')).toBeDisabled();
  await text.evaluate((el) => el.scrollTo(0, 0));
  await button(phone, 'Check 11/4 cups greens').click();
  await expect(text).toBeFocused();
  await expect.poll(() => text.evaluate((el) => el.scrollTop), { timeout: 2000 }).toBeGreaterThan(0);
  await phone
    .getByLabel('Recognized text')
    .fill('Winter Salad\nServes 6\nIngredients\n1½ cups greens\nDirections\nWash and dry.');
  await button(phone, 'Use corrected text').click();
  await expect(phone.getByLabel('Recipe name')).toHaveValue('Winter Salad');
  await expect(phone.getByLabel('Servings')).toHaveValue('6');
  await expect(phone.getByLabel('Ingredients (one per line)')).toHaveValue('1½ cups greens');
  expect(posts.filter((a) => a !== 'open')).toEqual([]);
  expect(remote).toEqual([]);
  await button(phone, 'Save to Cookbooks').click();
  await expect(phone.getByText('Saved to Cookbooks')).toBeVisible({ timeout: 15000 });
  await nav(wall, 'Meals');
  await button(wall, 'Cookbooks').click();
  await top(wall).locator('.recipe-link').filter({ hasText: 'Winter Salad' }).click();
  await expect(top(wall)).toContainText('1½ cups greens');
  const saved = parseCalendar(await readFile(path.join(folder, 'Data', 'family.json'), 'utf8'));
  const image = await readFile(path.join(folder, 'Data', 'Pictures', saved.recipes[0].scan + '.jpg'));
  expect(image.includes('Private test camera note')).toBe(false);
  expect(image.includes('Exif\0\0')).toBe(false);
  const cover = top(wall).locator('.paper-page');
  await expect(cover).toHaveJSProperty('naturalWidth', 3024);
  await expect(cover).toHaveJSProperty('naturalHeight', 4032);
});

test('one household goes from first pairing and a cookbook page to leftovers and an offline shopping trip', async ({
  calendar,
  phone,
}) => {
  const wall = calendar.page;
  await wall.clock.install({ time: new Date('2026-12-31T09:00:00') });
  await wall.reload();
  await button(wall, 'Settings').click();
  await action(wall, 'Use my household').click();
  await action(wall, 'Set up on a phone').click();
  await action(wall, 'Start sharing').click();
  await pair(wall, phone, await top(wall).getByLabel('Companion address').innerText(), true);
  await phone.getByLabel('Household name').fill('Pine House');
  for (const [i, name] of ['Ari', 'Zoe', 'Cam', 'Rue'].entries()) {
    if (i) await button(phone, 'Add person').click();
    await phone.getByLabel('Person ' + (i + 1), { exact: true }).fill(name);
  }
  await button(phone, 'Create household').click();
  await expect(wall.locator('.home-heading')).toContainText('Pine House');
  await button(phone, 'Photos').click();
  await phone.getByLabel('Choose cookbook pages').setInputFiles(await printedPage(phone));
  await button(phone, 'Read printed text').click();
  const recognized = phone.getByLabel('Recognized text');
  await expect(recognized).toHaveValue(/2 cups milk/i, { timeout: 20000 });
  await button(phone, 'Use corrected text').click();
  await expect(phone.getByLabel('Servings')).toHaveValue('4');
  await expect(phone.getByLabel('Ingredients (one per line)')).toHaveValue(/1 cup carrots/i);
  await button(phone, 'Save to Cookbooks').click();
  await expect(phone.getByText('Saved to Cookbooks')).toBeVisible({ timeout: 15000 });
  await button(phone, 'Shopping').click();

  await nav(wall, 'Meals');
  await button(wall, 'Cookbooks').click();
  await top(wall)
    .locator('.recipe-link')
    .filter({ hasText: /Summer Soup/i })
    .click();
  await top(wall)
    .getByRole('button', { name: /Use for/ })
    .click();
  await expect(field(wall, 'Servings for this meal')).toHaveValue('4');
  await field(wall, 'Extra servings').fill('2');
  await action(wall, 'Plan meal').click();
  await expect(wall.locator('.meal-hero h2')).toHaveText(/Summer Soup/i);
  await expect(wall.locator('dialog[open]')).toHaveCount(0);
  await wall.getByLabel('Meal to plan').selectOption('Lunch');
  await button(wall, 'Plan a meal').click();
  await field(wall, 'Date').fill('2027-01-01');
  await action(wall, 'Leftovers').click();
  await field(wall, 'Leftovers from').selectOption({ index: 1 });
  await field(wall, 'Servings for this meal').fill('2');
  await action(wall, 'Plan meal').click();
  await expect(wall.locator('.meal-hero h2')).toHaveText(/Leftover Summer Soup/i);
  await button(wall, 'Weekly groceries').click();
  await action(wall, 'Next 5 days').click();
  await expect(top(wall)).toContainText('3 cups milk');
  await expect(top(wall)).toContainText('1 1/2 cups carrots');
  await action(wall, 'Add selected (2)').click();

  const milk = phone.getByRole('checkbox', { name: 'milk', exact: true });
  await expect(milk).toBeVisible({ timeout: 10000 });
  await expect(phone.getByText('3 cups', { exact: true })).toBeVisible();
  await expect(phone.getByText('Available offline')).toBeVisible();
  await phone.context().setOffline(true);
  await milk.check();
  await expect(phone.getByRole('status')).toContainText('1 pending');
  await phone.reload();
  await expect(milk).toBeChecked();
  await phone.context().setOffline(false);
  await expect(phone.getByRole('status')).toHaveText('Synced', { timeout: 12000 });
  await expect(wall.getByRole('checkbox', { name: /milk/ })).toBeChecked();
  await expect(wall.getByRole('checkbox', { name: /carrots/ })).not.toBeChecked();
});

test('the camera shortcut requests the rear camera and lets the cook retake a blurry page without losing notes', async ({
  calendar,
  phone,
}) => {
  const wall = calendar.page;
  await household(wall);
  const address = await offerPairing(wall);
  await pair(wall, phone, address, true);
  await button(phone, 'Photos').click();
  async function photograph(action: string, title: string) {
    const next = phone.waitForEvent('filechooser', { timeout: 3500 });
    await button(phone, action).click({ timeout: 3000 });
    const capture = await next;
    expect(await capture.element().getAttribute('capture')).toBe('environment');
    expect(capture.isMultiple()).toBe(false);
    const image = await printedPage(phone, title);
    await capture.setFiles(image);
    return image.buffer;
  }
  await photograph('Take a photo', 'Blurry');
  await phone.getByLabel('Recipe name').fill('Family rolls');
  await phone.getByText('Food types, rating & notes').click();
  await phone.getByLabel('Personal notes').fill('Double up for the holidays');
  const retake = await photograph('Retake photo', 'Fresh rolls');
  await expect(button(phone, 'Retake photo')).toBeEnabled();
  const downloading = phone.waitForEvent('download');
  await phone.getByText('Save original on this device').click();
  expect((await readFile(await (await downloading).path())).equals(retake)).toBe(true);
  await expect(phone.getByLabel('Personal notes')).toHaveValue('Double up for the holidays');
  await expect(phone.getByLabel('Recipe name')).toHaveValue('Family rolls');
  await photograph('Take another page', 'Page 2');
  await expect(phone.getByText('2 / 2')).toBeVisible();
});

test.describe('a phone connected to the home address', () => {
  test.use({ serviceWorkers: 'block', proxy: { server: 'http://127.0.0.1:1' } });
  test('HTTPS carries a grocery update, cookbook reader and a permitted photo upload', async ({
    calendar,
    folder,
    phone,
  }) => {
    test.setTimeout(100000);
    const wall = calendar.page;
    await household(wall);
    await startAtHome(wall, folder);
    await browseAtHome(phone, folder);
    await pair(wall, phone, companion, true);
    await action(wall, 'Close').click();
    await action(wall, 'Close').click();
    await nav(wall, 'Lists');
    await phone.getByLabel('Grocery item').fill('Cucumbers');
    await phone.getByLabel('Quantity', { exact: true }).fill('3');
    await button(phone, 'Add item').click();
    await expect(wall.getByRole('checkbox', { name: /Cucumbers/ })).toBeVisible();
    await wall.getByRole('checkbox', { name: /Cucumbers/ }).check();
    await expect(phone.getByRole('checkbox', { name: /Cucumbers/ })).toBeChecked({ timeout: 16000 });
    await button(phone, 'Photos').click();
    await phone.getByLabel('Choose cookbook pages').setInputFiles(await printedPage(phone));
    await button(phone, 'Read printed text').click();
    await expect(phone.getByLabel('Recognized text')).toHaveValue(/Summer Soup/i, { timeout: 32000 });
    await phone
      .getByLabel('Recognized text')
      .fill('Summer Soup\nServes 4\nIngredients\n3 cups milk\nDirections\nStir slowly.');
    await button(phone, 'Use corrected text').click();
    await expect(phone.getByLabel('Recipe name')).toHaveValue('Summer Soup');
    await button(phone, 'Save to Cookbooks').click();
    await expect(phone.getByText('Saved to Cookbooks')).toBeVisible({ timeout: 18000 });
    await button(phone, 'Slideshow').click();
    await phone.getByLabel('Choose album photo').setInputFiles(await printedPage(phone, 'Garden'));
    await phone.getByLabel('Caption').fill('In the garden');
    await button(phone, 'Add to slideshow').click();
    await expect(phone.getByText('Saved to the slideshow')).toBeVisible();
    await nav(wall, 'Home');
    await button(wall, 'Settings').click();
    await top(wall)
      .getByRole('button', { name: /^Photo album/ })
      .click();
    await expect(action(wall, 'Edit In the garden')).toBeVisible();
  });
});
