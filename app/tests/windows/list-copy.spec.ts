import { AxeBuilder } from '@axe-core/playwright';
import { test, expect, nav, button, top, action } from './fixtures.ts';

test('list names keep usable space on a small wall before and after taking a shopping copy', async ({
  calendar,
}) => {
  const wall = calendar.page;
  await wall.setViewportSize({ width: 960, height: 540 });
  await nav(wall, 'Lists');
  const sidebar = wall.getByRole('region', { name: 'My lists' });
  const label = sidebar.getByText('Groceries', { exact: true });
  await expect(label).toBeVisible({ timeout: 1800 });
  await expect(sidebar.getByText('Household', { exact: true })).toBeVisible();
  await button(wall, 'Take groceries with me').click();
  await expect(top(wall).getByRole('img', { name: 'Shopping list code' })).toBeInViewport({ ratio: 1 });
  const violations = (await new AxeBuilder({ page: wall }).setLegacyMode().analyze()).violations;
  expect(violations.map((v) => v.id)).toEqual([]);
  await wall.keyboard.press('Tab');
  await expect(top(wall).getByRole('region', { name: 'Shopping list text' })).toBeFocused();
  await action(wall, 'Close').click();
  await sidebar.getByText('Household', { exact: true }).click();
  await expect(wall.getByRole('heading', { name: 'Household', exact: true })).toBeVisible();
  await expect(label).toBeVisible();
});

test('the shopping QR waits for Windows to save an in-flight checkmark', async ({ calendar }) => {
  const wall = calendar.page;
  await nav(wall, 'Lists');
  const first = wall.getByRole('checkbox', { name: /Lemons/ });
  const copy = button(wall, 'Take groceries with me');
  // Check the next render in the same event loop turn, before Windows can
  // return its save result. The checkbox is already showing the new value.
  const state = await first.evaluate(async (item) => {
    (item as HTMLInputElement).click();
    await Promise.resolve();
    const trigger = document.querySelector<HTMLButtonElement>(
      'button[aria-label="Take groceries with me"]',
    )!;
    return { committing: item.getAttribute('aria-busy'), copyDisabled: trigger.disabled };
  });
  expect(state).toEqual({ committing: 'true', copyDisabled: true });
  await copy.click();
  await expect(top(wall)).not.toContainText('Lemons');
});
