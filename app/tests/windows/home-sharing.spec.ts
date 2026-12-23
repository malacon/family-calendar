import { checkScreen } from './accessibility.ts';
import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import { test, expect, top, button, action, household } from './fixtures.ts';

test('sharing asks before publishing a home address and cancel keeps setup local', async ({
  calendar,
  folder,
}) => {
  const p = calendar.page;
  await household(p);
  await writeFile(path.join(folder, 'home-network.json'), JSON.stringify({ profile: 'private' }));
  await button(p, 'Settings').click();
  await top(p)
    .getByRole('button', { name: /^Phone companion/ })
    .click();
  await expect(action(p, 'Home address')).toHaveCount(0);
  await action(p, 'Start sharing').click();
  await expect(top(p)).toContainText('Set up a home address');
  await expect(top(p)).toContainText('192.168.50.20');
  await expect(top(p)).toContainText('public DNS');
  await expect(top(p)).toContainText('certificate logs');
  const consent = top(p).getByRole('checkbox', { name: /I agree/ });
  await expect(consent).not.toBeChecked();
  const start = action(p, 'Create address and share');
  await expect(start).toBeDisabled();
  await consent.check();
  await expect(start).toBeEnabled();
  await action(p, 'Cancel').click();
  await expect(top(p).getByLabel('Companion address')).toHaveCount(0);
  await action(p, 'Start sharing').click();
  await expect(consent).not.toBeChecked();
  await expect(start).toBeDisabled();
});

test('a public network stays closed and the owner can retry after returning to private Wi-Fi', async ({
  calendar,
  folder,
}) => {
  const p = calendar.page;
  const network = path.join(folder, 'home-network.json');
  await writeFile(network, JSON.stringify({ profile: 'public' }));
  await household(p);
  await button(p, 'Settings').click();
  await top(p)
    .getByRole('button', { name: /^Phone companion/ })
    .click();
  await action(p, 'Start sharing').click();
  await expect(top(p)).toContainText('Private network');
  await expect(action(p, 'Open network settings')).toBeVisible();
  await expect(top(p).getByRole('checkbox')).toHaveCount(0);
  await expect(top(p).getByLabel('Companion address')).toHaveCount(0);
  await writeFile(network, JSON.stringify({ profile: 'private' }));
  await action(p, 'Check again').click();
  await expect(top(p)).toContainText('Set up a home address');
  await expect(top(p).getByRole('checkbox', { name: /I agree/ })).not.toBeChecked();
  await writeFile(network, JSON.stringify({ profile: 'public' }));
  await top(p)
    .getByRole('checkbox', { name: /I agree/ })
    .check();
  await action(p, 'Create address and share').click();
  await expect(top(p).getByRole('alert')).toContainText('network changed');
  await expect(top(p).getByLabel('Companion address')).toHaveCount(0);
});

import { homeNetwork, companion, startAtHome, visit } from '../home.ts';
import { scan } from '../scan.ts';
test('scan the home HTTPS address, pair a browser and reconnect after a display restart', async ({
  calendar,
  folder,
}) => {
  let p = calendar.page;
  await household(p);
  await startAtHome(p, folder);
  expect(await scan(top(p).getByRole('img', { name: 'Scan to open the companion' }))).toBe(companion);
  const home = await visit(folder, companion);
  expect(home.status).toBe(200);
  expect(home.text).toContain('phone.js');
  expect(home.text).not.toContain('Our household');
  const token = crypto.randomUUID();
  const send = async (action: string) =>
    JSON.parse(
      (
        await visit(
          folder,
          companion + 'exchange',
          {
            Origin: new URL(companion).origin,
            'Content-Type': 'application/json',
          },
          JSON.stringify(action === 'pair' ? { action, token, name: 'Home phone' } : { action, token }),
        )
      ).text,
    );
  const waiting = await send('pair');
  expect(waiting.status).toBe('waiting');
  await expect(top(p).getByLabel('Pairing code')).toHaveText(waiting.code);
  await action(p, 'Approve device').click();
  expect(await send('open')).toMatchObject({
    status: 'ready',
    household: 'Our household',
    person: 'Alex',
  });
  await action(p, 'Stop sharing').click();
  await expect(action(p, 'Start sharing')).toBeEnabled();
  await expect(visit(folder, companion)).rejects.toThrow();
  p = await calendar.restart();
  await button(p, 'Settings').click();
  await top(p)
    .getByRole('button', { name: /^Phone companion/ })
    .click();
  await action(p, 'Start sharing').click();
  await expect(top(p).getByLabel('Companion address')).toHaveText(companion);
  expect(await send('open')).toMatchObject({
    status: 'ready',
    household: 'Our household',
    person: 'Alex',
  });
  await homeNetwork(folder, { profile: 'public' });
  await expect(action(p, 'Start sharing')).toBeVisible({ timeout: 13000 });
  await expect(visit(folder, companion)).rejects.toThrow();
});

