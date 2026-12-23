import { companion, homeNetwork, reservePort, startAtHome, visit } from '../home.ts';
import { scan } from '../scan.ts';
import { test, expect, top, button, action, household, nav, field } from './fixtures.ts';

test('private sharing leaves an occupied port alone and checks the destination and browser origin', async ({
  calendar,
  folder,
}) => {
  const wall = calendar.page;
  await household(wall);
  await homeNetwork(folder);
  await button(wall, 'Settings').click();
  await top(wall)
    .getByRole('button', { name: /^Phone companion/ })
    .click();
  const release = await reservePort(8748);
  try {
    await action(wall, 'Start sharing').click();
    await top(wall)
      .getByRole('checkbox', { name: /I agree/ })
      .check();
    await action(wall, 'Create address and share').click();
    await expect(top(wall).getByRole('alert')).toContainText('8748 is already in use', {
      timeout: 12000,
    });
    await expect(top(wall).getByLabel('Companion address')).toHaveCount(0);
  } finally {
    await release();
  }
  await action(wall, 'Start sharing').click();
  await expect(top(wall).getByLabel('Companion address')).toHaveText(companion);
  const disallowed: Record<string, string>[] = [
    { Host: 'other.example:8748' },
    { 'X-Forwarded-Host': new URL(companion).host },
    { Forwarded: 'proto=https' },
    { 'X-Family-Link': 'other' },
  ];
  for (const headers of disallowed) {
    expect((await visit(folder, companion, headers)).status).toBe(403);
  }
  const post = (origin: string) =>
    visit(
      folder,
      companion + 'exchange',
      {
        Origin: origin,
        'Content-Type': 'application/json',
      },
      JSON.stringify({ action: 'pair', token: crypto.randomUUID(), name: 'Kitchen' }),
    );
  expect((await post('https://other.example:8748')).status).toBe(403);
  const waiting = JSON.parse((await post(new URL(companion).origin)).text);
  expect(waiting.status).toBe('waiting');
  await expect(top(wall).getByLabel('Pairing code')).toHaveText(waiting.code);
  await action(wall, 'Deny').click();
  await action(wall, 'Stop sharing').click();
  await expect(action(wall, 'Start sharing')).toBeVisible();
  await expect(visit(folder, companion)).rejects.toThrow();
});

test('a plain-text shopping code works without pairing and contains only unchecked groceries, quantities and sections', async ({
  calendar,
}) => {
  const p = calendar.page;
  await household(p, 'Private household');
  await p.setViewportSize({ width: 960, height: 540 });
  await nav(p, 'Lists');
  for (const item of ['Chicken', 'Crème fraîche', 'Milk']) {
    await button(p, 'Item').click();
    await field(p, 'Item').fill(item);
    if (item === 'Milk') {
      await field(p, 'Quantity (optional)').fill('2 cartons');
      await field(p, 'Section (optional)').fill('Dairy');
    }
    await action(p, 'Add item').click();
  }
  await p.getByRole('checkbox', { name: /Chicken/ }).check();
  await button(p, 'Take groceries with me').click();
  const code = top(p).getByRole('img', { name: 'Shopping list code' });
  await expect(code).toBeInViewport({ ratio: 1 });
  expect(await scan(code)).toBe('Groceries\n- Crème fraîche\n- Milk · 2 cartons · Dairy');
  await expect(top(p)).toContainText('Static copy');
  await expect(top(p)).not.toContainText('Private household');
  await action(p, 'Close').click();
  await expect(p.getByRole('checkbox', { name: /Chicken/ })).toBeChecked();
});

test('the display notices an interrupted private route even when Settings is closed and can start sharing again', async ({
  calendar,
  folder,
}) => {
  const wall = calendar.page;
  await household(wall);
  await startAtHome(wall, folder);
  await action(wall, 'Close').click();
  await action(wall, 'Close').click();
  const active = wall.getByLabel('Phone sharing on', { exact: true });
  await expect(active).toBeVisible();
  await homeNetwork(folder, { profile: 'public' });
  await expect(active).toHaveCount(0, { timeout: 12000 });
  await button(wall, 'Settings').click();
  await top(wall)
    .getByRole('button', { name: /^Phone companion/ })
    .click();
  await expect(top(wall)).toContainText('Check your home network');
  await expect(action(wall, 'Start sharing')).toBeEnabled();
  await homeNetwork(folder);
  await action(wall, 'Start sharing').click();
  await expect(top(wall).getByLabel('Companion address')).toBeVisible();
  await expect(top(wall)).not.toContainText('Check your home network');
});

