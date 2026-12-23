import { mkdir, readFile, rmdir } from 'node:fs/promises';
import path from 'node:path';
import { test, expect, nav, button, action, field, household, top, freeze } from './fixtures.ts';
import { reply, turnOn, say, simulated, voiceSettings } from '../voice/actions.ts';

test('voice starts off and a missing model or denied mic never blocks editing', async ({ calendar }) => {
  const p = calendar.page;
  await expect(button(p, 'Speak')).toHaveCount(0);
  await voiceSettings(p);
  await expect(top(p)).toContainText('Set up the offline Voice pack');
  await expect(field(p, 'Enable voice commands')).toBeDisabled();
  await action(p, 'Cancel').click();
  await action(p, 'Close').click();
  await simulated(p, 'denied');
  await turnOn(p);
  await button(p, 'Speak').click();
  await expect(reply(p)).toContainText('microphone access');
  await button(p, 'Turn voice off').click();
  await expect(button(p, 'Speak')).toHaveCount(0);
  await nav(p, 'Lists');
  await button(p, 'Item').click();
  await field(p, 'Item').fill('Berries');
  await action(p, 'Add item').click();
  await expect(p.getByRole('checkbox', { name: /Berries/ })).toHaveCount(1);
});

test('only the selected person’s chore changes and completing it again is harmless on Home and Family', async ({
  calendar,
}) => {
  const p = calendar.page;
  await household(p);
  await simulated(p);
  await turnOn(p);
  await nav(p, 'Family');
  for (const name of ['Alex', 'Devon']) {
    await button(p, 'Chore').click();
    await field(p, 'Chore').fill('Feed the fish');
    await field(p, 'Assigned to').selectOption({ label: name });
    await field(p, 'Repeat').selectOption('daily');
    await action(p, 'Add chore').click();
  }
  await say(p, 'Mark feed the fish complete');
  await expect(reply(p)).toContainText('Several chores match');
  await expect(button(p, 'Confirm')).toHaveCount(0);
  await say(p, 'Mark feed the fish for Devon complete');
  await expect(reply(p)).toContainText('complete for Devon');
  await button(p, 'Confirm').click();
  await expect(reply(p)).toContainText('Completed');
  const task = (name: string) =>
    p.getByRole('region', { name }).getByRole('checkbox', { name: 'Feed the fish' });
  await expect(task('Devon')).toBeChecked();
  await expect(task('Alex')).not.toBeChecked();
  await say(p, 'Mark Devon’s feed the fish done');
  await expect(reply(p)).toContainText('already complete');
  await expect(task('Devon')).toBeChecked();
  await nav(p, 'Home');
  await expect(p.getByRole('checkbox', { name: /Feed the fish Devon/ })).toBeChecked();
});

test('dismissal, an unclear answer, midnight and the confirmation timeout cannot change groceries', async ({
  calendar,
}) => {
  const p = calendar.page;
  await freeze(p, '2027-12-31T23:59:49');
  await simulated(p);
  await turnOn(p);
  const request = async () => {
    await say(p, 'Add mint to Groceries');
    await expect(button(p, 'Confirm')).toBeVisible();
  };
  await request();
  await p.clock.runFor(7500);
  await expect(button(p, 'Confirm')).toHaveCount(0);
  await request();
  await say(p, 'Yes, no', true);
  await expect(reply(p)).toContainText('Canceled');
  await request();
  await p.clock.runFor(22000);
  await expect(reply(p)).toContainText('Canceled');
  await request();
  await button(p, 'Dismiss voice reply').click();
  await nav(p, 'Lists');
  await expect(p.getByRole('checkbox', { name: /Mint/ })).toHaveCount(0);
});

