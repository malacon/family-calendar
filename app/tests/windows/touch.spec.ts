import { connectedTest as test } from '../google.ts';
import type { Locator, Page } from '@playwright/test';
import { expect, button, action, field, freeze, nav, tap, top, section } from './fixtures.ts';
import { addDays, dateKey } from '../../src/domain/dates.ts';

async function touch(p: Page, target: Locator) {
  await target.scrollIntoViewIfNeeded();
  const box = (await target.boundingBox())!;
  expect(box.width).toBeGreaterThanOrEqual(44);
  expect(box.height).toBeGreaterThanOrEqual(44);
  await tap(p, box.x + box.width / 2, box.y + box.height / 2);
}

async function swipe(p: Page, target: Locator, dx: number, dy = 0) {
  const session = await p.context().newCDPSession(p);
  const box = (await target.boundingBox())!;
  const x = Math.round(box.x + box.width / 2);
  const y = Math.round(box.y + box.height / 2);
  try {
    await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
    for (let i = 1; i <= 6; i++)
      await session.send('Input.dispatchTouchEvent', {
        type: 'touchMove',
        touchPoints: [{ x: x + (dx * i) / 6, y: y + (dy * i) / 6 }],
      });
    await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  } finally {
    await session.detach();
  }
}

test('swiping pages the calendar, meal week, date picker and frame without a stray tap', async ({
  calendar,
}) => {
  const p = calendar.page;
  await freeze(p, '2027-01-31T09:45:00');
  await nav(p, 'Calendar');
  const month = p.locator('.month-grid');
  await swipe(p, month, -280);
  await expect(p.locator('.month-cell.selected')).toHaveAttribute('data-day', '2027-02-28');
  await expect(p.locator('dialog')).toHaveCount(0);
  await swipe(p, month, 260);
  await expect(p.locator('.month-cell.selected')).toHaveAttribute('data-day', '2027-01-31');
  await p.keyboard.press('PageDown');
  await p.keyboard.press('PageDown');
  await expect(p.locator('.month-cell.selected')).toHaveAttribute('data-day', '2027-03-31');
  await button(p, 'Week').click();
  await swipe(p, p.locator('.week-wall'), -230);
  await expect(p.locator('h1')).toContainText('Apr 4');
  await expect(top(p)).toHaveCount(0);
  await p.keyboard.press('Control+f');
  await expect(top(p)).toHaveAccessibleName('Find an event');
  await action(p, 'Close').click();
  await button(p, 'Agenda').click();
  await swipe(p, p.locator('.agenda-days'), -180);
  await expect(p.locator('h1')).toHaveText('May 2027');
  await button(p, 'Add event').click();
  await action(p, 'Choose date').click();
  await swipe(p, top(p).locator('.picker-days'), -155);
  await expect(top(p).locator('.picker-month')).toContainText('June 2027');
  await action(p, 'Close').click();
  await action(p, 'Cancel').click();
  await nav(p, 'Meals');
  await swipe(p, p.locator('.meal-week'), -180);
  await expect(p.locator('.subtitle')).toContainText('Feb 7');
  await expect(top(p)).toHaveCount(0);
  await nav(p, 'Photos');
  await action(p, 'Pause slideshow').click();
  await swipe(p, p.locator('.dismiss-photo'), -270);
  await expect(top(p).locator('.slide')).toHaveAttribute('src', /forest/);
  await swipe(p, p.locator('.dismiss-photo'), 245);
  await expect(top(p).locator('.slide')).toHaveAttribute('src', /lake/);
  await tap(p, 500, 290);
  await expect(top(p)).toHaveCount(0);
  await expect(p.locator('.meal-week')).toBeVisible();
});

