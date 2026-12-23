import path from 'node:path';
import { writeFile } from 'node:fs/promises';
import { configure, closeCalendarSettings, sampleEvent, showCalendar } from '../google.ts';
import { dateKey } from '../../src/domain/dates.ts';
import { DriveExample } from '../drive.ts';
import { expect, button, top, action, field, household, nav } from './fixtures.ts';
import { test, offerPairing, pair } from './phones.ts';

test.use({ hasTouch: true, viewport: { width: 360, height: 740 } });

test('a wall-approved phone sets up a household without reading or editing Demo', async ({
  calendar,
  phone,
}) => {
  const wall = calendar.page;
  const address = await offerPairing(wall);

  await phone.setViewportSize({ width: 375, height: 740 });

  await pair(wall, phone, address);
  await expect(phone.locator('body')).not.toContainText('Baker family');
  await phone.getByLabel('Household name').fill('The Pines');
  await phone.getByLabel('Person 1').fill('Eli');
  await button(phone, 'Add person').click();
  await phone.getByLabel('Person 2', { exact: true }).fill('Zoë');
  await phone.getByText('Colors and nicknames').click();
  await phone.getByLabel('Color for Zoë').selectOption('Ruby');
  await phone.getByLabel('Nicknames for Zoë').fill('Z, Zee');
  await phone.getByText('Display preferences').click();
  await phone.getByLabel('Week starts on').selectOption('1');
  await phone.getByLabel('Household servings').fill('6');
  await button(phone, 'Create household').click();
  await expect(wall.locator('.home-heading')).toContainText('The Pines');
  await expect(phone.getByRole('heading', { name: 'Groceries' })).toBeVisible();
  await phone.reload();
  await expect(phone.getByText('The Pines', { exact: true })).toBeVisible();
  await expect(phone.getByLabel('Device name')).toHaveCount(0);
  expect(await phone.evaluate(() => document.documentElement.scrollWidth)).toBe(375);
  await button(wall, 'Settings').click();
  await top(wall).getByText('Display & time').click();
  await expect(field(wall, 'Week starts on')).toHaveValue('1');
  await expect(field(wall, 'Household servings')).toHaveValue('6');
  await action(wall, 'Cancel').click();
  await action(wall, 'Switch to demo').click();
  await expect(wall.locator('.home-heading')).toContainText('Baker family');
});

