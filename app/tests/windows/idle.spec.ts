import { test, expect, button, action, field, freeze, nav, tap, top } from './fixtures.ts';

test('two real idle minutes, slideshow advance, single wake tap and edit protection @wallclock', async ({
  calendar,
}) => {
  test.setTimeout(310_000);
  const p = calendar.page;
  const target = p.getByText('Unload dishwasher', { exact: true });
  const box = (await target.boundingBox())!;
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  const started = Date.now();
  await p.mouse.move(90, 80);
  const frame = p.getByRole('dialog', { name: 'Idle slideshow' });
  await frame.waitFor({ timeout: 135_000 });
  const elapsed = Date.now() - started;
  expect(elapsed).toBeGreaterThanOrEqual(119_000);
  expect(elapsed).toBeLessThan(135_000);
  await expect(frame.locator('img')).toHaveAttribute('src', /forest/, { timeout: 15_000 });
  await tap(p, x, y);
  await expect(frame).toHaveCount(0);
  await expect(p.getByRole('checkbox', { name: /Unload dishwasher/ })).not.toBeChecked();
  await tap(p, x, y);
  await expect(p.locator('.home-chores')).toContainText('2 of 3 done');
  await nav(p, 'Lists');
  await button(p, 'List').click();
  await field(p, 'List name').fill('Keep this draft');
  await p.waitForTimeout(125_000);
  await expect(field(p, 'List name')).toHaveValue('Keep this draft');
  await expect(frame).toHaveCount(0);
  await action(p, 'Cancel').click();
});

test('idle shield does not activate the menu beneath, Escape and touch return to the previous view', async ({
  calendar,
}) => {
  const p = calendar.page;
  await freeze(p);
  await nav(p, 'Lists');
  const home = await button(p, 'Home').boundingBox();
  await p.clock.fastForward(119_000);
  await expect(p.locator('dialog')).toHaveCount(0);
  await p.clock.fastForward(1500);
  await expect(top(p)).toHaveAccessibleName('Idle slideshow');
  await tap(p, home!.x + 15, home!.y + 15);
  await expect(top(p)).toHaveCount(0);
  await expect(p.getByRole('heading', { name: 'Shared lists' })).toBeVisible();
  await p.clock.fastForward(121_000);
  await p.keyboard.press('Escape');
  await expect(p.locator('dialog')).toHaveCount(0);
  await expect(p.getByRole('heading', { name: 'Shared lists' })).toBeVisible();
});

test('a closed mealtime menu and a focused checklist item allow idle photos', async ({ calendar }) => {
  const p = calendar.page;
  await freeze(p);
  await nav(p, 'Meals');
  const choice = p.getByLabel('Meal to plan');
  await choice.focus();
  await choice.selectOption('Lunch');
  await expect(choice).toBeFocused();
  await p.clock.runFor(200);
  await p.clock.fastForward(119_000);
  await expect(p.locator('dialog')).toHaveCount(0);
  await p.clock.fastForward(2000);
  await expect(top(p)).toHaveAccessibleName('Idle slideshow');
  await tap(p, 120, 46);
  await expect(choice).toHaveValue('Lunch');
  await expect(p.locator('dialog')).toHaveCount(0);
  await nav(p, 'Lists');
  const checkbox = p.getByRole('checkbox', { name: /Lemons/ });
  await checkbox.focus();
  await expect(checkbox).toBeFocused();
  await p.clock.runFor(200);
  await p.clock.fastForward(121_000);
  await expect(top(p)).toHaveAccessibleName('Idle slideshow');
  await p.keyboard.press('Escape');
  await expect(checkbox).not.toBeChecked();
});

test('an unfinished list resists idle for an hour and the timer restarts on cancel', async ({
  calendar,
}) => {
  const p = calendar.page;
  await freeze(p);
  await nav(p, 'Lists');
  await button(p, 'List').click();
  await field(p, 'List name').fill('In progress');
  await p.clock.fastForward(3600_000);
  await expect(field(p, 'List name')).toHaveValue('In progress');
  await action(p, 'Cancel').click();
  // Let Preact run the after-paint effect that starts the new inactivity timer.
  await p.clock.runFor(100);
  await p.clock.fastForward(119_000);
  await expect(p.locator('dialog')).toHaveCount(0);
  await p.clock.fastForward(2000);
  await expect(top(p)).toHaveAccessibleName('Idle slideshow');
});