test('a router blocking the new DNS name leaves no QR or open port and retry keeps the address', async ({
  calendar,
  folder,
}) => {
  const p = calendar.page;
  await household(p);
  await homeNetwork(folder, { dns: 'blocked' });
  await button(p, 'Settings').click();
  await top(p)
    .getByRole('button', { name: /^Phone companion/ })
    .click();
  await action(p, 'Start sharing').click();
  await top(p)
    .getByRole('checkbox', { name: /I agree/ })
    .check();
  await action(p, 'Create address and share').click();
  await expect(top(p).getByRole('alert')).toContainText('DNS', { timeout: 12000 });
  await expect(top(p).getByLabel('Companion address')).toHaveCount(0);
  await expect(visit(folder, companion)).rejects.toThrow();
  await homeNetwork(folder);
  await action(p, 'Start sharing').click();
  await expect(top(p).getByLabel('Companion address')).toHaveText(companion);
  expect((await visit(folder, companion)).status).toBe(200);
});

test('stopping keeps the address, only confirmed removal clears access, and a failed removal can be retried', async ({
  calendar,
  folder,
}) => {
  const p = calendar.page;
  await household(p);
  await startAtHome(p, folder);
  const token = crypto.randomUUID();
  const send = async (action: string) =>
    JSON.parse(
      (
        await visit(
          folder,
          companion + 'exchange',
          { Origin: new URL(companion).origin, 'Content-Type': 'application/json' },
          JSON.stringify(action === 'pair' ? { action, token, name: 'Side phone' } : { action, token }),
        )
      ).text,
    );
  expect((await send('pair')).status).toBe('waiting');
  await action(p, 'Approve device').click();
  expect((await send('open')).status).toBe('ready');
  await action(p, 'Stop sharing').click();
  await action(p, 'Home address').click();
  await expect(top(p)).toContainText('cedar.test');
  await action(p, 'Remove address').click();
  await expect(top(p)).toContainText('pending');
  await action(p, 'Cancel').click();
  await expect(top(p)).toContainText('cedar.test');
  await homeNetwork(folder, { service: 'down' });
  await action(p, 'Remove address').click();
  await action(p, 'Disable address').click();
  await expect(top(p).getByRole('alert')).toContainText('did not confirm');
  await homeNetwork(folder);
  await action(p, 'Disable address').click();
  await expect(top(p)).toHaveAccessibleName('Phone companion');
  await expect(top(p)).not.toContainText('Side phone');
  await action(p, 'Start sharing').click();
  await expect(top(p)).toContainText('Set up a home address');
  await top(p)
    .getByRole('checkbox', { name: /I agree/ })
    .check();
  await action(p, 'Create address and share').click();
  await expect(top(p).getByLabel('Companion address')).toHaveText(companion);
  expect((await send('open')).status).toBe('denied');
});