test('first setup explains private sharing before it starts and keeps a Windows draft intact', async ({
  calendar,
}) => {
  const wall = calendar.page;
  await button(wall, 'Settings').click();
  await action(wall, 'Use my household').click();
  await action(wall, 'Set up on a phone').click({ timeout: 3500 });
  await action(wall, 'How to connect').click();
  await expect(top(wall)).toContainText('home Wi-Fi');
  await expect(top(wall)).toContainText('Private');
  await expect(top(wall)).toContainText('six digits');
  await expect(top(wall)).toContainText('public DNS');
  await expect(top(wall)).toContainText('Family lists');
  await expect(top(wall).getByRole('img')).toHaveCount(0);
  await action(wall, 'Close').click();
  await expect(top(wall).getByLabel('Companion address')).toHaveCount(0);
  await expect(action(wall, 'Start sharing')).toBeEnabled();
  await action(wall, 'Close').click();
  await field(wall, 'Household name').fill('Local draft');
  await expect(action(wall, 'Set up on a phone')).toHaveCount(0);
  await expect(field(wall, 'Household name')).toHaveValue('Local draft');
});

test('every page of a long shopping QR is readable on a small display without duplicating a purchase', async ({
  calendar,
}) => {
  const p = calendar.page;
  await household(p);
  await p.setViewportSize({ width: 960, height: 540 });
  await nav(p, 'Lists');
  await button(p, 'Item').click();
  await action(p, 'Add several').click();
  const produce = [
    'Clementines',
    'Red potatoes',
    'Heirloom tomatoes',
    'Cucumbers',
    'Yellow squash',
    'Thai basil',
    'Baby spinach',
    'Japanese eggplant',
    'White mushrooms',
    'Green onions',
    'Crème fraîche',
    'Snow peas',
    'Fresh ginger',
    'Bok choy',
    'Avocados',
    'Red peppers',
    'Cherries',
    'Limes',
  ];
  await field(p, 'Items, one per line').fill(produce.join('\n'));
  await field(p, 'Section for new items (optional)').fill('Market');
  await action(p, 'Add ' + produce.length + ' items').click();
  await button(p, 'Take groceries with me').click();
  const previous = action(p, 'Previous code');
  const next = action(p, 'Next code');
  await expect(previous).toBeDisabled();
  const code = top(p).getByRole('img', { name: 'Shopping list code' });
  const pages: string[][] = [];
  for (let i = 0; i < produce.length; i++) {
    await expect(code).toBeInViewport({ ratio: 1, timeout: 2000 });
    const value = await scan(code);
    expect(value).toBeTruthy();
    pages.push(value!.split('\n'));
    if (await next.isDisabled()) break;
    if (pages.length === 1) {
      await top(p).getByRole('region', { name: 'Shopping list text' }).focus();
      await p.keyboard.press('End');
      await expect(code).not.toBeInViewport({ ratio: 1, timeout: 2000 });
    }
    await next.click();
  }
  expect(pages.length).toBeGreaterThan(1);
  expect(pages.map((lines) => lines[0])).toEqual(
    pages.map((_, n) => 'Groceries (' + (n + 1) + ' of ' + pages.length + ')'),
  );
  expect(pages.flatMap((lines) => lines.slice(1))).toEqual(
    produce.map((item) => '- ' + item + ' · Market'),
  );
  await expect(previous).toBeEnabled();
  await top(p).getByRole('region', { name: 'Shopping list text' }).focus();
  await p.keyboard.press('End');
  await expect(code).not.toBeInViewport({ ratio: 1, timeout: 2000 });
  await previous.click();
  await expect(code).toBeInViewport({ ratio: 1, timeout: 2000 });
  expect(await scan(code)).toBe(pages[pages.length - 2].join('\n'));
});
