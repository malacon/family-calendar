import { browseAtHome, companion, startAtHome } from '../home.ts';
import { expect, button, top, action, field, household, nav, setting } from './fixtures.ts';
import { test, offerPairing, openIcon, pair } from './phones.ts';

test.use({ hasTouch: true, viewport: { width: 360, height: 740 } });

test('an iPhone Home Screen icon opens the approved companion with photo access after pairing in Chrome', async ({
  calendar,
  phone,
  guest: icon,
}) => {
  const wall = calendar.page;
  await household(wall, 'Maple family');
  const address = await offerPairing(wall);
  await pair(wall, phone, address, true);
  await expect(phone.getByRole('status')).toHaveText('Synced');
  await openIcon(phone, icon);
  await expect(icon.getByText('Maple family')).toBeVisible();
  await button(icon, 'Photos').click();
  await expect(icon.getByText('Cookbook pages', { exact: true })).toBeVisible();
  await expect(icon).toHaveURL(address);
  await expect(button(phone, 'Photos')).toBeVisible();
  await expect(action(wall, 'Revoke Kitchen phone')).toHaveCount(1);
  await expect(top(wall).getByLabel('Pairing code')).toHaveCount(0);
  await icon.context().clearCookies();
  await icon.reload();
  await expect(icon.getByRole('status')).toHaveText('Synced');
  await expect(button(icon, 'Photos')).toBeVisible();
});

test('Windows shows the linked Home Screen under one phone and changes or revokes access for both copies', async ({
  calendar,
  phone,
  guest: icon,
}) => {
  const wall = calendar.page;
  await household(wall, 'Maple family');
  const address = await offerPairing(wall);
  await pair(wall, phone, address, true);
  await expect(phone.getByRole('status')).toHaveText('Synced');
  await openIcon(phone, icon);
  await expect(button(icon, 'Photos')).toBeVisible();
  await expect(top(wall)).toContainText('Home Screen linked');
  await action(wall, 'Permissions for Kitchen phone').click();
  await field(wall, 'Allow recipe and album photos').uncheck();
  await action(wall, 'Save permissions').click();
  for (const page of [icon, phone]) {
    await expect(button(page, 'Photos')).toHaveCount(0, { timeout: 12000 });
    await expect(page.getByText('Maple family')).toBeVisible();
  }
  await icon.context().setOffline(true);
  await action(wall, 'Revoke Kitchen phone').click();
  await expect(phone.getByLabel('Device name')).toBeVisible({ timeout: 12000 });
  await expect(icon.getByText('Maple family')).toBeVisible();
  await icon.context().setOffline(false);
  await expect(icon.getByLabel('Device name')).toBeVisible({ timeout: 12000 });
  for (const page of [phone, icon]) {
    await page.reload();
    await expect(page.getByLabel('Device name')).toBeVisible();
    await expect(page.locator('body')).not.toContainText('Maple family');
  }
});

test('Chrome and its icon can both edit offline, and forgetting the icon warns before removing both', async ({
  calendar,
  phone,
  guest: icon,
}) => {
  const wall = calendar.page;
  await household(wall);
  const address = await offerPairing(wall);
  await pair(wall, phone, address);
  await expect(phone.getByRole('status')).toHaveText('Synced');
  await openIcon(phone, icon);
  await expect(icon.getByRole('status')).toHaveText('Synced');
  for (const [page, name] of [
    [phone, 'Green apples'],
    [icon, 'Black beans'],
  ] as const) {
    await page.context().setOffline(true);
    await page.getByLabel('Grocery item').fill(name);
    await button(page, 'Add item').click();
    await expect(page.getByRole('status')).toHaveText('Offline · 1 pending');
  }
  for (const page of [icon, phone]) {
    await page.context().setOffline(false);
    await expect(page.getByRole('status')).toHaveText('Synced', { timeout: 12000 });
  }
  for (const page of [phone, icon]) {
    await expect(page.getByRole('checkbox', { name: 'Green apples' })).toBeVisible({ timeout: 12000 });
    await expect(page.getByRole('checkbox', { name: 'Black beans' })).toBeVisible();
  }
  let warning = '';
  icon.once('dialog', (dialog) => {
    warning = dialog.message();
    return dialog.accept();
  });
  await button(icon, 'Forget device').click();
  await expect(icon.getByLabel('Device name')).toBeVisible();
  expect(warning).toMatch(/browser and.*Home Screen/i);
  await expect(action(wall, 'Revoke Kitchen phone')).toHaveCount(0);
  await expect(phone.getByLabel('Device name')).toBeVisible({ timeout: 12000 });
});