test('a failed certificate request can resume on the saved address without publishing a second one', async ({
  calendar,
  folder,
}) => {
  const p = calendar.page;
  await household(p);
  await homeNetwork(folder, { certificate: 'unavailable' });
  await button(p, 'Settings').click();
  await top(p)
    .getByRole('button', { name: /^Phone companion/ })
    .click();
  await action(p, 'Start sharing').click();
  await top(p)
    .getByRole('checkbox', { name: /I agree/ })
    .check();
  await action(p, 'Create address and share').click();
  await expect(top(p).getByRole('alert')).toContainText('trusted certificate', { timeout: 18000 });
  await expect(top(p)).toContainText('cedar.test');
  await expect(top(p).getByLabel('Companion address')).toHaveCount(0);
  await homeNetwork(folder, { service: 'down' });
  await action(p, 'Retry certificate').click();
  await expect(top(p).getByLabel('Companion address')).toHaveText(companion);
  expect((await visit(folder, companion)).status).toBe(200);
});

test('a certificate near expiry renews on the open sharing address without breaking an invitation', async ({
  calendar,
  folder,
}) => {
  const p = calendar.page;
  await household(p);
  await startAtHome(p, folder, { certificate: 'due' });
  const token = crypto.randomUUID();
  const send = async (action: string) =>
    JSON.parse(
      (
        await visit(
          folder,
          companion + 'exchange',
          { Origin: new URL(companion).origin, 'Content-Type': 'application/json' },
          JSON.stringify(
            action === 'pair' ? { action, token, name: 'During renewal' } : { action, token },
          ),
        )
      ).text,
    );
  const waiting = await send('pair');
  await expect(top(p).getByLabel('Pairing code')).toHaveText(waiting.code);
  await homeNetwork(folder);
  await expect
    .poll(async () => (await visit(folder, companion)).expires, { timeout: 14000 })
    .toBeGreaterThan(Date.now() + 30 * 86400000);
  await action(p, 'Approve device').click();
  expect((await send('open')).status).toBe('ready');
  await action(p, 'Stop sharing').click();
  await action(p, 'Home address').click();
  await expect(top(p)).toContainText('Certificate expires');
});

test('a different Private profile reusing the same IP cannot keep or restart sharing', async ({
  calendar,
  folder,
}) => {
  const p = calendar.page;
  await household(p);
  await startAtHome(p, folder);
  await homeNetwork(folder, { network: 'away' });
  await expect(action(p, 'Start sharing')).toBeVisible({ timeout: 11500 });
  await expect(visit(folder, companion)).rejects.toThrow();
  await action(p, 'Start sharing').click();
  await expect(top(p)).toContainText('home connection changed');
  await expect(top(p).getByRole('checkbox')).toHaveCount(0);
  await homeNetwork(folder, { ip: '192.168.50.48' });
  await action(p, 'Check again').click();
  await expect(top(p)).toContainText('home connection changed');
  await expect(top(p)).toContainText('192.168.50.20');
  await homeNetwork(folder);
  await action(p, 'Check again').click();
  await expect(top(p).getByLabel('Companion address')).toHaveText(companion);
});

test('a phone outside the home subnet is rejected before receiving any page', async ({
  calendar,
  folder,
}) => {
  const p = calendar.page;
  await household(p);
  await startAtHome(p, folder, { peer: '192.168.51.23' });
  await expect(visit(folder, companion)).rejects.toThrow();
  await action(p, 'Stop sharing').click();
  await homeNetwork(folder);
  await action(p, 'Start sharing').click();
  await expect(top(p).getByLabel('Companion address')).toHaveText(companion);
  expect((await visit(folder, companion)).status).toBe(200);
});

