import { test, expect, household, button, field, action, top, nav } from './fixtures.ts';

test('an optional administrator PIN protects pairing and member management but leaves groceries accessible', async ({
  calendar,
}) => {
  let p = calendar.page;
  await household(p);
  await button(p, 'Settings').click();
  await top(p)
    .getByRole('button', { name: /^Administrator PIN/ })
    .click();
  await field(p, 'New PIN').fill('391084');
  await field(p, 'Confirm PIN').fill('391084');
  await action(p, 'Save PIN').click();
  await expect(p.locator('dialog')).toHaveCount(0);
  p = await calendar.restart();
  await button(p, 'Set up weather').click();
  await expect(field(p, 'Administrator PIN')).toBeVisible();
  await action(p, 'Cancel').click();
  await nav(p, 'Lists');
  await button(p, 'Item').click();
  await field(p, 'Item').fill('Apples');
  await action(p, 'Add item').click();
  await nav(p, 'Family');
  await p.getByTitle('Edit member Alex').click();
  await expect(field(p, 'Administrator PIN')).toBeVisible();
  await action(p, 'Cancel').click();
  await nav(p, 'Home');
  await button(p, 'Settings').click();
  await field(p, 'Administrator PIN').fill('123456');
  await action(p, 'Unlock').click();
  await expect(top(p).getByRole('alert')).toContainText('Check the PIN');
  await expect(top(p).getByText('Phone companion')).toHaveCount(0);
  await field(p, 'Administrator PIN').fill('391084');
  await action(p, 'Unlock').click();
  await expect(top(p).getByText('Phone companion')).toBeVisible();
  await top(p)
    .getByRole('button', { name: /^Administrator PIN/ })
    .click();
  await field(p, 'Current PIN').fill('391084');
  await action(p, 'Remove PIN').click();
  await expect(p.locator('dialog')).toHaveCount(0);
  await button(p, 'Settings').click();
  await expect(top(p).getByText('Phone companion')).toBeVisible();
});
