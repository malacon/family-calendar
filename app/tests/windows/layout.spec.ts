import {
  connectedTest,
  openCalendarSettings,
  closeCalendarSettings,
  sampleEvent,
  test as googleTest,
} from '../google.ts';
import { dateKey } from '../../src/domain/dates.ts';
import { AxeBuilder } from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { action, button, expect, field, freeze, household, nav, test, top } from './fixtures.ts';

async function checkScreen(page: Page, screen: string) {
  const result = await new AxeBuilder({ page }).setLegacyMode().analyze();
  expect
    .soft(
      result.violations.map((v) => ({
        rule: v.id,
        target: v.nodes[0].target,
        detail: v.nodes[0].failureSummary,
      })),
      screen,
    )
    .toEqual([]);
}

googleTest(
  'the series, people, color and week controls stay accessible with eight family members',
  async ({ calendar, google }) => {
    const p = calendar.page;
    const parent = {
      ...sampleEvent('Piano lesson', dateKey(), 15, 'masterabc'),
      recurrence: ['RRULE:FREQ=WEEKLY;COUNT=15'],
    };
    parent.start.timeZone = parent.end.timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    google.series[parent.id] = parent;
    google.events[google.account] = [
      { ...sampleEvent('Piano lesson', dateKey(), 15, 'masterabc_a'), recurringEventId: parent.id },
    ];
    const names = ['Alex', 'Blair', 'Charlie', 'Devon', 'Elliot', 'Finley', 'Grey', 'Harper'];
    await p.setViewportSize({ width: 1366, height: 768 });
    await household(p, 'Eight people', names);
    await openCalendarSettings(p);
    await action(p, 'Choose client file').click();
    await action(p, 'Connect a Google account').click();
    await action(p, 'Add Alex’s calendar').click();
    for (const name of names.slice(0, 3))
      await top(p).getByRole('checkbox', { name, exact: true }).check();
    await checkScreen(p, 'Calendar defaults');
    await action(p, 'Show calendar').click();
    await closeCalendarSettings(p);
    await expect(p.locator('.event-row .badge')).toHaveText('Alex +2');
    await p.locator('.event-row').click();
    await expect(top(p)).toContainText('Alex & Blair & Charlie');
    await action(p, 'Edit series').click();
    await action(p, 'Show for').click();
    await checkScreen(p, 'Assign series');
    await action(p, 'Done').click();
    await p.setViewportSize({ width: 800, height: 450 });
    await field(p, 'Repeat').scrollIntoViewIfNeeded();
    await expect(action(p, 'Sunday')).toBeVisible();
    await checkScreen(p, 'Edit series');
    await action(p, 'Cancel').click();
    await p.setViewportSize({ width: 1366, height: 768 });
    await nav(p, 'Family');
    await p.getByTitle('Edit member Alex').click();
    await checkScreen(p, 'Calendar colors');
    await action(p, 'Cancel').click();
    await button(p, 'Chore').click();
    await field(p, 'Repeat').selectOption('wholeWeek');
    await checkScreen(p, 'Whole-week chore');
  },
);