test('review only the selected home network and read every agreement on a small display', async ({
  calendar,
  folder,
}) => {
  test.setTimeout(95000);
  const p = calendar.page;
  await household(p);
  await p.setViewportSize({ width: 960, height: 540 });
  await homeNetwork(folder, { adapters: 'two' });
  await button(p, 'Settings').click();
  await top(p)
    .getByRole('button', { name: /^Phone companion/ })
    .click();
  await action(p, 'Start sharing').click();
  const chooser = top(p).getByLabel('Home network');
  const terms = top(p).getByRole('checkbox', { name: /I agree/ });
  await expect(chooser).toHaveValue('');
  await expect(terms).toBeDisabled();
  await chooser.selectOption({ label: 'Ethernet · 10.1.1.42' });
  await terms.check();
  await chooser.selectOption({ label: 'Wi-Fi · 192.168.50.20' });
  await expect(terms).not.toBeChecked();
  await expect(action(p, 'Create address and share')).toBeDisabled();
  await checkScreen(p, 'Home address on a small display');
  await action(p, 'Read terms and privacy').click();
  for (const [label, address] of [
    ['Lancert terms', 'https://lancert.dev/terms'],
    ['Lancert privacy', 'https://lancert.dev/privacy'],
    [
      'Let’s Encrypt Subscriber Agreement',
      'https://letsencrypt.org/documents/LE-SA-v1.8-July-06-2026.pdf',
    ],
  ]) {
    const copy = action(p, 'Copy link for ' + label);
    await copy.focus();
    await expect(copy).toBeInViewport();
    expect(await scan(top(p).getByRole('img', { name: label }))).toBe(address);
  }
  expect(
    await top(p)
      .locator('.modal-body')
      .evaluate((el) => el.scrollWidth - el.clientWidth),
  ).toBe(0);
  await checkScreen(p, 'Home address terms');
  await action(p, 'Close').click();
  await terms.check();
  await action(p, 'Create address and share').click();
  await expect(top(p).getByLabel('Companion address')).toHaveText(companion, { timeout: 15000 });
});

test('a renewal outage leaves the valid certificate usable and the owner can retry early', async ({
  calendar,
  folder,
}) => {
  const p = calendar.page;
  await household(p);
  await startAtHome(p, folder, { certificate: 'due', renewal: 'down' });
  const first = await visit(folder, companion);
  expect(first.status).toBe(200);
  expect(first.expires).toBeLessThan(Date.now() + 2 * 86400000);
  await action(p, 'Stop sharing').click();
  await action(p, 'Home address').click();
  await expect(top(p)).toContainText('Renewal is due');
  await expect(top(p)).toContainText('automatic renewal');
  await action(p, 'Retry certificate').click();
  await expect(top(p).getByRole('alert')).toContainText('trusted certificate');
  await action(p, 'Cancel').click();
  await action(p, 'Start sharing').click();
  await expect(top(p).getByLabel('Companion address')).toHaveText(companion);
  expect((await visit(folder, companion)).expires).toBe(first.expires);
  await action(p, 'Stop sharing').click();
  await homeNetwork(folder);
  await action(p, 'Home address').click();
  await action(p, 'Retry certificate').click();
  await expect(action(p, 'Retry certificate')).toHaveCount(0);
  await action(p, 'Cancel').click();
  await action(p, 'Start sharing').click();
  await expect(top(p).getByLabel('Companion address')).toHaveText(companion);
  expect((await visit(folder, companion)).expires).toBeGreaterThan(Date.now() + 30 * 86400000);
});

test('stop setup while waiting for a certificate keeps the reservation and never opens sharing', async ({
  calendar,
  folder,
}) => {
  const p = calendar.page;
  await household(p);
  await homeNetwork(folder, { certificate: 'waiting' });
  await button(p, 'Settings').click();
  await top(p)
    .getByRole('button', { name: /^Phone companion/ })
    .click();
  await action(p, 'Start sharing').click();
  await top(p)
    .getByRole('checkbox', { name: /I agree/ })
    .check();
  await action(p, 'Create address and share').click();
  await expect(top(p)).toContainText('Requesting a trusted certificate');
  await expect(top(p)).toContainText('cedar.test');
  await action(p, 'Stop setup').click();
  await expect(top(p)).toContainText('Setup stopped', { timeout: 4800 });
  await expect(top(p)).toContainText('cedar.test');
  await expect(top(p).getByLabel('Companion address')).toHaveCount(0);
  await expect(p.getByLabel('Phone sharing on')).toHaveCount(0);
  await homeNetwork(folder, { service: 'down' });
  await action(p, 'Retry certificate').click();
  await expect(top(p).getByLabel('Companion address')).toHaveText(companion, { timeout: 10000 });
  expect((await visit(folder, companion)).status).toBe(200);
});
