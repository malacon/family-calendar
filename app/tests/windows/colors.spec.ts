import { action, button, expect, household, nav, test, top } from './fixtures.ts';

test('eight family members have distinct colors, can spot used colors and save a new one', async ({
  calendar,
}) => {
  let p = calendar.page;
  const names = ['Alex', 'Blair', 'Charlie', 'Devon', 'Elliot', 'Finley', 'Brooke', 'Harper'];
  await p.setViewportSize({ width: 1366, height: 768 });
  await household(p, 'Eight people', names);
  await nav(p, 'Calendar');
  const dots = p.locator('.legend button[aria-pressed] i');
  await expect(dots).toHaveCount(9);
  const colors = await dots.evaluateAll((icons) =>
    icons.map((i) => getComputedStyle(i).backgroundColor),
  );
  expect(new Set(colors).size).toBe(9);
  await nav(p, 'Family');
  await p.getByTitle('Edit member Alex').click();
  const swatches = top(p).getByRole('group', { name: 'Calendar color' }).getByRole('button');
  expect(await swatches.count()).toBeGreaterThanOrEqual(24);
  await expect(swatches.filter({ hasText: 'BL' })).toHaveAccessibleDescription(/Blair/);
  await expect(swatches.filter({ hasText: 'BR' })).toHaveAccessibleDescription(/Brooke/);
  await swatches.filter({ hasText: 'BL' }).click();
  await expect(top(p)).toContainText('Also used by Blair');
  await p.setViewportSize({ width: 800, height: 450 });
  const rects = await swatches.evaluateAll((items) =>
    items.map((b) => {
      const { width, height, left, right } = b.getBoundingClientRect();
      return { width, height, left, right };
    }),
  );
  expect(
    rects.every((r) => r.width >= 44 && r.height >= 44 && r.left >= 0 && r.right <= 800),
  ).toBeTruthy();
  await action(p, 'Coral').click();
  await expect(action(p, 'Coral')).toHaveAttribute('aria-pressed', 'true');
  const coral = await action(p, 'Coral')
    .locator('span')
    .first()
    .evaluate((el) => getComputedStyle(el).backgroundColor);
  await action(p, 'Save changes').click();
  p = await calendar.restart();
  await nav(p, 'Calendar');
  await expect(button(p, 'Alex and shared events').locator('i')).toHaveCSS('background-color', coral);
  await button(p, 'Harper and shared events').click();
  await expect(button(p, 'Harper and shared events')).toHaveAttribute('aria-pressed', 'true');
  await nav(p, 'Family');
  await p.getByTitle('Edit member Blair').click();
  await action(p, 'Pine').click();
  await action(p, 'Save changes').click();
  const badge = p.getByTitle('Edit member Blair').locator('.avatar');
  await expect(badge).toHaveText('BL');
  await expect(badge).toHaveCSS('background-color', 'rgb(64, 121, 90)');
  await p.getByTitle('Edit member Brooke').click();
  await expect(action(p, 'Pine · BL')).toHaveText('BL');
  await expect(action(p, 'Pine · BL').locator('span')).toHaveCSS(
    'background-color',
    'rgb(64, 121, 90)',
  );
});