test('all six views, calendar modes and main editing dialogs pass automated accessibility checks', async ({
  calendar,
}) => {
  test.setTimeout(120000);
  const p = calendar.page;
  await p.setViewportSize({ width: 1366, height: 685 });
  await checkScreen(p, 'Home');
  await p.locator('.event-row').first().click();
  await checkScreen(p, 'Read-only event');
  await action(p, 'Close').click();
  await button(p, 'Settings').click();
  await checkScreen(p, 'Settings');
  await action(p, 'Quick guide').click();
  await checkScreen(p, 'Quick guide');
  await action(p, 'Close').click();
  await action(p, 'Use my household').click();
  await checkScreen(p, 'Household setup');
  await action(p, 'Cancel').click();
  await top(p).getByText('Display & time').click();
  await checkScreen(p, 'Display settings');
  await action(p, 'Cancel').click();
  await top(p).getByText('Wall display').click();
  await checkScreen(p, 'Wall display');
  await action(p, 'Cancel').click();
  await top(p).getByText('Backup & recovery').click();
  await checkScreen(p, 'Backups');
  await action(p, 'Close').click();
  await action(p, 'Close').click();
  await nav(p, 'Calendar');
  await checkScreen(p, 'Month');
  await button(p, 'Find an event').click();
  await checkScreen(p, 'Event search');
  await action(p, 'Close').click();
  await button(p, 'Week').click();
  await checkScreen(p, 'Week');
  await button(p, 'Agenda').click();
  await checkScreen(p, 'Agenda');
  await nav(p, 'Lists');
  await checkScreen(p, 'Lists');
  await button(p, 'Item').click();
  await checkScreen(p, 'New item');
  await action(p, 'Add several').click();
  await checkScreen(p, 'Add several items');
  await action(p, 'Cancel').click();
  await action(p, 'Cancel').click();
  await nav(p, 'Meals');
  await checkScreen(p, 'Meals');
  await button(p, 'Weekly groceries').click();
  await checkScreen(p, 'Weekly groceries');
  await action(p, 'Cancel').click();
  await button(p, 'Change meal').click();
  await checkScreen(p, 'Change meal');
  await action(p, 'Cancel').click();
  await button(p, 'Open recipe').click();
  await checkScreen(p, 'Recipe');
  await action(p, 'Add to groceries').click();
  await checkScreen(p, 'Ingredients');
  await action(p, 'Cancel').click();
  await action(p, 'Done').click();
  await button(p, 'Cookbooks').click();
  await checkScreen(p, 'Cookbooks');
  await action(p, 'Type recipe').click();
  await checkScreen(p, 'Recipe editor');
  await action(p, 'Cancel').click();
  await action(p, 'Close').click();
  await nav(p, 'Family');
  await checkScreen(p, 'Family');
  await button(p, 'Chore').click();
  await checkScreen(p, 'Chore editor');
  await action(p, 'Cancel').click();
  await button(p, 'Family members').click();
  await checkScreen(p, 'Family members');
  await action(p, 'Add member').click();
  await checkScreen(p, 'Member editor');
  await action(p, 'Cancel').click();
  await action(p, 'Close').click();
  await nav(p, 'Photos');
  await checkScreen(p, 'Photos');
  await button(p, 'Manage album').click();
  await checkScreen(p, 'Album');
});

test('F1 opens the right offline guide section and each on-screen topic fits in landscape', async ({
  calendar,
}) => {
  const p = calendar.page;
  await nav(p, 'Lists');
  await p.keyboard.press('F1');
  await expect(top(p)).toHaveAccessibleName('Quick guide');
  await expect(action(p, 'Lists')).toHaveAttribute('aria-pressed', 'true');
  await p.setViewportSize({ width: 960, height: 540 });
  for (const topic of [
    'Home',
    'Calendar',
    'Google',
    'Family',
    'Lists',
    'Meals',
    'Photos',
    'Wall display',
    'Backups',
  ]) {
    await action(p, topic).click();
    await expect(action(p, topic)).toHaveAttribute('aria-pressed', 'true');
    await expect(top(p).locator('.guide-text h3')).toBeInViewport();
    const overflow = await top(p)
      .locator('.guide-layout')
      .evaluate((el) => el.scrollWidth - el.clientWidth);
    expect(overflow).toBeLessThanOrEqual(1);
  }
  await action(p, 'Calendar').click();
  await action(p, 'Open Calendar').click();
  await expect(p.locator('.month-grid')).toBeVisible();
  await expect(top(p)).toHaveCount(0);
});

async function layout(p: Page, label: string) {
  await p.evaluate(
    () =>
      new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      ),
  );
  const actual = await p.evaluate(() => {
    const containers = [
      '.dashboard',
      'header',
      '.heading-text',
      '.panel-heading',
      '.panel',
      '.bottom-nav',
      '.home-grid',
      '.chores-scroll',
      '.event-rows',
      '.month-cell',
      '.legend',
      '.meal-row',
      '.person-chores',
      '.task-line',
      '.week-strip',
      '.list-links',
      '.week-column',
      '.wall-board',
      '.agenda-grid',
    ].join(',');
    return [...document.querySelectorAll<HTMLElement>(containers)]
      .filter(
        (el) =>
          (el.scrollWidth > el.clientWidth + 2 && getComputedStyle(el).overflowX !== 'auto') ||
          (el.scrollHeight > el.clientHeight + 2 && getComputedStyle(el).overflowY !== 'auto'),
      )
      .map((el) => [el.className, el.scrollWidth - el.clientWidth, el.scrollHeight - el.clientHeight]);
  });
  expect.soft(actual, label).toEqual([]);
  const small = await p.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>('button, label.check, select')]
      .filter((el) => {
        const { width, height } = el.getBoundingClientRect();
        return width > 0 && height > 0 && (width < 43.9 || height < 43.9);
      })
      .map((el) => [el.className, el.textContent?.trim().slice(0, 25), el.offsetWidth, el.offsetHeight])
      .slice(0, 5),
  );
  expect.soft(small, label + ' touch targets').toEqual([]);
}