test('touch selects tomorrow, a PM start, exact minutes and an optional end', async ({ calendar }) => {
  const p = calendar.page;
  await p.setViewportSize({ width: 1366, height: 711 });
  await touch(p, button(p, 'Add event'));
  await field(p, 'Event name').fill('Evening walk');
  await touch(p, field(p, 'Date'));
  await expect(top(p)).toHaveAccessibleName('Date');
  await touch(p, action(p, 'Tomorrow'));
  await expect(field(p, 'Date')).toHaveValue(addDays(dateKey(), 1));
  await touch(p, action(p, 'Choose start time'));
  await touch(p, action(p, 'PM'));
  await touch(p, action(p, '7'));
  await touch(p, action(p, '35'));
  await touch(p, action(p, 'One minute later'));
  await touch(p, action(p, 'Set time'));
  await expect(field(p, 'Start time')).toHaveValue('19:36');
  await touch(p, field(p, 'End time (optional)'));
  await expect(top(p).locator('time')).toHaveText('8:36 PM');
  await touch(p, action(p, '7'));
  await expect(action(p, 'Set time')).toBeDisabled();
  await touch(p, action(p, '8'));
  await touch(p, action(p, '45'));
  await touch(p, action(p, 'Set time'));
  await expect(field(p, 'End time (optional)')).toHaveValue('20:45');
  await touch(p, action(p, 'Save to Google'));
  await expect(p.locator('dialog')).toHaveCount(0);
});

test('six-row months remain selectable by touch and 24-hour mode has usable hour targets', async ({
  calendar,
}) => {
  const p = calendar.page;
  await p.setViewportSize({ width: 1093, height: 614 });
  await freeze(p, '2026-08-01T10:15:00');
  await touch(p, button(p, 'Settings'));
  await touch(p, section(p, 'Display'));
  await touch(p, action(p, '24 hour'));
  await expect(action(p, '24 hour')).toHaveAttribute('aria-pressed', 'true');
  await expect(top(p)).toHaveAccessibleName('Settings');
  await action(p, 'Close').click();
  await touch(p, button(p, 'Add event'));
  await touch(p, action(p, 'Choose date'));
  await expect(top(p).locator('.picker-days button')).toHaveCount(42);
  await touch(p, action(p, 'Monday, August 31, 2026'));
  await expect(field(p, 'Date')).toHaveValue('2026-08-31');
  await touch(p, action(p, 'Choose start time'));
  await expect(top(p).locator('.all-hours button')).toHaveCount(24);
  await touch(p, action(p, '23'));
  await touch(p, action(p, '55'));
  await touch(p, action(p, 'Set time'));
  await expect(field(p, 'Start time')).toHaveValue('23:55');
  await action(p, 'Cancel').click();
});

test('Escape and the close icon protect drafts while leaving pickers and date jumps easy to dismiss', async ({
  calendar,
}) => {
  const p = calendar.page;
  await nav(p, 'Calendar');
  await button(p, 'Agenda').click();
  await button(p, 'Add event').click();
  await field(p, 'Event name').fill('Paperwork');
  await touch(p, action(p, 'Choose date'));
  await p.keyboard.press('Escape');
  await expect(top(p)).toHaveAccessibleName('New Google event');
  await p.keyboard.press('Escape');
  await expect(top(p)).toHaveAccessibleName('Discard changes?');
  await touch(p, action(p, 'Keep editing'));
  await expect(field(p, 'Event name')).toHaveValue('Paperwork');
  await touch(p, action(p, 'Close'));
  await touch(p, action(p, 'Discard'));
  await expect(p.locator('dialog')).toHaveCount(0);
  await expect(p.locator('.agenda-details')).not.toContainText('Paperwork');
  await p.getByTitle('Go to date').click();
  await field(p, 'Date').fill('2028-01-03');
  await p.keyboard.press('Escape');
  await expect(p.locator('dialog')).toHaveCount(0);
});