test('forgetting an offline Home Screen pairing stays forgotten when the display returns', async ({
  calendar,
  phone,
}) => {
  const wall = calendar.page;
  await household(wall, 'Maple family');
  const address = await offerPairing(wall);
  await phone.addInitScript(() => Object.defineProperty(navigator, 'standalone', { value: true }));
  await pair(wall, phone, address, true);
  await expect(phone.getByText('Available offline')).toBeVisible();
  await phone.context().setOffline(true);
  phone.once('dialog', (dialog) => dialog.accept());
  await button(phone, 'Forget device').click();
  await expect(phone.getByRole('alert')).toContainText('revoke');
  await phone.context().setOffline(false);
  await phone.reload();
  await expect(phone.getByLabel('Device name')).toBeVisible();
  await expect(phone.locator('body')).not.toContainText('Maple family');
  await action(wall, 'Revoke Kitchen phone').click();
});

test.describe('adding the private address to the Home Screen', () => {
  test.use({ serviceWorkers: 'block', proxy: { server: 'http://127.0.0.1:1' } });
  test('the private HTTPS start address transfers access once and keeps it out of scripts and links', async ({
    calendar,
    folder,
    phone,
    guest: icon,
    browser,
  }) => {
    const wall = calendar.page;
    await household(wall, 'Maple family');
    await startAtHome(wall, folder);
    // Windows WebKit reports SameSite=None even for a known Strict cookie.
    // Check the actual TLS response before the browser test adapter handles it.
    let attributes: string[] = [];
    await browseAtHome(phone, folder, (header) => {
      attributes = header.split(/;\s*/).slice(1);
    });
    await browseAtHome(icon, folder);
    await pair(wall, phone, companion);
    await expect(phone.getByRole('status')).toHaveText('Synced');
    // A browser paired before this update has local storage alone.
    await phone.context().clearCookies();
    attributes = [];
    await phone.reload();
    await expect(phone.getByRole('status')).toHaveText('Synced');
    const cookies = await phone.context().cookies(companion);
    expect(cookies).toHaveLength(1);
    expect(attributes).toEqual(
      expect.arrayContaining(['SameSite=Strict', 'Secure', 'HttpOnly', 'Path=/', 'Max-Age=86400']),
    );
    expect(cookies[0]).toMatchObject({ httpOnly: true, secure: true });
    expect(await phone.evaluate(() => document.cookie)).toBe('');
    await action(wall, 'Stop sharing').click();
    await expect(action(wall, 'Start sharing')).toBeEnabled();
    const restarted = await calendar.restart();
    await button(restarted, 'Settings').click();
    await setting(restarted, 'Phone companion');
    await action(restarted, 'Start sharing').click();
    await expect(top(restarted).getByLabel('Companion address')).toHaveText(companion);
    await icon.context().addCookies(cookies);
    await icon.addInitScript(() => Object.defineProperty(navigator, 'standalone', { value: true }));
    await icon.goto(companion);
    await expect(icon.getByText('Maple family')).toBeVisible();
    await expect(icon).toHaveURL(companion);
    await expect(top(restarted)).toContainText('Home Screen linked');
    const other = await browser.newPage();
    try {
      await browseAtHome(other, folder);
      await other.context().addCookies(cookies);
      await other.addInitScript(() => Object.defineProperty(navigator, 'standalone', { value: true }));
      await other.goto(companion);
      await expect(other.getByLabel('Device name')).toBeVisible();
      await expect(other.locator('body')).not.toContainText('Maple family');
    } finally {
      await other.close();
    }
  });
});

test('a Home Screen launch can retry after Windows linked it but the first reply was lost', async ({
  calendar,
  phone,
  guest: icon,
}) => {
  const wall = calendar.page;
  await household(wall, 'Maple family');
  const address = await offerPairing(wall);
  await pair(wall, phone, address);
  await expect(phone.getByRole('status')).toHaveText('Synced');
  await icon.route('**/exchange', async (route) => {
    await route.fetch();
    await route.abort();
  });
  await openIcon(phone, icon);
  await expect(top(wall)).toContainText('Home Screen linked');
  await expect(icon.getByRole('alert')).toContainText('Keep this icon');
  await expect(icon.getByLabel('Device name')).toHaveCount(0);
  await icon.unroute('**/exchange');
  await icon.context().clearCookies();
  await icon.reload();
  await expect(icon.getByRole('status')).toHaveText('Synced');
  await expect(icon.getByText('Maple family')).toBeVisible();
  await expect(action(wall, 'Revoke Kitchen phone')).toHaveCount(1);
});

test('an older unlinked icon explains how to use an existing Chrome pairing without revoking it', async ({
  calendar,
  phone,
  guest: icon,
}) => {
  const wall = calendar.page;
  await household(wall, 'Maple family');
  const address = await offerPairing(wall);
  await pair(wall, phone, address);
  await expect(phone.getByRole('status')).toHaveText('Synced');
  // An icon added before the update has no copy of the launch cookie.
  await icon.addInitScript(() => Object.defineProperty(navigator, 'standalone', { value: true }));
  await icon.goto(address);
  await expect(icon.getByLabel('Device name')).toBeVisible();
  await expect(icon.locator('body')).not.toContainText('Maple family');
  await icon.getByText('Already paired in a browser?').click();
  await expect(icon.getByText(/keep your pairing/i)).toBeVisible();
  await phone.getByText('Add to Home Screen', { exact: true }).click();
  await expect(phone.getByText(/In Chrome on iPhone/)).toBeVisible();
  await expect(action(wall, 'Revoke Kitchen phone')).toHaveCount(1);
});

