import { test, offerPairing, pair } from './phones.ts';
import { printedPage } from '../printed.ts';
import { button, expect, action, field, top, household, nav } from './fixtures.ts';
import { checkScreen } from './accessibility.ts';
import { shoppingCloud, openSheet } from '../shop.ts';
import { simulated, voiceSettings, say } from '../voice/actions.ts';
import type { Page, TestInfo } from '@playwright/test';

async function inspect(page: Page, name: string, info: TestInfo) {
  await checkScreen(page, name);
  expect
    .soft(
      await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      ),
      name,
    )
    .toBe(0);
  if (process.env.CALENDAR_LAYOUT_SAMPLES)
    await page.screenshot({ path: info.outputPath(name + '.png') });
}

test('Family lists setup, a long grocery entry and My day fit a narrow screen', async ({
  browser,
}, info) => {
  test.setTimeout(90000);
  const cloud = await shoppingCloud();
  try {
    const phone = await cloud.phone(browser, 'parent');
    await phone.setViewportSize({ width: 320, height: 660 });
    await expect(button(phone, 'Continue with Google')).toBeVisible();
    await expect.soft(phone.getByText(/^Opening (Family lists|groceries)…/)).toHaveCount(0);
    await phone.getByText('Google setup', { exact: true }).click();
    await inspect(phone, 'lists-account', info);
    await phone.getByText('Google setup', { exact: true }).click();
    await openSheet(phone);
    await phone.getByLabel('Grocery item').fill('Extra-virgin olive oil from the market');
    await phone.getByLabel('Quantity', { exact: true }).fill('1 1/2 tbsp');
    await button(phone, 'Add item').click();
    await expect(phone.getByRole('status')).toHaveText('Synced');
    const quantity = phone.getByText('1 1/2 tbsp', { exact: true });
    expect
      .soft(
        await quantity.evaluate(
          (el) => el.getBoundingClientRect().height / parseFloat(getComputedStyle(el).lineHeight),
        ),
      )
      .toBeLessThan(1.15);
    await inspect(phone, 'lists-groceries', info);
    await phone.getByText('Sharing & account').click();
    await inspect(phone, 'lists-sharing', info);
    await button(phone, 'My day').click();
    await inspect(phone, 'lists-day', info);
  } finally {
    await cloud.close();
  }
});

test('installation, voice and meal choices fit the smallest display', async ({ calendar }, info) => {
  test.setTimeout(110000);
  const p = calendar.page;
  await p.setViewportSize({ width: 960, height: 540 });
  await simulated(p);
  await voiceSettings(p);
  await field(p, 'Enable voice commands').check();
  await field(p, 'Read replies aloud').check();
  await inspect(p, 'voice-settings', info);
  await field(p, 'Read replies aloud').uncheck();
  await action(p, 'Save').click();
  await action(p, 'Close').click();
  await say(p, 'Add bread to groceries');
  await expect(button(p, 'Confirm')).toBeVisible();
  await inspect(p, 'voice-proposal', info);
  await button(p, 'Cancel').click();
  await button(p, 'Turn voice off').click();
  await simulated(p);
  await voiceSettings(p);
  await field(p, 'Enable voice commands').check();
  await field(p, 'Listen for “Hey Calendar” until I close the app').check();
  await action(p, 'Save').click();
  await action(p, 'Close').click();
  const waiting = p.getByRole('button', { name: /Stop wake listening/ });
  await expect(waiting).toBeVisible();
  await inspect(p, 'voice-wake', info);
  await waiting.click();
  await button(p, 'Turn voice off').click();
  await nav(p, 'Meals');
  await p.getByLabel('Meal to plan').selectOption('Breakfast');
  await button(p, 'Plan a meal').click();
  await action(p, 'Suggest a recipe').click();
  await inspect(p, 'meal-ideas', info);
  await action(p, 'Close').click();
  await action(p, 'Close').click();
  await nav(p, 'Home');
  await household(p);
  await button(p, 'Settings').click();
  await top(p)
    .getByRole('button', { name: /^Google Drive/ })
    .click();
  await action(p, 'Install Family lists').click();
  await action(p, 'Show installation code').click();
  await expect(p.getByRole('img', { name: 'Install Family lists on your phone' })).toBeVisible();
  await inspect(p, 'lists-qr', info);
  await action(p, 'End installation').click();
});

test('a cook can choose and stop a reader without scrolling past the photo on a small phone', async ({
  calendar,
  phone,
}, info) => {
  const wall = calendar.page;
  await phone.setViewportSize({ width: 320, height: 660 });
  await household(wall);
  await pair(wall, phone, await offerPairing(wall), true);
  await button(phone, 'Photos').click();
  await phone.getByLabel('Choose cookbook pages').setInputFiles(await printedPage(phone));
  await expect(phone.getByRole('img', { name: 'Cookbook page 1' })).toBeVisible();
  const printed = button(phone, 'Read printed text');
  await expect(printed).toBeInViewport({ ratio: 1, timeout: 2000 });
  await expect(button(phone, 'Read with local AI')).toBeInViewport({ ratio: 1 });
  await inspect(phone, 'phone-readers', info);
  let release!: () => void;
  const held = new Promise<void>((done) => {
    release = done;
  });
  await phone.route('**/reader/eng.traineddata', async (route) => {
    await held;
    await route.abort();
  });
  try {
    await printed.click();
    const cancel = button(phone, 'Cancel reading');
    await expect(cancel).toBeInViewport({ ratio: 1 });
    await cancel.click();
    await expect(phone.getByRole('alert')).toContainText('draft is unchanged');
    await expect(printed).toBeEnabled();
    await expect(phone.getByRole('img', { name: 'Cookbook page 1' })).toBeVisible();
    await expect(phone.getByLabel('Recipe name')).toHaveValue('');
  } finally {
    release();
  }
});