test('a resized window keeps the focused field and save button visible during typing', async ({
  calendar,
}) => {
  const p = calendar.page;
  await p.setViewportSize({ width: 1366, height: 711 });
  await button(p, 'Add event').click();
  await field(p, 'Event name').fill('Kitchen calendar test');
  const notes = top(p).locator('textarea');
  await notes.fill('Remember extra clothes');
  await p.setViewportSize({ width: 1366, height: 310 });
  await expect(notes).toBeInViewport({ ratio: 0.99 });
  await expect(notes).toBeFocused();
  await p.keyboard.type(' and a raincoat');
  await expect(notes).toHaveValue('Remember extra clothes and a raincoat');
  await expect(action(p, 'Save to Google')).toBeInViewport({ ratio: 0.99 });
  await p.setViewportSize({ width: 1024, height: 280 });
  await expect(notes).toBeInViewport({ ratio: 0.99 });
  await expect(action(p, 'Save to Google')).toBeInViewport({ ratio: 0.99 });
  await touch(p, action(p, 'Save to Google'));
  await expect(top(p)).toHaveCount(0);
  await p.setViewportSize({ width: 1366, height: 711 });
  await p.locator('.event-rows').getByText('Kitchen calendar test').click();
  await action(p, 'Edit event').click();
  await expect(top(p).locator('textarea')).toHaveValue('Remember extra clothes and a raincoat');
});

test('docked keyboard overlays leave save actions above the keyboard', async ({ calendar }) => {
  const p = calendar.page;
  await p.setViewportSize({ width: 1366, height: 768 });
  await button(p, 'Add event').click();
  const notes = top(p).locator('textarea');
  await notes.fill('At the bottom of the form');
  // Simulate a keyboard that reports its bounds without resizing the layout.
  await p.evaluate(() => {
    const keyboard = (navigator as Navigator & { virtualKeyboard: EventTarget }).virtualKeyboard;
    Object.defineProperty(keyboard, 'boundingRect', {
      configurable: true,
      value: new DOMRect(0, 350, 1366, 418),
    });
    keyboard.dispatchEvent(new Event('geometrychange'));
  });
  await expect
    .poll(async () => {
      const box = (await action(p, 'Save to Google').boundingBox())!;
      return box.y + box.height;
    })
    .toBeLessThan(350);
  await expect(notes).toBeInViewport({ ratio: 0.99 });
  await expect(notes).toBeFocused();
  await p.evaluate(() => {
    const keyboard = (navigator as Navigator & { virtualKeyboard: EventTarget }).virtualKeyboard;
    Reflect.deleteProperty(keyboard, 'boundingRect');
    keyboard.dispatchEvent(new Event('geometrychange'));
  });
  await expect
    .poll(async () => (await action(p, 'Save to Google').boundingBox())!.y)
    .toBeGreaterThan(550);
  await expect(notes).toHaveValue('At the bottom of the form');
});

test('an overnight appointment can end early tomorrow by touch without entering a temporary end time', async ({
  calendar,
  google,
}) => {
  const p = calendar.page;
  await touch(p, button(p, 'Add event'));
  await field(p, 'Event name').fill('Overnight train');
  await field(p, 'Start time').fill('23:59');
  await expect(action(p, 'Choose end date')).toBeVisible({ timeout: 2500 });
  await touch(p, action(p, 'Choose end date'));
  await touch(p, action(p, 'Tomorrow'));
  const tomorrow = addDays(dateKey(), 1);
  await expect(field(p, 'End date (optional)')).toHaveValue(tomorrow);
  await touch(p, action(p, 'Choose end time'));
  await touch(p, action(p, 'AM'));
  await touch(p, action(p, '6'));
  await touch(p, action(p, '15'));
  await touch(p, action(p, 'Set time'));
  await touch(p, action(p, 'Save to Google'));
  await expect(p.locator('dialog')).toHaveCount(0);
  expect(google.events[google.account][0].end.dateTime).toBe(
    new Date(tomorrow + 'T06:15:00').toISOString(),
  );
});