test('an opted-in personal day includes shared plans without other people’s events, locations, notes, or offline Google copies', async ({
  calendar,
  google,
  phone,
}) => {
  const wall = calendar.page;
  google.events[google.account] = [
    {
      ...sampleEvent('Alex at practice', dateKey(), 16),
      description: 'Private details',
      location: 'Private address',
    },
    sampleEvent('Devon at the dentist', dateKey(), 17, 'def456'),
    sampleEvent('House movie', dateKey(), 19, 'aaa234'),
  ];
  await configure(wall);
  await action(wall, 'Connect a Google account').click();
  await showCalendar(wall, 'Alex’s calendar');
  await closeCalendarSettings(wall);
  await nav(wall, 'Meals');
  await button(wall, 'Plan a meal').click();
  await field(wall, 'Meal name').fill('Family supper');
  await action(wall, 'Plan meal').click();
  await nav(wall, 'Home');
  const address = await offerPairing(wall);

  await phone.goto(address);
  await phone.getByLabel('Device name').fill('Personal phone');
  await button(phone, 'Request pairing').click();
  await expect(field(wall, 'Show today’s event titles and times')).not.toBeChecked();
  await field(wall, 'Show today’s event titles and times').check();
  const network: string[] = [];
  phone.on('response', (response) => {
    if (response.url().endsWith('/exchange'))
      void response
        .text()
        .then((text) => network.push(text))
        .catch(() => {});
  });
  await action(wall, 'Approve device').click();
  await button(phone, 'My day').click();
  await expect(phone.getByText('Alex at practice')).toBeVisible();
  await expect(phone.getByText('House movie')).toBeVisible();
  await expect(phone.getByText('Family supper')).toBeVisible();
  await expect(phone.locator('main')).not.toContainText('Devon');
  expect(network.join('')).toContain('Alex at practice');
  expect(network.join('')).not.toMatch(
    /Private details|Private address|Devon|fake-refresh|fake-access|@example/,
  );
  await expect(phone.getByText('Available offline')).toBeVisible();
  expect(await phone.evaluate(() => JSON.stringify(localStorage))).not.toContain('Alex at practice');
  await phone.context().setOffline(true);
  await expect(phone.getByText('Alex at practice')).toHaveCount(0, { timeout: 1500 });
  await expect(phone.getByRole('status')).toHaveText('Offline');
  await expect(phone.getByText('Family supper')).toBeVisible();
  await button(phone, 'Shopping').click();
  await phone.getByLabel('Grocery item').fill('Spinach');
  await button(phone, 'Add item').click();
  await button(phone, 'My day').click();
  await action(wall, 'Permissions for Personal phone').click();
  await field(wall, 'Show today’s event titles and times').uncheck();
  await action(wall, 'Save permissions').click();
  await action(wall, 'Close').click();
  await action(wall, 'Close').click();
  await nav(wall, 'Lists');
  await button(wall, 'Item').click();
  await phone.context().setOffline(false);
  await expect(phone.getByRole('alert')).toContainText('display is busy', { timeout: 12000 });
  await expect(phone.getByText('Alex at practice')).toHaveCount(0, { timeout: 1500 });
  await action(wall, 'Cancel').click();
  await expect(phone.getByRole('status')).toHaveText('Synced', { timeout: 12000 });
  await expect(phone.getByText('Alex at practice')).toHaveCount(0);
  await phone.context().setOffline(true);
  await phone.reload();
  await button(phone, 'My day').click();
  await expect(phone.getByText('Family supper')).toBeVisible();
  await expect(phone.locator('main')).not.toContainText('Alex at practice');
});

test('recovering a damaged household clears old pairings and leaves the previous Drive folder detached', async ({
  calendar,
  google,
  folder,
  phone,
}) => {
  const drive = new DriveExample(google);
  let wall = calendar.page;
  await configure(wall);
  await closeCalendarSettings(wall);
  const address = await offerPairing(wall);

  await pair(wall, phone, address);
  await expect(phone.getByRole('heading', { name: 'Groceries' })).toBeVisible();
  await action(wall, 'Close').click();
  await top(wall)
    .getByRole('button', { name: /^Google Drive/ })
    .click();
  await action(wall, 'Connect Google Drive').click();
  await expect(top(wall)).toContainText('Groceries synced', { timeout: 15000 });
  const writes = drive.writes;
  await writeFile(path.join(folder, 'Data', 'family.json'), '{"damaged"');
  wall = await calendar.restart();
  await wall.getByRole('button', { name: /Previous save/ }).click();
  await button(wall, 'Replace with this copy').click();
  await button(wall, 'Settings').click();
  await top(wall)
    .getByRole('button', { name: /^Phone companion/ })
    .click();
  await expect(top(wall)).toHaveAccessibleName('Phone companion');
  await expect(top(wall)).not.toContainText('Kitchen phone');
  await action(wall, 'Close').click();
  await top(wall)
    .getByRole('button', { name: /^Google Drive/ })
    .click();
  await expect(top(wall)).toContainText('Drive sync paused');
  await expect(action(wall, 'Sync now')).toHaveCount(0);
  expect(drive.writes).toBe(writes);
});

