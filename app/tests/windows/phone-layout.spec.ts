import { checkScreen } from './accessibility.ts';
import { printedPage } from '../printed.ts';
import { expect, button, action, household, top } from './fixtures.ts';
import { test, offerPairing, pair } from './phones.ts';

test.use({ hasTouch: true, viewport: { width: 320, height: 640 } });

test('paired setup, shopping and cookbook review stay accessible on a narrow phone', async ({
  calendar,
  phone,
}) => {
  test.setTimeout(120000);
  async function checkPhone(name: string) {
    await checkScreen(phone, name);
    const overflow = await phone.evaluate(() => {
      const root = document.documentElement;
      return root.scrollWidth - root.clientWidth;
    });
    expect.soft(overflow, name).toBe(0);
  }

  const wall = calendar.page;
  await household(wall);
  await wall.setViewportSize({ width: 960, height: 540 });
  const address = await offerPairing(wall);
  await checkScreen(wall, 'Pairing invitation');
  await pair(wall, phone, address, true);
  await expect(action(wall, 'Allow setup on Kitchen phone')).toBeVisible();
  await checkScreen(wall, 'Approved devices');
  await action(wall, 'Allow setup on Kitchen phone').click();
  await action(wall, 'Allow for 10 minutes').click();
  await action(wall, 'Close').click();
  await action(wall, 'Close').click();
  await expect(top(wall)).toHaveCount(0);

  await button(phone, 'Household setup').click();
  await checkPhone('Setup checklist');
  await button(phone, 'People and display').click();
  await phone.getByText('Display preferences').click();
  await checkPhone('People and display');
  await button(phone, 'Cancel').click();
  await button(phone, 'Shopping').click();
  await phone.getByLabel('Grocery item').fill('Extra-virgin olive oil');
  await phone.getByLabel('Quantity', { exact: true }).fill('1 1/2 tbsp');
  await button(phone, 'Add item').click();
  await expect(phone.getByRole('status')).toHaveText('Synced');
  await checkPhone('Shopping');
  await button(phone, 'Edit Extra-virgin olive oil').click();
  await checkPhone('Change amount');
  await button(phone, 'Cancel').click();
  await button(phone, 'My day').click();
  await phone.getByLabel('Chores for').selectOption({ label: 'Devon' });
  await expect(phone.getByText('No chores due today.')).toBeVisible();
  await checkPhone('My day');
  await button(phone, 'Add chore').click();
  await phone.getByLabel('Chore', { exact: true }).fill('Bring in the mail');
  await phone.getByLabel('Repeat').selectOption('wholeWeek');
  await checkPhone('Assign a whole-week chore');
  await button(phone, 'Cancel').click();
  await button(phone, 'Photos').click();
  await phone.getByLabel('Choose cookbook pages').setInputFiles(await printedPage(phone));
  await button(phone, 'Read printed text').waitFor();
  await phone.getByText('Food types, rating & notes').click();
  await checkPhone('Cookbook details');
  await phone.getByText('Use my own transcription').click();
  await button(phone, 'Paste text for review').click();
  await phone.getByLabel('Recognized text').fill('Ingredients\n11/2 cups flour');
  await button(phone, 'Enlarge page').click();
  await expect(button(phone, 'Check 11/2 cups flour')).toBeVisible();
  await checkPhone('Review a printed amount');
});
