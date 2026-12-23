import { test, expect, button, top, action, household } from './fixtures.ts';
import { companion, homeNetwork, startAtHome, visit } from '../home.ts';

test('a display crash also closes the home HTTPS listener', async ({ calendar, folder }) => {
  const wall = calendar.page;
  await household(wall);
  await startAtHome(wall, folder);
  expect((await visit(folder, companion)).status).toBe(200);
  await calendar.restart(true);
  await expect(visit(folder, companion)).rejects.toThrow();
  await expect(calendar.page.getByLabel('Phone sharing on')).toHaveCount(0);
});

test('DNS pointing to a different display cannot open sharing', async ({ calendar, folder }) => {
  const wall = calendar.page;
  await household(wall);
  await startAtHome(wall, folder);
  await action(wall, 'Stop sharing').click();
  await homeNetwork(folder, { dns: 'changed' });
  await action(wall, 'Start sharing').click();
  await expect(top(wall).getByRole('alert')).toContainText('different device');
  await expect(top(wall).getByLabel('Companion address')).toHaveCount(0);
  await expect(visit(folder, companion)).rejects.toThrow();
  await homeNetwork(folder);
  await action(wall, 'Start sharing').click();
  await expect(top(wall).getByLabel('Companion address')).toHaveText(companion);
  expect((await visit(folder, companion)).status).toBe(200);
});

test('a phone connection never starts without a prior address review on the display', async ({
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
  await action(wall, 'Start sharing').click();
  await expect(top(wall)).toContainText('Set up a home address');
  await action(wall, 'Cancel').click();
  await calendar.restart();
  await expect(calendar.page.getByLabel('Phone sharing on')).toHaveCount(0);
});

test('sleep closes the listener before moving networks and the saved address works after a deliberate restart', async ({
  calendar,
  folder,
}) => {
  const wall = calendar.page;
  await household(wall);
  await startAtHome(wall, folder);
  expect((await visit(folder, companion)).status).toBe(200);
  await wall.evaluate(() =>
    (window as any).chrome.webview.postMessage({ id: 99124, action: 'testSuspend' }),
  );
  await expect
    .poll(
      async () =>
        visit(folder, companion).then(
          () => true,
          () => false,
        ),
      { timeout: 6000 },
    )
    .toBe(false);
  await expect(action(wall, 'Start sharing')).toBeEnabled({ timeout: 12000 });
  await action(wall, 'Start sharing').click();
  await expect(top(wall).getByLabel('Companion address')).toHaveText(companion);
  expect((await visit(folder, companion)).status).toBe(200);
});