test('temporary setup can open Google on the wall and track progress without giving the browser sign-in data', async ({
  calendar,
  google,
  phone,
}) => {
  const wall = calendar.page;
  await household(wall);
  const address = await offerPairing(wall);

  await phone.setViewportSize({ width: 320, height: 650 });

  await pair(wall, phone, address);
  await expect(phone.getByRole('heading', { name: 'Groceries' })).toBeVisible();
  await expect(button(phone, 'Household setup')).toHaveCount(0);
  const openCalendar = () =>
    phone.evaluate(async () => {
      const token = localStorage.getItem('family-calendar.browser');
      return (
        await fetch('/exchange', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'onDisplay', step: 'calendars', token }),
        })
      ).json();
    });
  expect(await openCalendar()).toEqual({ status: 'forbidden' });
  await action(wall, 'Allow setup on Kitchen phone').click();
  await action(wall, 'Allow for 10 minutes').click();
  await action(wall, 'Close').click();
  await action(wall, 'Close').click();
  await button(phone, 'Household setup').click();
  await button(phone, 'Open calendars on display').click();
  await expect(top(wall)).toHaveAccessibleName('Google calendars');
  await action(wall, 'Choose client file').click();
  await action(wall, 'Connect a Google account').click();
  await showCalendar(wall, 'Alex’s calendar');
  await action(wall, 'Close').click();
  await expect(phone.getByText('Calendar connected')).toBeVisible({ timeout: 11000 });
  expect(google.scopes).toContain('calendar');
  expect(await phone.evaluate(() => JSON.stringify(localStorage))).not.toMatch(
    /@example|fake-refresh|fake-access|Alex’s calendar|setupAccess/,
  );
  expect(await phone.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  await button(phone, 'Finish setup').click();
  await expect(button(phone, 'Household setup')).toHaveCount(0);
  expect(await openCalendar()).toEqual({ status: 'forbidden' });
  await expect(phone.getByRole('heading', { name: 'Groceries' })).toBeVisible();
});

