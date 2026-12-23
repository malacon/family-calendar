import { test } from './phones.ts';
import { configure, closeCalendarSettings } from '../google.ts';
import { shoppingCloud, openSheet } from '../shop.ts';
import { DriveExample } from '../drive.ts';
import { button, action, field, top, expect, nav } from './fixtures.ts';

test('Windows merges the owner’s shopping sheet with wall edits after a restart without private sharing', async ({
  calendar,
  google,
}) => {
  test.setTimeout(90000);
  const drive = new DriveExample(google);
  const fallback = google.answer.bind(google);
  const rows = [
    ['Family Calendar groceries 1'],
    [
      JSON.stringify({
        device: 'member',
        n: 1,
        kind: 'add',
        item: { id: 'milk', title: 'Milk', quantity: '1', group: 'Dairy', done: false },
      }),
    ],
  ];
  let owns = false;
  let publicLink = true;
  google.answer = async (req) => {
    const { url } = req;
    if (url.host === 'www.googleapis.com' && url.pathname === '/drive/v3/files/basket')
      return {
        data: {
          id: 'basket',
          mimeType: 'application/vnd.google-apps.spreadsheet',
          ownedByMe: owns,
          permissions: [
            { id: 'admin', type: 'user', role: 'owner' },
            { id: 'guest', type: publicLink ? 'anyone' : 'user', role: 'writer' },
          ],
          trashed: false,
        },
      };
    if (url.host !== 'sheets.googleapis.com') return fallback(req);
    expect(req.headers.authorization).toBe('Bearer fake-access-' + google.account);
    expect(decodeURIComponent(url.pathname)).toMatch(
      /^\/v4\/spreadsheets\/basket\/values\/Groceries!A1:A(:append)?$/,
    );
    if (req.method === 'GET') {
      expect(url.searchParams.get('valueRenderOption')).toBe('FORMULA');
      return { data: { values: rows } };
    }
    expect(req.method).toBe('POST');
    expect(url.searchParams.get('valueInputOption')).toBe('RAW');
    expect(url.searchParams.get('insertDataOption')).toBe('INSERT_ROWS');
    const changes = JSON.parse(req.body).values;
    rows.push(...changes);
    return { data: { spreadsheetId: 'basket', updates: { updatedRows: changes.length } } };
  };
  const p = calendar.page;
  await configure(p);
  await closeCalendarSettings(p);
  await nav(p, 'Lists');
  await button(p, 'Item').click();
  await field(p, 'Item').fill('Pears');
  await action(p, 'Add item').click();
  await nav(p, 'Home');
  await button(p, 'Settings').click();
  await top(p)
    .getByRole('button', { name: /^Google Drive/ })
    .click();
  await action(p, 'Connect Google Drive').click();
  await expect(top(p)).toContainText('Groceries synced', { timeout: 16000 });
  await action(p, 'Link shopping sheet').click();
  await field(p, 'Shopping sheet link').fill('https://docs.google.com/spreadsheets/d/basket/edit');
  await action(p, 'Merge groceries').click();
  await expect(top(p).getByRole('alert')).toContainText('owner');
  expect(rows).toHaveLength(2);
  owns = true;
  await action(p, 'Merge groceries').click();
  await expect(top(p).getByRole('alert')).toContainText('named people');
  expect(rows).toHaveLength(2);
  publicLink = false;
  await action(p, 'Merge groceries').click();
  await expect(top(p)).toContainText('Shopping sheet synced', { timeout: 16000 });
  expect(rows).toHaveLength(3);
  expect(JSON.stringify(rows)).toContain('Pears');
  expect(JSON.stringify(rows)).not.toContain('Devon');
  await expect.poll(() => drive.report, { timeout: 18000 }).toContain('Milk');
  await action(p, 'Close').click();
  await action(p, 'Close').click();
  await nav(p, 'Lists');
  await p.getByRole('checkbox', { name: /Milk/ }).check();
  await expect.poll(() => rows.length, { timeout: 13000 }).toBe(4);
  rows.push([
    JSON.stringify({
      device: 'member',
      n: 2,
      kind: 'edit',
      item: { id: 'milk', quantity: '3 cartons' },
    }),
  ]);
  const again = await calendar.restart();
  await nav(again, 'Lists');
  await expect(again.getByRole('checkbox', { name: /Milk/ })).toBeChecked();
  await expect(again.getByText('3 cartons', { exact: true })).toBeVisible({ timeout: 16000 });
  await expect(again.getByLabel('Phone sharing on')).toHaveCount(0);
});
test('two independent shoppers and the returning display converge without starting phone sharing', async ({
  calendar,
  google,
  browser,
}) => {
  test.setTimeout(115000);
  const cloud = await shoppingCloud();
  try {
    const drive = new DriveExample(google);
    const previous = google.answer.bind(google);
    const { id, rows } = cloud.sheets;
    google.answer = async (req) => {
      if (req.url.host === 'www.googleapis.com' && req.url.pathname === '/drive/v3/files/' + id)
        return {
          data: {
            id,
            ownedByMe: true,
            permissions: [{ id: 'admin', type: 'user', role: 'owner' }],
            mimeType: 'application/vnd.google-apps.spreadsheet',
            trashed: false,
          },
        };
      if (req.url.host !== 'sheets.googleapis.com') return previous(req);
      expect(req.headers.authorization).toBe('Bearer fake-access-' + google.account);
      expect(decodeURIComponent(req.url.pathname)).toContain(
        '/spreadsheets/' + id + '/values/Groceries!A1:A',
      );
      if (req.method === 'GET') return { data: { values: rows } };
      const values = JSON.parse(req.body).values;
      rows.push(...values);
      return { data: { spreadsheetId: id, updates: { updatedRows: values.length } } };
    };
    const a = await cloud.phone(browser, 'parent'),
      b = await cloud.phone(browser, 'member');
    await openSheet(a);
    await openSheet(b);
    await a.getByLabel('Grocery item').fill('Clementines');
    await button(a, 'Add item').click();
    const fruit = b.getByRole('checkbox', { name: 'Clementines' });
    await expect(fruit).toBeVisible({ timeout: 15000 });
    await b.context().setOffline(true);
    await fruit.check();
    await button(a, 'Edit Clementines').click();
    await a.getByLabel('Item quantity').fill('6');
    await button(a, 'Save changes').click();
    await expect(a.getByRole('status')).toHaveText('Synced');
    await b.context().setOffline(false);
    await expect(b.getByRole('status')).toHaveText('Synced', { timeout: 15000 });
    await expect(a.getByRole('checkbox', { name: 'Clementines' })).toBeChecked({ timeout: 15000 });
    expect(google.requests).toHaveLength(0);
    const p = calendar.page;
    await configure(p);
    await closeCalendarSettings(p);
    await button(p, 'Settings').click();
    await top(p)
      .getByRole('button', { name: /^Google Drive/ })
      .click();
    await action(p, 'Connect Google Drive').click();
    await expect(top(p)).toContainText('Groceries synced', { timeout: 15000 });
    await action(p, 'Link shopping sheet').click();
    await field(p, 'Shopping sheet link').fill('https://docs.google.com/spreadsheets/d/' + id + '/edit');
    await action(p, 'Merge groceries').click();
    await expect(top(p)).toContainText('Shopping sheet synced', { timeout: 15000 });
    await action(p, 'Close').click();
    await action(p, 'Close').click();
    await nav(p, 'Lists');
    await expect(p.getByRole('checkbox', { name: /Clementines/ })).toBeChecked();
    await expect.poll(() => drive.report, { timeout: 15000 }).toContain('[x] Clementines · 6');
    await button(p, 'Item').click();
    await field(p, 'Item').fill('Olives');
    await action(p, 'Add item').click();
    for (const phone of [a, b]) {
      await expect(phone.getByRole('checkbox', { name: 'Olives' })).toBeVisible({ timeout: 16000 });
      await expect(phone.getByText('6', { exact: true })).toBeVisible();
    }
    await expect(p.getByLabel('Phone sharing on')).toHaveCount(0);
  } finally {
    await cloud.close();
  }
});