test('landscape views stay in bounds, with large controls at the panel and window sizes', async ({
  calendar,
}) => {
  const p = calendar.page;
  for (const [width, height] of [
    [1920, 1080],
    [1366, 768],
    [1366, 711],
    [1366, 685],
    [1280, 720],
    [1093, 614],
    [1093, 558],
    [1024, 576],
    [960, 540],
    [911, 512],
    [911, 455],
    [854, 480],
    [800, 450],
  ]) {
    await p.setViewportSize({ width, height });
    for (const page of ['Home', 'Calendar', 'Lists', 'Meals', 'Family']) {
      await nav(p, page);
      if (page === 'Calendar') {
        for (const mode of ['Month', 'Week', 'Agenda']) {
          await button(p, mode).click();
          await layout(p, width + 'x' + height + ' ' + mode);
        }
      } else await layout(p, width + 'x' + height + ' ' + page);
    }
    await nav(p, 'Home');
    const overflow = await p.evaluate(() =>
      [...document.querySelectorAll('.chores-scroll,.event-rows')]
        .map((el) => el.scrollHeight - el.clientHeight)
        .filter((diff) => diff > 2),
    );
    expect
      .soft(overflow, 'No demo tasks or events should be clipped on Home at ' + width + 'x' + height)
      .toEqual([]);
    const panels = await p.evaluate(() =>
      ['.today-panel', '.next-meal', '.home-chores'].map((s) => {
        const { x, y, bottom, right } = document.querySelector(s)!.getBoundingClientRect();
        return { x, y, bottom, right };
      }),
    );
    expect.soft(panels[0].right).toBeLessThan(panels[1].x);
    expect.soft(Math.abs(panels[0].bottom - panels[2].bottom)).toBeLessThan(2);
  }
});

test('six calendar rows fit above navigation at increased landscape scaling', async ({ calendar }) => {
  const p = calendar.page;
  await freeze(p, '2026-08-31T10:00:00');
  await p.clock.resume(); // The layout measurement waits for real animation frames.
  await nav(p, 'Calendar');
  for (const [width, height] of [
    [1093, 614],
    [911, 512],
    [854, 480],
    [800, 450],
  ]) {
    await p.setViewportSize({ width, height });
    for (const [mode, selector] of [
      ['Month', '.month-grid'],
      ['Agenda', '.agenda-days'],
    ]) {
      await button(p, mode).click();
      const grid = p.locator(selector);
      await expect(grid.getByRole('button')).toHaveCount(42);
      const difference = await grid.evaluate((el) => el.scrollHeight - el.clientHeight);
      expect.soft(difference, mode + ' grid at ' + width).toBeLessThanOrEqual(2);
      await expect.soft(grid.getByRole('button').last()).toBeInViewport({ ratio: 0.97 });
      await layout(p, mode + ' at ' + width);
    }
  }
});

connectedTest(
  'the keyboard can traverse a form, escape it, and return to the opener',
  async ({ calendar }) => {
    const p = calendar.page;
    await button(p, 'Add event').focus();
    await p.keyboard.press('Enter');
    await expect(top(p)).toHaveAccessibleName('New Google event');
    for (let i = 0; i < 15; i++) {
      await p.keyboard.press('Tab');
      expect(await p.evaluate(() => !!document.activeElement?.closest('dialog[open]'))).toBe(true);
    }
    await p.keyboard.press('Escape');
    await expect(p.locator('dialog')).toHaveCount(0);
    await expect(button(p, 'Add event')).toBeFocused();
  },
);

connectedTest(
  'Google-connected landscape views and controls pass automated accessibility checks',
  async ({ calendar }) => {
    const p = calendar.page;
    await p.setViewportSize({ width: 1366, height: 768 });
    await openCalendarSettings(p);
    await checkScreen(p, 'Google calendars');
    await action(p, 'Manage Alex’s calendar').click();
    await checkScreen(p, 'Calendar setup');
    await action(p, 'Cancel').click();
    await closeCalendarSettings(p);
    await button(p, 'Add event').click();
    await checkScreen(p, 'New Google event');
    await action(p, 'Cancel').click();
    await nav(p, 'Photos');
    await action(p, 'Manage album').click();
    await action(p, 'Google Photos').click();
    await checkScreen(p, 'Google Photos');
  },
);