test('the setup phone can add people and adjust display defaults while preserving a change made at the wall', async ({
  calendar,
  phone,
}) => {
  const wall = calendar.page;
  const address = await offerPairing(wall);

  await phone.setViewportSize({ width: 320, height: 694 });

  await pair(wall, phone, address);
  await phone.getByLabel('Household name').fill('The Pines');
  await phone.getByLabel('Person 1').fill('Cass');
  await button(phone, 'Create household').click();
  await expect(wall.locator('.home-heading')).toContainText('The Pines');
  await button(phone, 'Household setup').click();
  await button(phone, 'People and display').click();
  await expect(phone.getByLabel('Person 1')).toHaveValue('Cass');
  await phone.getByLabel('Household name').fill('Stale draft');
  // Returning from another app should check in without dismissing the editor.
  await phone.evaluate(() => {
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await button(phone, 'Save setup').waitFor({ state: 'visible' });
  await expect(phone.getByLabel('Household name')).toHaveValue('Stale draft');
  await button(wall, 'Settings').click();
  await top(wall).getByText('Display & time').click();
  await field(wall, 'Household name').fill('Pine Grove');
  await action(wall, 'Save').click();
  await action(wall, 'Close').click();
  await button(phone, 'Save setup').click();
  await expect(phone.getByRole('alert')).toContainText('changed on the display');
  await expect(wall.locator('.home-heading')).toContainText('Pine Grove');
  await button(phone, 'Reload settings').click();
  await expect(phone.getByLabel('Household name')).toHaveValue('Pine Grove');
  await button(phone, 'Add person').click();
  await phone.getByLabel('Person 2', { exact: true }).fill('Lee');
  await phone.getByText('Display preferences').click();
  await phone.getByLabel('Household servings').fill('5');
  await button(phone, 'Save setup').click();
  await expect(phone.getByText('Household settings saved')).toBeVisible();
  await button(wall, 'Settings').click();
  await expect(top(wall)).toContainText('Cass, Lee');
  await top(wall).getByText('Display & time').click();
  await expect(field(wall, 'Household servings')).toHaveValue('5');
  expect(await phone.evaluate(() => JSON.stringify(localStorage))).not.toContain('Lee');
});

test('phone setup picks a city from the display’s weather results and expires on the wall clock', async ({
  calendar,
  phone,
}) => {
  const wall = calendar.page;
  await household(wall);
  await wall.clock.install();
  let search = '';
  await wall.route('https://geocoding-api.open-meteo.com/**', async (route) => {
    search = new URL(route.request().url()).searchParams.get('name') ?? '';
    await route.fulfill({
      json: {
        results: [
          {
            name: 'Chicago',
            admin1: 'Illinois',
            latitude: 41.85,
            longitude: -87.65,
            country_code: 'US',
          },
        ],
      },
    });
  });
  for (const url of [
    'https://api.open-meteo.com/**',
    'https://air-quality-api.open-meteo.com/**',
    'https://api.weather.gov/**',
  ])
    await wall.route(url, (route) => route.fulfill({ json: { features: [], current: { us_aqi: 35 } } }));
  const address = await offerPairing(wall);

  await phone.setViewportSize({ width: 360, height: 720 });

  await pair(wall, phone, address);
  await action(wall, 'Allow setup on Kitchen phone').click();
  await action(wall, 'Allow for 10 minutes').click();
  await action(wall, 'Close').click();
  await action(wall, 'Close').click();
  await button(phone, 'Household setup').click();
  await phone.getByText('Weather location', { exact: true }).click();
  await phone.getByLabel('City or ZIP code').fill('60601');
  expect(search).toBe('');
  await button(phone, 'Search for city').click();
  await button(phone, 'Chicago, Illinois').click();
  expect(search).toBe('60601');
  await expect(phone.getByText('Weather location saved')).toBeVisible();
  await button(wall, 'Settings').click();
  await expect(top(wall)).toContainText('Chicago, Illinois');
  await wall.clock.fastForward(610000);
  await expect(button(phone, 'Household setup')).toHaveCount(0, { timeout: 11000 });
  expect(await phone.evaluate(() => JSON.stringify(localStorage))).not.toMatch(
    /60601|Chicago|latitude|longitude/,
  );
  await expect(phone.getByRole('heading', { name: 'Groceries' })).toBeVisible();
});

test('the temporary setup draft survives a tab change and a short outage but ends with its grant', async ({
  calendar,
  phone,
}) => {
  test.setTimeout(60000);
  const wall = calendar.page;
  await household(wall, 'Maple', ['Alex']);
  await wall.clock.install();
  const address = await offerPairing(wall);
  await pair(wall, phone, address);
  const allow = async () => {
    await action(wall, 'Allow setup on Kitchen phone').click();
    await action(wall, 'Allow for 10 minutes').click();
    await button(phone, 'Household setup').click();
  };
  await allow();
  await button(phone, 'People and display').click();
  await phone.getByLabel('Household name').fill('Temporary edit');
  await button(phone, 'Shopping').click();
  await expect(phone.getByRole('heading', { name: 'Groceries' })).toBeVisible();
  await button(phone, 'Household setup').click();
  await expect(phone.getByLabel('Household name')).toHaveValue('Temporary edit', { timeout: 2400 });

  await phone.context().setOffline(true);
  await expect(button(phone, 'Household setup')).toHaveCount(0, { timeout: 14000 });
  await expect(phone.getByRole('status')).toHaveText('Offline');
  await expect(phone.getByLabel('Household name')).not.toBeVisible();
  expect(await phone.evaluate(() => JSON.stringify(localStorage))).not.toContain('Temporary edit');
  await phone.context().setOffline(false);
  await button(phone, 'Household setup').click();
  await expect(phone.getByLabel('Household name')).toHaveValue('Temporary edit');

  // Even a re-authorized browser starts a fresh editor after timeout.
  await wall.clock.fastForward(610000);
  await expect(button(phone, 'Household setup')).toHaveCount(0, { timeout: 12000 });
  await expect(phone.getByLabel('Household name')).toHaveCount(0);
  await allow();
  await button(phone, 'People and display').click();
  await expect(phone.getByLabel('Household name')).toHaveValue('Maple');
});