test('a blocked household write cannot claim success and a retry persists only the item', async ({
  calendar,
  folder,
}) => {
  const p = calendar.page;
  await household(p);
  await simulated(p);
  await turnOn(p);
  await say(p, "What's for dinner?");
  await expect(reply(p)).toContainText('No dinner planned');
  const file = path.join(folder, 'Data', 'family.json');
  const before = await readFile(file, 'utf8');
  const lock = path.join(folder, 'Data', 'Recovery', 'family-previous.json');
  await mkdir(lock);
  try {
    await say(p, 'Add mint to groceries');
    await button(p, 'Confirm').click();
    await expect(reply(p)).toContainText('Couldn’t save');
    expect(await readFile(file, 'utf8')).toBe(before);
  } finally {
    await rmdir(lock);
  }
  await button(p, 'Dismiss error').click();
  await say(p, 'Add mint to groceries');
  await button(p, 'Confirm').click();
  await expect(reply(p)).toContainText('Added Mint');
  const saved = await readFile(file, 'utf8');
  expect(saved).toContain('Mint');
  expect(saved).not.toMatch(/add mint to groceries|microphone|whisper|command|spoken|wakeVoice/i);
});

test('starting a touch edit stops a pending recording, and Demo cannot answer on behalf of a household', async ({
  calendar,
}) => {
  const p = calendar.page;
  await simulated(p);
  await turnOn(p);
  await nav(p, 'Lists');
  await simulated(p, 'wait');
  await button(p, 'Speak').click();
  await expect(reply(p)).toContainText('Listening');
  await button(p, 'Item').click();
  await field(p, 'Item').fill('My draft');
  await expect(reply(p)).toHaveCount(0);
  await expect(button(p, 'Speak')).toHaveCount(0);
  await expect(field(p, 'Item')).toHaveValue('My draft');
  await action(p, 'Add item').click();
  await nav(p, 'Home');
  await say(p, 'Add berries to groceries');
  await expect(button(p, 'Confirm')).toBeVisible();
  await household(p);
  await expect(button(p, 'Speak')).toHaveCount(0);
  await expect(button(p, 'Confirm')).toHaveCount(0);
  await simulated(p);
  await turnOn(p);
  await say(p, 'Yes, confirm.');
  await expect(reply(p)).toContainText('didn’t catch');
  await nav(p, 'Lists');
  await expect(p.getByRole('checkbox', { name: /Berries|My draft/ })).toHaveCount(0);
});

test('wake mode is opt-in, announces capture and can be stopped without accepting a change', async ({
  calendar,
}) => {
  const p = calendar.page;
  await simulated(p);
  await turnOn(p, false, true);
  await expect(button(p, 'Stop wake listening')).toBeVisible();
  await simulated(p, 'wait');
  await simulated(p, 'wake');
  await expect(reply(p)).toContainText('Listening');
  await button(p, 'Turn voice off').click();
  await expect(reply(p)).toHaveCount(0);
  await expect(button(p, 'Stop wake listening')).toHaveCount(0);
  await expect(button(p, 'Speak')).toHaveCount(0);
  await nav(p, 'Meals');
  await expect(button(p, 'Cookbooks')).toBeVisible();
});
test('leaving the app releases voice capture and discards a proposed change before returning', async ({
  calendar,
}) => {
  const p = calendar.page;
  await simulated(p);
  await turnOn(p);
  await say(p, 'Add raisins to groceries');
  await expect(button(p, 'Confirm')).toBeVisible();
  await simulated(p, 'background');
  await expect(reply(p)).toHaveCount(0);
  await expect(button(p, 'Speak')).toBeDisabled();
  await simulated(p, 'foreground');
  await expect(button(p, 'Speak')).toBeEnabled();
  await simulated(p, 'wait');
  await button(p, 'Speak').click();
  await expect(reply(p)).toContainText('Listening');
  await simulated(p, 'background');
  await expect(reply(p)).toHaveCount(0);
  await simulated(p, 'foreground');
  await say(p, 'Yes');
  await expect(reply(p)).toContainText('didn’t catch');
  await nav(p, 'Lists');
  await expect(p.getByRole('checkbox', { name: /Raisins/ })).toHaveCount(0);
});
