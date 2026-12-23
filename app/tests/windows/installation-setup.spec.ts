import type { Page } from '@playwright/test';
import { test, offerPairing, pair } from './phones.ts';
import { expect, button, action, household, top } from './fixtures.ts';
import { openSheet, shoppingCloud } from '../shop.ts';

const project = {
  clientId: '12345-household.apps.googleusercontent.com',
  apiKey: 'AIza' + 'x'.repeat(35),
};
async function install(p: Page) {
  await button(p, 'Settings').click();
  await top(p)
    .getByRole('button', { name: /^Google Drive/ })
    .click();
  await action(p, 'Install Family lists').click();
}
async function show(p: Page) {
  await action(p, 'Show installation code').click();
  return top(p).getByLabel('Family lists address').innerText();
}
test('the owner can prepare public settings once from a paired phone and choose whether to include them in each installation', async ({
  calendar,
  phone,
  browser,
}) => {
  test.setTimeout(90000);
  const wall = calendar.page;
  await household(wall);
  const url = await offerPairing(wall);
  await pair(wall, phone, url);
  await expect(phone.getByRole('heading', { name: 'Groceries' })).toBeVisible();
  await action(wall, 'Allow setup on Kitchen phone').click();
  await top(wall).getByLabel('Allow connecting the owner’s Drive').check();
  await action(wall, 'Allow for 10 minutes').click();
  await action(wall, 'Close').click();
  await action(wall, 'Close').click();
  await button(phone, 'Household setup').click();
  await phone.setViewportSize({ width: 320, height: 700 });
  await phone.getByText('Prepare Family lists', { exact: true }).click({ timeout: 7000 });
  await phone.getByLabel('Lists Web client ID').fill(project.clientId);
  await phone.getByLabel('Restricted Picker browser key').fill('GOCSPX-example-private-value');
  await expect(button(phone, 'Save on display')).toBeDisabled();
  await phone.getByLabel('Restricted Picker browser key').fill(project.apiKey);
  expect(await phone.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await button(phone, 'Save on display').click();
  await expect(phone.getByText(/Project 12345 is ready/)).toBeVisible();
  await button(phone, 'Finish setup').click();
  await expect(button(phone, 'Household setup')).toHaveCount(0);
  expect(await phone.evaluate(() => JSON.stringify([localStorage, sessionStorage]))).not.toContain(
    project.apiKey,
  );
  await calendar.restart();
  const p = calendar.page;
  await install(p);
  const checkbox = top(p).getByLabel('Include public settings for project 12345');
  await expect(checkbox).not.toBeChecked();
  const blank = await show(p);
  expect(await (await phone.request.get(blank + 'config.json')).json()).toEqual({});
  await action(p, 'End installation').click();
  await checkbox.check();
  const address = await show(p);
  expect(address).toMatch(/^http:\/\/127\.0\.0\.1:\d+\/$/);
  expect(await (await phone.request.get(address + 'config.json')).json()).toEqual(project);
  const cloud = await shoppingCloud();
  try {
    const shopper = await cloud.phone(browser, 'parent', undefined, address);
    await expect(button(shopper, 'Continue with Google')).toBeEnabled();
    await expect(shopper.getByText(/Project 12345/)).toBeVisible();
    await openSheet(shopper);
    await expect(shopper.getByRole('status')).toHaveText('Synced');
  } finally {
    await cloud.close();
  }
  await action(p, 'End installation').click();
  await action(p, 'Forget project settings').click();
  await expect(checkbox).toHaveCount(0);
  const after = await show(p);
  expect(await (await phone.request.get(after + 'config.json')).json()).toEqual({});
});

test('regular pairing and household setup alone cannot set a project, and the display can prepare its own installer', async ({
  calendar,
  phone,
}) => {
  const p = calendar.page;
  await household(p);
  await pair(p, phone, await offerPairing(p));
  await expect(phone.getByRole('heading', { name: 'Groceries' })).toBeVisible();
  const send = (extra: Record<string, string> = {}) =>
    phone.evaluate(
      async (payload) =>
        (
          await fetch('/exchange', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              action: 'prepareLists',
              token: localStorage.getItem('family-calendar.browser'),
              ...payload,
            }),
          })
        ).json(),
      { ...project, ...extra },
    );
  expect(await send()).toEqual({ status: 'forbidden' });
  await action(p, 'Allow setup on Kitchen phone').click();
  await action(p, 'Allow for 10 minutes').click();
  await action(p, 'Close').click();
  await action(p, 'Close').click();
  await button(phone, 'Household setup').click();
  await expect(phone.getByText('Prepare Family lists')).toHaveCount(0);
  expect(await send()).toEqual({ status: 'forbidden' });
  expect(await send({ client_secret: 'example' })).toEqual({ status: 'invalid' });
  expect(await send({ apiKey: 'secret-instead-of-browser-key' })).toEqual({ status: 'invalid' });
  await button(phone, 'Finish setup').click();
  await install(p);
  await top(p).getByText('Prepare Family lists', { exact: true }).click();
  await top(p).getByLabel('Lists Web client ID').fill(project.clientId);
  await top(p).getByLabel('Restricted Picker browser key').fill(project.apiKey);
  await action(p, 'Save on display').click();
  await top(p).getByLabel('Include public settings for project 12345').check();
  const address = await show(p);
  expect(await (await phone.request.get(address + 'config.json')).json()).toEqual(project);
  await action(p, 'End installation').click();
  await expect(top(p).getByLabel('Include public settings for project 12345')).not.toBeChecked();
});
