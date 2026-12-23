import { AxeBuilder } from '@axe-core/playwright';
import { expect, button, top, action, field, household, nav } from './fixtures.ts';
import { test, offerPairing, pair } from './phones.ts';

test.use({ hasTouch: true, viewport: { width: 320, height: 648 } });

test('a long offline trip survives a reload and lost first reply, leaving a keyboard-readable history of just the last 50 changes', async ({
  calendar,
  phone,
}) => {
  test.setTimeout(90000);
  const wall = calendar.page;
  await wall.setViewportSize({ width: 960, height: 540 });
  await household(wall);
  await nav(wall, 'Lists');
  await button(wall, 'Item').click();
  await action(wall, 'Add several').click();
  const names = Array.from({ length: 53 }, (_, i) => 'Purchase ' + (i + 1));
  await field(wall, 'Items, one per line').fill(names.join('\n'));
  await action(wall, 'Add 53 items').click();
  await nav(wall, 'Home');
  const address = await offerPairing(wall);
  await pair(wall, phone, address);
  await action(wall, 'Close').click();
  await action(wall, 'Close').click();
  await expect(phone.getByText('Available offline')).toBeVisible();
  await phone.context().setOffline(true);
  for (const name of names) await phone.getByRole('checkbox', { name, exact: true }).check();
  await expect(phone.getByRole('status')).toContainText('53 pending');
  await phone.reload();
  await expect(phone.getByRole('checkbox', { checked: true })).toHaveCount(53);

  const sent: number[] = [];
  await phone.route('**/exchange', async (route) => {
    const body = route.request().postDataJSON();
    if (body.action !== 'sync') return route.continue();
    sent.push(body.changes.length);
    if (sent.length > 1) return route.continue();
    await route.fetch();
    await route.abort();
  });
  await phone.context().setOffline(false);
  await expect(phone.getByRole('status')).toHaveText('Synced', { timeout: 22000 });
  expect(sent).toEqual([50, 50, 3]);
  await expect(phone.getByRole('checkbox', { checked: true })).toHaveCount(53);
  await nav(wall, 'Lists');
  await expect(wall.getByRole('checkbox', { checked: true })).toHaveCount(53);
  await nav(wall, 'Home');
  await expect(wall.getByText('Grocery activity')).toHaveCount(0);
  await button(wall, 'Settings').click();
  await top(wall)
    .getByRole('button', { name: /^Grocery activity/ })
    .click();
  const log = top(wall).getByRole('listitem');
  await expect(log).toHaveCount(50);
  await expect(log.first()).toContainText('Checked off Purchase 53');
  await expect(log.last()).toContainText('Checked off Purchase 4');
  const violations = (await new AxeBuilder({ page: wall }).setLegacyMode().analyze()).violations;
  expect(violations.map((v) => v.id)).toEqual([]);
  await wall.keyboard.press('Tab');
  await expect(top(wall).getByRole('list')).toBeFocused();
  await wall.keyboard.press('End');
  await expect(log.last()).toBeInViewport();
});

test('a phone keeps a pending checkmark after the display stops and the last tab closes', async ({
  calendar,
  phone,
}) => {
  const wall = calendar.page;
  await household(wall);
  const address = await offerPairing(wall);
  await pair(wall, phone, address);
  await action(wall, 'Close').click();
  await action(wall, 'Close').click();
  await phone.getByLabel('Grocery item').fill('Milk');
  await button(phone, 'Add item').click();
  const milk = phone.getByRole('checkbox', { name: 'Milk' });
  await expect(milk).toBeVisible();
  await expect(phone.getByRole('status')).toHaveText('Synced');
  await expect(phone.getByText('Available offline')).toBeVisible();

  // Stop the real listener. The browser still has a connection to the network.
  await calendar.restart(true);
  await expect(fetch(address)).rejects.toThrow();
  await milk.check();
  await expect(phone.getByRole('status')).toHaveText('Offline · 1 pending', { timeout: 12000 });
  await phone.reload();
  await expect(milk).toBeChecked();

  const context = phone.context();
  await phone.close();
  const reopened = await context.newPage();
  await reopened.goto(address);
  await expect(reopened.getByRole('checkbox', { name: 'Milk' })).toBeChecked();
  await expect(reopened.getByRole('status')).toHaveText('Offline · 1 pending', { timeout: 12000 });
});
