import {
  test,
  expect,
  household,
  button,
  field,
  action,
  top,
  section,
  setting,
  choose,
} from './fixtures.ts';
import { test as googleTest, connectCalendar } from '../google.ts';

test('each section shows its current choices and fits the wall panel without scrolling', async ({
  calendar,
}) => {
  let p = calendar.page;
  await household(p);
  await p.setViewportSize({ width: 1366, height: 768 });
  await button(p, 'Settings').click();
  const rows = (name: string) => top(p).getByRole('region', { name, exact: true });
  for (const name of ['Household', 'Display', 'Phones', 'Connections', 'Backup & demo'] as const) {
    await section(p, name).click();
    await expect(section(p, name)).toHaveAttribute('aria-pressed', 'true');
    expect(
      await rows(name).evaluate((el) => el.scrollHeight - el.clientHeight),
      name,
    ).toBeLessThanOrEqual(1);
  }
  await choose(p, 'Clock', '24 hour');
  await choose(p, 'Week starts on', 'Monday');
  await setting(p, 'Awake hours');
  await field(p, 'Keep the screen awake while plugged in').check();
  await field(p, 'Limit to certain hours').check();
  await action(p, 'Save').click();
  await setting(p, 'Slideshow timing');
  await field(p, 'Start photos after inactivity').selectOption('10');
  await action(p, 'Save').click();
  await expect(rows('Display')).toContainText('07:00 – 21:00');
  await expect(rows('Display')).toContainText('After 10 minutes');
  await setting(p, 'Name & servings');
  await field(p, 'Household servings').fill('5');
  await action(p, 'Save').click();
  await expect(rows('Household')).toContainText('5 servings');
  p = await calendar.restart();
  await button(p, 'Settings').click();
  await expect(rows('Household')).toContainText('5 servings');
  await section(p, 'Display').click();
  await expect(action(p, '24 hour')).toHaveAttribute('aria-pressed', 'true');
  await expect(action(p, 'Monday')).toHaveAttribute('aria-pressed', 'true');
  await expect(rows('Display')).toContainText('07:00 – 21:00');
});

test('small windows keep every section and row within reach', async ({ calendar }) => {
  const p = calendar.page;
  await household(p);
  await p.setViewportSize({ width: 800, height: 450 });
  await button(p, 'Settings').click();
  await setting(p, 'Voice commands');
  await action(p, 'Cancel').click();
  await setting(p, 'Switch to demo');
  await expect(p.locator('.demo-mark')).toBeVisible();
  await button(p, 'Settings').click();
  await expect(action(p, 'Use my household')).toBeInViewport({ ratio: 1 });
  await setting(p, 'Reset demo');
  await expect(top(p)).toHaveAccessibleName('Reset the demo?');
  await action(p, 'Cancel').click();
  for (const part of ['.settings-layout', '.settings-rows', '.settings-sections'])
    expect(
      await top(p)
        .locator(part)
        .evaluate((el) => el.scrollWidth - el.clientWidth),
      part,
    ).toBeLessThanOrEqual(1);
});

googleTest(
  'Settings points to a Google account that has stopped syncing',
  async ({ calendar, google }) => {
    let p = calendar.page;
    await connectCalendar(p);
    await button(p, 'Settings').click();
    await expect(section(p, 'Connections')).toHaveAccessibleName('Connections');
    google.revoke = true;
    p = await calendar.restart();
    await expect(p.getByText('Check sync', { exact: true })).toBeVisible();
    await button(p, 'Settings').click();
    await expect(section(p, 'Connections')).toHaveAccessibleName('Connections Needs attention');
    await section(p, 'Connections').click();
    await expect(top(p).getByRole('region', { name: 'Connections' })).toContainText('Check sync');
  },
);