test('another tab can take over the unsent shopping list after an acknowledgement is lost', async ({
  calendar,
  phone,
}) => {
  const wall = calendar.page;
  await household(wall);
  const address = await offerPairing(wall);

  await pair(wall, phone, address);
  await action(wall, 'Close').click();
  await action(wall, 'Close').click();
  await nav(wall, 'Lists');
  await phone.route('**/exchange', async (route) => {
    if (route.request().postDataJSON().action !== 'sync') return route.continue();
    await route.fetch();
    await route.abort();
  });
  await phone.getByLabel('Grocery item').fill('Lost reply');
  await button(phone, 'Add item').click();
  await expect(phone.getByRole('status')).toContainText('1 pending');
  await expect(button(wall, 'Edit Lost reply')).toBeVisible();
  const other = await phone.context().newPage();
  await other.goto(address);
  await expect(other.getByText('Open in another tab')).toBeVisible();
  await expect(other.getByLabel('Grocery item')).toHaveCount(0);
  await phone.close();
  await expect(other.getByRole('status')).toHaveText('Synced', { timeout: 12000 });
  await expect(other.getByRole('checkbox', { name: 'Lost reply' })).toHaveCount(1);
  await expect(button(wall, 'Edit Lost reply')).toHaveCount(1);
});

test('a paired phone can see and add another member’s chores while only the recipient checks them off', async ({
  calendar,
  phone,
  guest: recipient,
}) => {
  const wall = calendar.page;
  await household(wall, 'Maple', ['Kai', 'Liv']);
  const address = await offerPairing(wall);
  await pair(wall, phone, address);
  await action(wall, 'Pair another device').click();
  await recipient.goto(address);
  await recipient.getByLabel('Device name').fill('Second phone');
  await button(recipient, 'Request pairing').click();
  await field(wall, 'Pair with').selectOption({ label: 'Liv' });
  await action(wall, 'Approve device').click();
  await action(wall, 'Close').click();
  await action(wall, 'Close').click();
  await button(recipient, 'My day').click();
  await expect(recipient.getByRole('heading', { name: 'Liv’s day' })).toBeVisible();
  await button(phone, 'My day').click();
  const picker = phone.getByLabel('Chores for');
  await picker.selectOption({ label: 'Liv' });
  await button(phone, 'Add chore').click();
  await expect(phone.getByLabel('Assigned to').locator('option:checked')).toHaveText('Liv');
  await phone.getByLabel('Chore', { exact: true }).fill('Walk dog');
  expect(await phone.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await button(phone, 'Save chore').click();
  await expect(phone.getByText('Chore added for Liv.')).toBeVisible();
  await expect(phone.getByText('Walk dog')).toBeVisible();
  await expect(phone.getByRole('checkbox', { name: 'Walk dog' })).toHaveCount(0);
  await expect(phone.getByText('To do', { exact: true })).toBeVisible();
  await expect(wall.getByRole('checkbox', { name: /Walk dog.*Liv/ })).not.toBeChecked();
  await recipient.getByRole('checkbox', { name: 'Walk dog' }).check();
  await expect(wall.getByRole('checkbox', { name: /Walk dog.*Liv/ })).toBeChecked();
  await expect(phone.getByText('Done', { exact: true })).toBeVisible({ timeout: 12000 });
  await picker.selectOption({ label: 'Kai' });
  await expect(phone.getByText('Walk dog')).toHaveCount(0);
  await button(phone, 'Add chore').click();
  await phone.getByLabel('Assigned to').selectOption({ label: 'Liv' });
  await expect(phone.getByText('Walk dog')).toBeVisible();
  await button(phone, 'Cancel').click();
  const restarted = await calendar.restart();
  await expect(restarted.getByRole('checkbox', { name: /Walk dog.*Liv/ })).toBeChecked();
});

test('a paired phone keeps the chore draft if the selected member has been removed', async ({
  calendar,
  phone,
}) => {
  const wall = calendar.page;
  await household(wall, 'Maple', ['Kai', 'Liv']);
  await pair(wall, phone, await offerPairing(wall));
  await action(wall, 'Close').click();
  await action(wall, 'Close').click();
  await button(phone, 'My day').click();
  await button(phone, 'Add chore').click();
  const title = phone.getByLabel('Chore', { exact: true });
  await title.fill('Sweep porch');
  await phone.getByLabel('Assigned to').selectOption({ label: 'Liv' });
  await nav(wall, 'Family');
  await wall.getByTitle('Edit member Liv').click();
  await action(wall, 'Delete').click();
  await action(wall, 'Remove member').click();
  await expect(wall.locator('dialog')).toHaveCount(0);
  await button(phone, 'Save chore').click();
  await expect(phone.getByText(/no longer in the household/)).toBeVisible();
  await expect(title).toHaveValue('Sweep porch');
  await expect(button(phone, 'Save chore')).toBeDisabled();
  await expect(wall.getByText('Sweep porch')).toHaveCount(0);
  await phone.getByLabel('Assigned to').selectOption({ label: 'Kai' });
  await button(phone, 'Save chore').click();
  await expect(wall.getByRole('checkbox', { name: 'Sweep porch' })).toHaveCount(1);
});

test('a paired phone schedules its own whole-week chore using the display date and week start', async ({
  calendar,
  phone,
}) => {
  const wall = calendar.page;
  await household(wall, 'Maple', ['Kai', 'Liv']);
  await wall.clock.install({ time: new Date('2026-12-16T11:00:00') });
  await wall.reload();
  await pair(wall, phone, await offerPairing(wall));
  await action(wall, 'Close').click();
  await action(wall, 'Close').click();
  await button(phone, 'My day').click();
  await button(phone, 'Add chore').click();
  await expect(phone.getByLabel('Due date')).toHaveValue('2026-12-16');
  await expect(button(phone, 'Save chore')).toBeDisabled();
  await phone.getByLabel('Chore', { exact: true }).fill('Water plants');
  await phone.getByLabel('Repeat').selectOption('wholeWeek');
  await expect(phone.getByLabel('Week of')).toHaveValue('2026-12-13');
  await phone.getByLabel('Pin to Home when due').uncheck();
  await button(phone, 'Save chore').click();
  await expect(phone.getByText('Chore added for Kai.')).toBeVisible();
  await expect(wall.getByText('Water plants')).toHaveCount(0);
  await nav(wall, 'Family');
  await phone.getByRole('checkbox', { name: 'Water plants' }).check();
  await expect(wall.getByRole('checkbox', { name: 'Water plants' })).toBeChecked();
  await button(wall, 'All chores').click();
  await expect(top(wall)).toContainText('Whole week · Dec 13, 2026 – Dec 19, 2026');
});

test('a paired phone can retry a lost chore save after visiting Shopping without duplicating it', async ({
  calendar,
  phone,
}) => {
  const wall = calendar.page;
  await household(wall, 'Maple', ['Kai', 'Liv']);
  await pair(wall, phone, await offerPairing(wall));
  await action(wall, 'Close').click();
  await action(wall, 'Close').click();
  await button(phone, 'My day').click();
  await button(phone, 'Add chore').click();
  await phone.getByLabel('Chore', { exact: true }).fill('Feed fish');
  await phone.getByLabel('Assigned to').selectOption({ label: 'Liv' });
  await phone.route('**/exchange', async (route) => {
    if (route.request().postDataJSON().action !== 'addChore') return route.continue();
    await route.fetch();
    await route.abort();
  });
  await button(phone, 'Save chore').click();
  await expect(button(phone, 'Retry save')).toBeVisible();
  await phone.unroute('**/exchange');
  await button(phone, 'Shopping').click();
  const fish = wall.getByRole('checkbox', { name: /Feed fish.*Liv/ });
  await fish.check();
  await button(phone, 'My day').click();
  await button(phone, 'Retry save').click();
  await expect(phone.getByText('Chore added for Liv.')).toBeVisible();
  await expect(fish).toHaveCount(1);
  await expect(fish).toBeChecked();
  await expect(phone.getByText('Feed fish')).toBeVisible();
  await expect(phone.getByText('Done', { exact: true })).toBeVisible();
});

test('a paired member sees their own chores and a late completion never checks tomorrow', async ({
  calendar,
  phone,
}) => {
  const wall = calendar.page;
  await household(wall, 'Maple', ['Kai', 'Liv']);
  await wall.clock.install({ time: new Date('2026-12-14T11:00:00') });
  await wall.reload();
  await nav(wall, 'Family');
  for (const [member, name] of [
    ['Kai', 'Feed fish'],
    ['Liv', 'Walk dog'],
  ]) {
    await button(wall, 'Chore').click();
    await field(wall, 'Chore').fill(name);
    await field(wall, 'Assigned to').selectOption({ label: member });
    await field(wall, 'Repeat').selectOption('daily');
    await action(wall, 'Add chore').click();
  }
  await nav(wall, 'Home');
  const address = await offerPairing(wall);

  await phone.setViewportSize({ width: 360, height: 740 });

  await pair(wall, phone, address);
  await action(wall, 'Close').click();
  await action(wall, 'Close').click();
  await button(phone, 'My day').click();
  await expect(phone.getByRole('heading', { name: 'Kai’s day' })).toBeVisible();
  await expect(phone.getByText('Walk dog')).toHaveCount(0);
  const fish = phone.getByRole('checkbox', { name: 'Feed fish' });
  await fish.check();
  await expect(wall.getByRole('checkbox', { name: /Feed fish/ })).toBeChecked();
  await fish.uncheck();
  await expect(wall.getByRole('checkbox', { name: /Feed fish/ })).not.toBeChecked();
  await expect(phone.getByRole('status')).toHaveText('Synced');
  const picker = phone.getByLabel('Chores for');
  await picker.selectOption({ label: 'Liv' });
  await expect(phone.getByText('Walk dog')).toBeVisible();
  await expect(fish).toHaveCount(0);
  await phone.context().setOffline(true);
  await expect(picker).toHaveCount(0);
  await expect(phone.getByText('Walk dog')).toHaveCount(0);
  await phone.reload();
  await button(phone, 'My day').click();
  await expect(phone.getByText('Walk dog')).toHaveCount(0);
  await fish.check();
  await expect(phone.getByRole('status')).toHaveText(/Offline/);
  await wall.clock.fastForward(24 * 60 * 60 * 1000);
  await phone.context().setOffline(false);
  await expect(phone.getByRole('status')).toHaveText('Synced', { timeout: 12000 });
  await expect(fish).not.toBeChecked();
  await expect(wall.getByRole('checkbox', { name: /Feed fish/ })).not.toBeChecked();
});

test('a pairing window expires without exposing the household, native commands or files', async ({
  calendar,
}) => {
  const wall = calendar.page;
  await household(wall, 'Private family');
  await wall.clock.install();
  const address = await offerPairing(wall);
  await wall.clock.fastForward(125000);
  await expect(action(wall, 'Pair another device')).toBeVisible();
  const token = crypto.randomUUID();
  const call = (body: unknown, origin = address.slice(0, -1)) =>
    fetch(address + 'exchange', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: origin },
      body: JSON.stringify(body),
    });
  expect(await (await call({ action: 'pair', token, name: 'Visitor' })).json()).toEqual({
    status: 'closed',
  });
  expect(await (await call({ action: 'open', token })).json()).toEqual({ status: 'denied' });
  expect(await (await call({ action: 'choreOptions', token })).json()).toEqual({ status: 'denied' });
  const chore = {
    action: 'addChore',
    token,
    id: crypto.randomUUID(),
    personId: 'member',
    title: 'Sweep porch',
    start: '2026-12-31',
    repeat: 'once',
    pinned: true,
  };
  expect(await (await call(chore)).json()).toEqual({ status: 'denied' });
  expect(await (await call({ ...chore, doneOn: chore.start })).json()).toEqual({ status: 'invalid' });
  expect(await (await call({ action: 'open', workspace: 'family', token })).json()).toEqual({
    status: 'invalid',
  });
  expect((await call({ action: 'open', token }, 'https://example.org')).status).toBe(403);
  for (const path of ['Data/family.json', 'Google/connections.bin', 'index.html', 'dashboard.js']) {
    expect((await fetch(address + path)).status).toBe(404);
  }
  await action(wall, 'Stop sharing').click();
  await expect(action(wall, 'Start sharing')).toBeVisible();
});

test('approval is one-time and revoking a phone removes its cached view when it reconnects', async ({
  calendar,
  phone,
  guest,
}) => {
  const wall = calendar.page;
  await household(wall, 'Private household');
  const address = await offerPairing(wall);

  await pair(wall, phone, address);
  await expect(phone.getByText('Private household')).toBeVisible();
  await guest.goto(address);
  await guest.getByLabel('Device name').fill('Another browser');
  await button(guest, 'Request pairing').click();
  await expect(guest.getByRole('alert')).toContainText('Open pairing');
  await expect(guest.locator('body')).not.toContainText('Private household');
  await action(wall, 'Revoke Kitchen phone').click();
  await expect(phone.getByLabel('Device name')).toBeVisible({ timeout: 11000 });
  await phone.reload();
  await expect(phone.locator('body')).not.toContainText('Private household');
  await action(wall, 'Pair another device').click();
  await button(guest, 'Request pairing').click();
  await action(wall, 'Deny').click();
  await expect(guest.getByRole('alert')).toContainText('isn’t paired');
  await expect(guest.locator('body')).not.toContainText('Private household');
  await action(wall, 'Stop sharing').click();
  await expect(action(wall, 'Start sharing')).toBeVisible();
});

test('a shopping trip reopens offline and reconciles a check with edits made at home', async ({
  calendar,
  phone,
}) => {
  const wall = calendar.page;
  await household(wall);
  const address = await offerPairing(wall);

  await phone.setViewportSize({ width: 320, height: 648 });

  await pair(wall, phone, address);
  await action(wall, 'Close').click();
  await action(wall, 'Close').click();
  await nav(wall, 'Lists');
  await phone.getByLabel('Grocery item').fill('Milk');
  await button(phone, 'Add item').click();
  await expect(button(wall, 'Edit Milk')).toBeVisible();
  await expect(phone.getByRole('status')).toHaveText('Synced');
  await expect(phone.getByText('Available offline')).toBeVisible();
  await phone.context().setOffline(true);
  const milk = phone.getByRole('checkbox', { name: 'Milk' });
  await milk.check();
  await expect(phone.getByRole('status')).toHaveText(/Offline/);
  await phone.reload();
  await expect(milk).toBeChecked();
  await button(wall, 'Edit Milk').click();
  await field(wall, 'Quantity (optional)').fill('2 cartons');
  await action(wall, 'Save changes').click();
  await button(wall, 'Item').click();
  await field(wall, 'Item').fill('Bread');
  await action(wall, 'Add item').click();
  await phone.context().setOffline(false);
  await expect(phone.getByText('2 cartons')).toBeVisible({ timeout: 12000 });
  await expect(phone.getByRole('checkbox', { name: 'Bread' })).toBeVisible();
  await expect(wall.getByRole('checkbox', { name: /Milk/ })).toBeChecked();
  await expect(milk).toBeChecked();
  await expect(phone.getByRole('status')).toHaveText('Synced');
  expect(await phone.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
});

test('items added on a paired phone and on the wall reach each other and survive a Windows restart', async ({
  calendar,
  phone,
}) => {
  const wall = calendar.page;
  await household(wall);
  const address = await offerPairing(wall);

  await phone.setViewportSize({ width: 360, height: 720 });

  await pair(wall, phone, address);
  await action(wall, 'Close').click();
  await action(wall, 'Close').click();
  await nav(wall, 'Lists');
  await phone.getByLabel('Grocery item').fill('Oat milk');
  await button(phone, 'Add item').click();
  const milk = wall.getByRole('checkbox', { name: /Oat milk/ });
  await expect(milk).toBeVisible();
  await button(wall, 'Item').click();
  await field(wall, 'Item').fill('Bread');
  await action(wall, 'Add item').click();
  await expect(phone.getByRole('checkbox', { name: 'Bread' })).toBeVisible({ timeout: 12000 });
  await phone.getByRole('checkbox', { name: 'Oat milk' }).check();
  await expect(milk).toBeChecked();
  const fresh = await calendar.restart();
  await nav(fresh, 'Lists');
  await expect(fresh.getByRole('checkbox', { name: /Oat milk/ })).toBeChecked();
  await expect(fresh.getByRole('checkbox', { name: 'Bread' })).toBeVisible();
  await nav(fresh, 'Home');
  await expect(fresh.getByText('Grocery activity')).toHaveCount(0);
  await button(fresh, 'Settings').click();
  await setting(fresh, 'Grocery activity');
  const entries = top(fresh).getByRole('listitem');
  await expect(entries).toHaveCount(3);
  await expect(entries.nth(0)).toContainText('Kitchen phone');
  await expect(entries.nth(0)).toContainText('Checked off Oat milk');
  await expect(entries.nth(1)).toContainText('Display');
  await expect(entries.nth(1)).toContainText('Added Bread');
  await expect(entries.nth(2)).toContainText('Added Oat milk');
});

test('a shopper edits quantities, assigns a section and removes an item offline while the display renames another', async ({
  calendar,
  phone,
}) => {
  const wall = calendar.page;
  await household(wall);
  const address = await offerPairing(wall);

  await phone.setViewportSize({ width: 320, height: 640 });

  await pair(wall, phone, address);
  await action(wall, 'Close').click();
  await action(wall, 'Close').click();
  await nav(wall, 'Lists');
  for (const title of ['Milk', 'Apples', 'Figs']) {
    await phone.getByLabel('Grocery item').fill(title);
    await button(phone, 'Add item').click();
    await expect(button(wall, 'Edit ' + title)).toBeVisible();
  }
  await expect(phone.getByText('Available offline')).toBeVisible();
  await expect(phone.getByRole('status')).toHaveText('Synced');
  await phone.context().setOffline(true);
  await button(phone, 'Edit Milk').click();
  await phone.getByLabel('Item quantity').fill('2 cartons');
  await phone.getByLabel('Section').fill('Dairy');
  await button(phone, 'My day').click();
  await expect(phone.getByRole('heading', { name: 'Chores' })).toBeVisible();
  await button(phone, 'Shopping').click();
  await expect(phone.getByLabel('Item quantity')).toHaveValue('2 cartons', { timeout: 1800 });
  await expect(phone.getByLabel('Section')).toHaveValue('Dairy');
  await button(phone, 'Save changes').click();
  await button(phone, 'Edit Apples').click();
  await phone.getByLabel('Item name').fill('Cherries');
  await button(phone, 'Cancel').click();
  await button(phone, 'Edit Figs').click();
  phone.once('dialog', (d) => d.accept());
  await button(phone, 'Remove item').click();
  await expect(phone.getByRole('status')).toHaveText('Offline · 2 pending');
  await phone.reload();
  await expect(phone.getByText('Dairy', { exact: true })).toBeVisible();
  await expect(phone.getByText('2 cartons')).toBeVisible();
  await expect(button(phone, 'Edit Apples')).toBeVisible();
  await expect(button(phone, 'Edit Figs')).toHaveCount(0);
  await button(wall, 'Edit Milk').click();
  await field(wall, 'Item').fill('Whole milk');
  await action(wall, 'Save changes').click();
  await phone.context().setOffline(false);
  await expect(phone.getByRole('status')).toHaveText('Synced', { timeout: 12000 });
  await expect(phone.getByRole('checkbox', { name: 'Whole milk' })).toBeVisible();
  await expect(wall.getByText('2 cartons')).toBeVisible();
  await expect(wall.getByText('Dairy', { exact: true })).toBeVisible();
  await expect(button(wall, 'Edit Figs')).toHaveCount(0);
  expect(await phone.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
});

test('the home-screen shortcut opens the offline shopping list with local icons and no pairing information in the launch URL', async ({
  calendar,
  phone,
}) => {
  const wall = calendar.page;
  await household(wall);
  const address = await offerPairing(wall);

  await phone.setViewportSize({ width: 360, height: 750 });

  await pair(wall, phone, address);
  await expect(phone.getByText('Available offline')).toBeVisible();
  await expect(phone.locator('link[rel=manifest]')).toHaveAttribute('href', '/companion.webmanifest');
  await phone.getByLabel('Grocery item').fill('Black beans');
  await button(phone, 'Add item').click();
  await expect(phone.getByRole('status')).toHaveText('Synced');
  await phone.context().setOffline(true);
  const info = await phone.evaluate(async () => {
    const response = await fetch('/companion.webmanifest');
    const manifest = await response.json();
    const icons = [];
    for (const file of manifest.icons) {
      const bitmap = await createImageBitmap(await (await fetch(file.src)).blob());
      icons.push([file.sizes, bitmap.width, bitmap.height]);
      bitmap.close();
    }
    return { manifest, icons, type: response.headers.get('Content-Type') };
  });
  expect(info.type).toMatch(/application\/manifest\+json/);
  expect(info.manifest).toMatchObject({
    start_url: '/',
    scope: '/',
    display: 'standalone',
    name: 'Family Calendar',
  });
  expect(info.icons).toEqual([
    ['192x192', 192, 192],
    ['512x512', 512, 512],
  ]);
  await phone.goto(new URL(info.manifest.start_url, address).href);
  await expect(phone.getByRole('checkbox', { name: 'Black beans' })).toBeVisible();
});

test('access can change without pairing again, and forgetting an online device also revokes it on the display', async ({
  calendar,
  phone,
}) => {
  const wall = calendar.page;
  await household(wall);
  const address = await offerPairing(wall);

  await phone.setViewportSize({ width: 320, height: 640 });

  await pair(wall, phone, address);
  await expect(phone.getByRole('heading', { name: 'Groceries' })).toBeVisible();
  const token = await phone.evaluate(() => localStorage.getItem('family-calendar.browser'));
  await expect(button(phone, 'Photos')).toHaveCount(0);
  await action(wall, 'Permissions for Kitchen phone').click();
  await field(wall, 'Allow recipe and album photos').check();
  await action(wall, 'Save permissions').click();
  await button(phone, 'Photos').click();
  await expect(phone.getByText('Cookbook pages', { exact: true })).toBeVisible();
  await action(wall, 'Permissions for Kitchen phone').click();
  await field(wall, 'Allow recipe and album photos').uncheck();
  await action(wall, 'Save permissions').click();
  await expect(button(phone, 'Photos')).toHaveCount(0, { timeout: 12000 });
  await expect(phone.getByRole('heading', { name: 'Groceries' })).toBeVisible();
  phone.once('dialog', (d) => d.accept());
  await button(phone, 'Forget device').click();
  await expect(phone.getByLabel('Device name')).toBeVisible();
  await expect(action(wall, 'Revoke Kitchen phone')).toHaveCount(0);
  const check = await fetch(address + 'exchange', {
    method: 'POST',
    headers: { Origin: address.slice(0, -1), 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'open', token }),
  });
  expect(await check.json()).toEqual({ status: 'denied' });
  expect(await phone.evaluate(() => localStorage.length)).toBe(0);
});

test('a damaged offline view can be refreshed without losing a valid shopping queue', async ({
  calendar,
  phone,
}) => {
  const wall = calendar.page;
  await household(wall);
  const address = await offerPairing(wall);

  const errors: string[] = [];
  phone.on('pageerror', (e) => errors.push(e.message));

  await pair(wall, phone, address);
  await expect(phone.getByText('Available offline')).toBeVisible();
  await phone.context().setOffline(true);
  await phone.getByLabel('Grocery item').fill('Cocoa powder');
  await button(phone, 'Add item').click();
  await expect(phone.getByRole('status')).toContainText('1 pending');
  await phone.evaluate(() => {
    const key = 'family-calendar.trip.v1';
    const data = JSON.parse(localStorage.getItem(key)!);
    delete data.view.groceries.items;
    localStorage.setItem(key, JSON.stringify(data));
  });
  await phone.reload();
  await expect(phone.getByRole('alert')).toContainText('1 saved change', { timeout: 3500 });
  await phone.context().setOffline(false);
  await expect(phone.getByRole('status')).toHaveText('Synced', { timeout: 12000 });
  await expect(phone.getByRole('checkbox', { name: 'Cocoa powder' })).toHaveCount(1);
  await expect(phone.getByRole('alert')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('discarding an unreadable queue needs confirmation and does not revoke the browser', async ({
  calendar,
  phone,
}) => {
  const wall = calendar.page;
  await household(wall);
  const address = await offerPairing(wall);

  await pair(wall, phone, address);
  await expect(phone.getByText('Available offline')).toBeVisible();
  const key = 'family-calendar.trip.v1';
  await phone.evaluate((k) => localStorage.setItem(k, 'damaged'), key);
  await phone.reload();
  await expect(phone.getByRole('alert')).toContainText('unreadable');
  phone.once('dialog', (dialog) => dialog.dismiss());
  await button(phone, 'Reload from display').click();
  expect(await phone.evaluate((k) => localStorage.getItem(k), key)).toBe('damaged');
  phone.once('dialog', (dialog) => dialog.accept());
  await button(phone, 'Reload from display').click();
  await expect(phone.getByRole('status')).toHaveText('Synced');
  await expect(phone.getByText('Available offline')).toBeVisible();
});

test('a lost chore acknowledgement never undoes a later wall correction after a reload', async ({
  calendar,
  phone,
}) => {
  const wall = calendar.page;
  await household(wall, 'Cedar', ['Sam']);
  await nav(wall, 'Family');
  await button(wall, 'Chore').click();
  await field(wall, 'Chore').fill('Feed fish');
  await field(wall, 'Assigned to').selectOption({ label: 'Sam' });
  await field(wall, 'Repeat').selectOption('daily');
  await action(wall, 'Add chore').click();
  await nav(wall, 'Home');
  await pair(wall, phone, await offerPairing(wall));
  await action(wall, 'Close').click();
  await action(wall, 'Close').click();
  const box = wall.getByRole('checkbox', { name: /Feed fish/ });
  const onPhone = phone.getByRole('checkbox', { name: 'Feed fish' });
  await button(phone, 'My day').click();
  await phone.route('**/exchange', async (route) => {
    if (route.request().postDataJSON().action !== 'sync') return route.continue();
    await route.fetch();
    await route.abort();
  });
  await onPhone.check();
  await expect(box).toBeChecked();
  await expect(phone.getByRole('status')).toContainText('1 pending');
  await phone.context().setOffline(true);
  await phone.unroute('**/exchange');
  await box.uncheck();
  await expect(box).not.toBeChecked();
  await phone.reload();
  await expect(phone.getByRole('status')).toContainText('1 pending');
  await phone.context().setOffline(false);
  await expect(phone.getByRole('status')).toHaveText('Synced', { timeout: 15000 });
  await button(phone, 'My day').click();
  await expect(onPhone).not.toBeChecked({ timeout: 2000 });
  await expect(box).not.toBeChecked();
  await onPhone.check();
  await expect(box).toBeChecked();
});

test('a saved phone purchase survives a meal removal confirmed on the display after the phone edit', async ({
  calendar,
  phone,
}) => {
  let wall = calendar.page;
  await household(wall);
  await pair(wall, phone, await offerPairing(wall));
  await action(wall, 'Close').click();
  await action(wall, 'Close').click();
  await nav(wall, 'Meals');
  await button(wall, 'Plan a meal').click();
  await field(wall, 'Meal name').fill('Picnic');
  await action(wall, 'Plan meal').click();
  await button(wall, 'Change meal').click();
  await action(wall, 'Delete').click();
  await expect(action(wall, 'Remove meal')).toBeVisible();
  await phone.getByLabel('Grocery item').fill('Bread');
  await button(phone, 'Add item').click();
  await expect(phone.getByRole('status')).toHaveText('Synced', { timeout: 12000 });
  await action(wall, 'Remove meal').click();
  await expect(button(wall, 'Plan a meal')).toBeVisible();
  wall = await calendar.restart();
  await nav(wall, 'Lists');
  await expect(button(wall, 'Edit Bread')).toBeVisible({ timeout: 2500 });
});

test('a temporary closure leaves a paired shopping queue available for a retry', async ({
  calendar,
  phone,
}) => {
  const wall = calendar.page;
  await household(wall);
  await pair(wall, phone, await offerPairing(wall));
  await action(wall, 'Close').click();
  await action(wall, 'Close').click();
  await expect(phone.getByRole('status')).toHaveText('Synced');
  await phone.context().setOffline(true);
  await expect(phone.getByRole('status')).toHaveText('Offline');
  await phone.route('**/exchange', (route) => route.fulfill({ json: { status: 'closed' } }));
  await phone.getByLabel('Grocery item').fill('Plums');
  await button(phone, 'Add item').click();
  await phone.context().setOffline(false);
  await expect(phone.getByRole('alert')).toContainText('Sharing is off');
  await expect(phone.getByRole('status')).toHaveText('Offline · 1 pending', { timeout: 2500 });
  await phone.reload();
  await expect(phone.getByRole('checkbox', { name: 'Plums' })).toBeVisible();
  await phone.unroute('**/exchange');
  await expect(phone.getByRole('status')).toHaveText('Synced', { timeout: 15000 });
  await nav(wall, 'Lists');
  await expect(button(wall, 'Edit Plums')).toBeVisible();
});
