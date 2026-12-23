import { readFile, readdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import {
  test,
  expect,
  household,
  button,
  field,
  action,
  top,
  nav,
  setting,
  section,
} from './fixtures.ts';
import { test as phoneTest, offerPairing, openIcon, pair } from './phones.ts';
import { printedPage, sidewaysPage } from '../printed.ts';
import { install, chatGPT, codexResponse, signInCheck } from '../reader-client.ts';
import type { Page } from '@playwright/test';

const recipe =
  'Summer Soup\nServes 4\nIngredients\n2 cups milk\n1 cup carrots\nDirections\nWarm the milk.';
const response = codexResponse(recipe);
const claude = JSON.stringify({
  loggedIn: true,
  authMethod: 'claude.ai',
  apiProvider: 'firstParty',
  subscriptionType: 'pro',
  email: 'private@example.com',
});
const secondPage = 'Ingredients\n½ tsp salt\nDirections\nStir for 2 minutes.';
const claudeResponse = [
  { type: 'system', subtype: 'init', tools: [] },
  { type: 'assistant', message: { role: 'assistant', content: [{ type: 'text', text: secondPage }] } },
  { type: 'result', subtype: 'success', is_error: false, stop_reason: 'end_turn', result: secondPage },
]
  .map((event) => JSON.stringify(event))
  .join('\n');

async function readerSettings(p: Page) {
  await button(p, 'Settings').click();
  await setting(p, 'Cookbook reader');
  return field(p, 'Online reader');
}

async function addPage(p: Page) {
  await nav(p, 'Meals');
  await button(p, 'Cookbooks').click();
  await action(p, 'Choose scan or photo').click();
  await field(p, 'Cookbook page').setInputFiles(await printedPage(p));
}

phoneTest(
  'a photo saved from a linked Home Screen icon waits for the cook to send it on Windows',
  async ({ calendar, folder, phone, guest: icon }) => {
    const wall = calendar.page;
    await household(wall);
    install(folder, 'codex');
    await writeFile(path.join(folder, 'codex-status'), chatGPT);
    await writeFile(path.join(folder, 'codex-reply'), response);
    await (await readerSettings(wall)).selectOption('openai');
    await action(wall, 'Save reader').click();
    await action(wall, 'Close').click();
    const address = await offerPairing(wall);
    await pair(wall, phone, address, true);
    await expect(phone.getByRole('status')).toHaveText('Synced');
    await openIcon(phone, icon);
    await action(wall, 'Close').click();
    await action(wall, 'Close').click();
    await button(icon, 'Photos').click();
    await icon.getByLabel('Choose cookbook pages').setInputFiles(await printedPage(icon));
    await icon.getByLabel('Recipe name').fill('Soup from the phone');
    await button(icon, 'Save to Cookbooks').click();
    await expect(icon.getByText('Saved to Cookbooks')).toBeVisible({ timeout: 20000 });
    await nav(wall, 'Meals');
    await button(wall, 'Cookbooks').click();
    await top(wall).locator('.recipe-link').filter({ hasText: 'Soup from the phone' }).click();
    await action(wall, 'Edit').click();
    await action(wall, 'Read with ChatGPT').click();
    expect(await readdir(folder)).not.toContain('codex-request');
    await action(wall, 'Send to OpenAI').click();
    await expect(field(wall, 'Recognized text')).toHaveValue(recipe);
    await action(wall, 'Cancel').click();
    await expect(field(wall, 'Recipe name')).toHaveValue('Soup from the phone');
  },
);

phoneTest(
  'a phone that can add recipes reads a page with the display’s ChatGPT after confirming it, then reviews the amounts',
  async ({ calendar, folder, phone }) => {
    const wall = calendar.page;
    await phone.setViewportSize({ width: 320, height: 670 });
    await household(wall);
    install(folder, 'codex');
    await writeFile(path.join(folder, 'codex-status'), chatGPT);
    await writeFile(path.join(folder, 'codex-reply'), response);
    const address = await offerPairing(wall);
    await pair(wall, phone, address, true);
    await action(wall, 'Close').click();
    await button(phone, 'Photos').click();
    await phone.getByLabel('Choose cookbook pages').setInputFiles(await printedPage(phone));
    await expect(button(phone, 'Read with local AI')).toBeVisible();
    await expect(button(phone, 'Read with ChatGPT')).toHaveCount(0);
    await setting(wall, 'Cookbook reader');
    await field(wall, 'Online reader').selectOption('openai');
    await action(wall, 'Save reader').click();
    await setting(wall, 'Paired devices');
    await action(wall, 'Permissions for Kitchen phone').click();
    await expect(top(wall)).toContainText('ChatGPT subscription on this PC');
    await action(wall, 'Cancel').click();
    await action(wall, 'Close').click();
    await action(wall, 'Close').click();
    const read = button(phone, 'Read with ChatGPT');
    await read.click();
    await expect(phone.getByRole('heading', { name: 'Send this page to OpenAI?' })).toBeVisible();
    expect(await phone.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
    await button(phone, 'Cancel').click();
    await expect(read).toBeVisible();
    expect(await readdir(folder)).not.toContain('codex-request');
    await read.click();
    await button(phone, 'Send to OpenAI').click();
    const draft = phone.getByLabel('Recognized text');
    await expect(draft).toHaveValue(recipe, { timeout: 20000 });
    const page = await readFile(path.join(folder, 'codex-page'));
    expect(page.includes('Private test camera note')).toBe(false);
    await expect(button(phone, 'Use corrected text')).toBeDisabled();
    await phone.getByLabel('I checked the amounts and directions against this page').check();
    await button(phone, 'Use corrected text').click();
    await expect(phone.getByLabel('Recipe name')).toHaveValue('Summer Soup');
    await button(phone, 'Save to Cookbooks').click();
    await expect(phone.getByText('Saved to Cookbooks')).toBeVisible({ timeout: 20000 });
    expect(await phone.evaluate(() => JSON.stringify(localStorage))).not.toMatch(/openai|Summer Soup/);
    await nav(wall, 'Meals');
    await button(wall, 'Cookbooks').click();
    await expect(top(wall).locator('.recipe-link').filter({ hasText: 'Summer Soup' })).toHaveCount(1);
  },
);

phoneTest(
  'a phone cannot send a page without photo access, a matching reader or a verified subscription',
  async ({ calendar, folder, phone }) => {
    const wall = calendar.page;
    await household(wall);
    install(folder, 'codex');
    const signIn = path.join(folder, 'codex-status');
    await writeFile(signIn, chatGPT);
    await writeFile(path.join(folder, 'codex-reply'), response);
    await (await readerSettings(wall)).selectOption('openai');
    await action(wall, 'Save reader').click();
    await action(wall, 'Close').click();
    const address = await offerPairing(wall);
    await pair(wall, phone, address, true);
    await button(phone, 'Photos').click();
    const file = await printedPage(phone);
    await phone.getByLabel('Choose cookbook pages').setInputFiles(file);
    // Speak the private protocol directly, as a modified browser could.
    const ask = (provider: string) =>
      phone.evaluate(async (provider) => {
        const canvas = document.createElement('canvas');
        canvas.width = canvas.height = 40;
        const content = canvas.toDataURL('image/jpeg').split(',')[1];
        const token = localStorage.getItem('family-calendar.browser');
        const transfer = crypto.randomUUID();
        const send = async (body: object) =>
          (
            await fetch('/exchange', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ token, transfer, ...body }),
            })
          ).json();
        await send({ action: 'chunk', page: 0, sequence: 0, content });
        for (;;) {
          const { status } = await send({ action: 'readPage', provider });
          if (status !== 'reading') return status as string;
          await new Promise((resolve) => setTimeout(resolve, 150));
        }
      }, provider);
    expect(await ask('claude')).toBe('readerChanged');
    expect(await ask('other')).toBe('invalid');
    await writeFile(signIn, 'Logged in using an API key - sk-private');
    await button(phone, 'Read with ChatGPT').click();
    await button(phone, 'Send to OpenAI').click();
    await expect(phone.getByRole('alert')).toContainText('No page was sent', { timeout: 20000 });
    await writeFile(signIn, chatGPT);
    await action(wall, 'Permissions for Kitchen phone').click();
    await field(wall, 'Allow recipe and album photos').uncheck();
    await action(wall, 'Save permissions').click();
    expect(await ask('openai')).toBe('forbidden');
    await expect(button(phone, 'Photos')).toHaveCount(0);
    expect(await readdir(folder)).not.toContain('codex-request');
  },
);

test('Windows rejects an unconfirmed page, the wrong provider and a disabled reader', async ({
  calendar,
  folder,
}) => {
  const p = calendar.page;
  install(folder, 'codex');
  install(folder, 'claude');
  await writeFile(path.join(folder, 'codex-status'), chatGPT);
  await writeFile(path.join(folder, 'claude-status'), claude);
  const send = (provider: string, value: boolean) =>
    p.evaluate(
      ({ provider, value }) => {
        const bridge = (window as any).chrome.webview;
        const id = 998201;
        const canvas = document.createElement('canvas');
        const content = canvas.toDataURL('image/jpeg').split(',')[1];
        return new Promise<string>((resolve) => {
          function receive({ data }: MessageEvent) {
            if (data.id !== id) return;
            bridge.removeEventListener('message', receive);
            resolve(data.error);
          }
          bridge.addEventListener('message', receive);
          bridge.postMessage({
            id,
            action: 'readOnline',
            key: crypto.randomUUID(),
            content,
            provider,
            value,
          });
        });
      },
      { provider, value },
    );
  expect(await send('openai', true)).toMatch(/confirm this page/);
  await household(p);
  expect(await send('openai', true)).toMatch(/confirm this page/);
  await (await readerSettings(p)).selectOption('openai');
  await action(p, 'Save reader').click();
  await expect(top(p)).toHaveAccessibleName('Settings');
  expect(await send('openai', false)).toMatch(/confirm this page/);
  expect(await send('claude', true)).toMatch(/confirm this page/);
  expect(await send('other', true)).toMatch(/confirm this page/);
  await setting(p, 'Administrator PIN');
  await field(p, 'New PIN').fill('3505');
  await field(p, 'Confirm PIN').fill('3505');
  await action(p, 'Save PIN').click();
  await addPage(p);
  await action(p, 'Read with ChatGPT').click();
  await expect(field(p, 'Administrator PIN')).toBeVisible();
  await action(p, 'Cancel').click();
  await action(p, 'Reader settings').click();
  await expect(field(p, 'Administrator PIN')).toBeVisible();
  await action(p, 'Cancel').click();
  await action(p, 'Read with ChatGPT').click();
  await field(p, 'Administrator PIN').fill('3505');
  await action(p, 'Unlock').click();
  await expect(action(p, 'Send to OpenAI')).toBeEnabled();
  await action(p, 'Cancel').click();
  expect((await readdir(folder)).filter((file) => file.endsWith('-request'))).toEqual([]);
});

test('a canceled reading releases its temporary page and incomplete replies never fill a recipe', async ({
  calendar,
  folder,
}) => {
  const p = calendar.page;
  await household(p);
  install(folder, 'codex');
  const reply = path.join(folder, 'codex-reply');
  await writeFile(path.join(folder, 'codex-status'), chatGPT);
  await writeFile(reply, 'WAIT');
  await (await readerSettings(p)).selectOption('openai');
  await action(p, 'Save reader').click();
  await action(p, 'Close').click();
  await addPage(p);
  await field(p, 'Recipe name').fill('Keep me');
  const read = async () => {
    await action(p, 'Read with ChatGPT').click();
    await action(p, 'Send to OpenAI').click();
  };
  await read();
  await expect.poll(() => readdir(folder)).toContain('codex-working');
  const temporary = await readFile(path.join(folder, 'codex-working'), 'utf8');
  expect(await readdir(temporary)).toEqual(['page.jpg']);
  await action(p, 'Cancel').click();
  await expect.poll(() => readdir(temporary).catch(() => [])).toEqual([]);
  await expect(field(p, 'Recipe name')).toHaveValue('Keep me');
  for (const partial of [
    response.split('\n').slice(0, -1).join('\n'),
    response.replace('final_answer', 'commentary'),
  ]) {
    await writeFile(reply, partial);
    await read();
    await expect(top(p).getByRole('status')).toContainText('online reader couldn’t finish');
    await expect(field(p, 'Recognized text')).toHaveValue('');
    await action(p, 'Cancel').click();
  }
  await writeFile(reply, response);
  await read();
  await expect(field(p, 'Recognized text')).toHaveValue(recipe);
  await action(p, 'Cancel').click();
  await expect(field(p, 'Recipe name')).toHaveValue('Keep me');
});

test('a changed sign-in holds the page back and the cook can switch readers without leaving the draft', async ({
  calendar,
  folder,
}) => {
  const p = calendar.page;
  await household(p);
  install(folder, 'codex');
  install(folder, 'claude');
  await writeFile(path.join(folder, 'codex-status'), chatGPT);
  await writeFile(path.join(folder, 'claude-status'), claude);
  await (await readerSettings(p)).selectOption('openai');
  await action(p, 'Save reader').click();
  await action(p, 'Close').click();
  await addPage(p);
  await field(p, 'Recipe name').fill('This draft stays');
  await action(p, 'Read with ChatGPT').click();
  await writeFile(path.join(folder, 'codex-status'), 'Logged in using an API key - sk-private');
  await action(p, 'Send to OpenAI').click();
  await expect(top(p).getByRole('status')).toContainText('No page was sent', signInCheck);
  expect(await readdir(folder)).not.toContain('codex-request');
  await action(p, 'Cancel').click();
  await action(p, 'Reader settings').click();
  await field(p, 'Online reader').selectOption('claude');
  await action(p, 'Save reader').click();
  await expect(action(p, 'Read with Claude')).toBeVisible();
  await expect(field(p, 'Recipe name')).toHaveValue('This draft stays');
  await writeFile(
    path.join(folder, 'claude-reply'),
    JSON.stringify({
      type: 'result',
      subtype: 'success',
      stop_reason: 'max_tokens',
      is_error: false,
      result: 'Incomplete soup',
    }),
  );
  await action(p, 'Read with Claude').click();
  await action(p, 'Send to Anthropic').click();
  await expect(top(p).getByRole('status')).toContainText('online reader couldn’t finish');
  await expect(field(p, 'Recognized text')).toHaveValue('');
  await expect(field(p, 'Recognized text')).toBeEditable();
  await action(p, 'Cancel').click();
  await expect(field(p, 'Recipe name')).toHaveValue('This draft stays');
  await expect(action(p, 'Read printed text')).toBeEnabled();
  await expect(action(p, 'Read with local AI')).toBeEnabled();
});

test('a cook can set up ChatGPT from a page, cancel before sharing and review a corrected draft', async ({
  calendar,
  folder,
}) => {
  const p = calendar.page;
  await household(p);
  install(folder, 'codex');
  await writeFile(path.join(folder, 'codex-status'), chatGPT);
  await writeFile(path.join(folder, 'codex-reply'), response);
  await addPage(p);
  await field(p, 'Personal notes').fill('Private family detail');
  await action(p, 'Set up online reading').click();
  await field(p, 'Online reader').selectOption('openai');
  await action(p, 'Save reader').click();
  await action(p, 'Read with ChatGPT').click();
  await expect(top(p)).toHaveAccessibleName('Send this page to OpenAI?');
  await expect(top(p).getByRole('img')).toBeVisible();
  await action(p, 'Cancel').click();
  expect(await readdir(folder)).not.toContain('codex-request');
  await action(p, 'Read with ChatGPT').click();
  await action(p, 'Send to OpenAI').click();
  const text = field(p, 'Recognized text');
  await expect(text).toHaveValue(recipe);
  const sent = await readFile(path.join(folder, 'codex-request'), 'utf8');
  expect(sent).not.toMatch(/Private family detail|cookbook\.png|Our household/);
  expect(sent).toContain('[?]');
  const page = await readFile(path.join(folder, 'codex-page'));
  expect(page.subarray(0, 3)).toEqual(Buffer.from([0xff, 0xd8, 0xff]));
  await expect(action(p, 'Use corrected text')).toBeDisabled();
  const verified = field(p, 'I checked the amounts and directions against this page');
  await verified.check();
  await text.fill(recipe.replace('2 cups', '1½ cups'));
  await expect(verified).not.toBeChecked();
  await verified.check();
  await action(p, 'Use corrected text').click();
  await expect(field(p, 'Recipe name')).toHaveValue('Summer Soup');
  await expect(field(p, 'Servings')).toHaveValue('4');
  await expect(field(p, 'Ingredients (one per line)')).toHaveValue('1½ cups milk\n1 cup carrots');
  await expect(field(p, 'Personal notes')).toHaveValue('Private family detail');
  await action(p, 'Save recipe').click();
  await expect(top(p)).toHaveAccessibleName('Summer Soup');
  await expect(top(p)).toContainText('1½ cups milk');
});

test('online reading starts off for the household and setup explains a missing client', async ({
  calendar,
}) => {
  const p = calendar.page;
  await button(p, 'Settings').click();
  await expect(section(p, 'Household')).toBeVisible();
  await expect(section(p, 'Connections')).toHaveCount(0);
  await action(p, 'Close').click();
  await household(p);
  const reader = await readerSettings(p);
  await expect(reader).toHaveValue('off');
  await reader.selectOption('openai');
  await expect(top(p).getByRole('status')).toContainText('Install Codex CLI');
  await expect(action(p, 'Open Codex CLI guide')).toBeVisible();
  await expect(action(p, 'Save reader')).toBeDisabled();
  await reader.selectOption('claude');
  await expect(top(p).getByRole('status')).toContainText('Install Claude Code');
  await expect(action(p, 'Open Claude Code guide')).toBeVisible();
  await expect(action(p, 'Save reader')).toBeDisabled();
  await action(p, 'Cancel').click();
  await action(p, 'Close').click();
  await expect(await readerSettings(p)).toHaveValue('off');
});

test('sign-in runs in the official client and checking it never shares a cookbook page', async ({
  calendar,
  folder,
}) => {
  const p = calendar.page;
  await household(p);
  install(folder, 'claude');
  await writeFile(
    path.join(folder, 'claude-status'),
    JSON.stringify({
      loggedIn: true,
      authMethod: 'api_key',
      apiProvider: 'firstParty',
      apiKeySource: 'ANTHROPIC_API_KEY',
    }),
  );
  await writeFile(path.join(folder, 'claude-signed-in'), claude);
  await (await readerSettings(p)).selectOption('claude');
  await expect(top(p).getByRole('status')).toContainText(
    'Sign in with Claude in Claude Code',
    signInCheck,
  );
  await expect(action(p, 'Save reader')).toBeDisabled();
  await action(p, 'Open Claude Code sign-in').click();
  await expect(top(p).getByRole('status')).toContainText('Check again');
  await action(p, 'Check again').click();
  await expect(top(p).getByRole('status')).toContainText('Claude sign-in found', signInCheck);
  await action(p, 'Save reader').click();
  await expect(top(p)).toHaveAccessibleName('Settings');
  expect(await readdir(folder)).not.toContain('claude-request');
});

test('Claude reads just the selected saved page and appends the checked text without changing the recipe yield', async ({
  calendar,
  folder,
}) => {
  let p = calendar.page;
  await household(p);
  install(folder, 'claude');
  await writeFile(path.join(folder, 'claude-status'), claude);
  await writeFile(path.join(folder, 'claude-reply'), claudeResponse);
  await (await readerSettings(p)).selectOption('claude');
  await action(p, 'Save reader').click();
  await action(p, 'Close').click();
  await addPage(p);
  await field(p, 'Recipe name').fill('Soup for two');
  await field(p, 'Servings').fill('2');
  await field(p, 'Ingredients (one per line)').fill('1 cup carrots');
  await action(p, 'Add another page').click();
  await field(p, 'Cookbook page').setInputFiles(await sidewaysPage(p, 'Part two'));
  await expect(top(p)).toContainText('Page 2 of 2');
  await action(p, 'Save recipe').click();
  await expect(top(p)).toHaveAccessibleName('Soup for two');
  p = await calendar.restart();
  await nav(p, 'Meals');
  await button(p, 'Cookbooks').click();
  await top(p).locator('.recipe-link').filter({ hasText: 'Soup for two' }).click();
  await action(p, 'Edit').click();
  await action(p, 'Next page').click();
  await action(p, 'Read with Claude').click();
  await expect(top(p)).toContainText('page 2');
  await action(p, 'Send to Anthropic').click();
  await expect(field(p, 'Recognized text')).toHaveValue(secondPage);
  const request = JSON.parse(await readFile(path.join(folder, 'claude-request'), 'utf8'));
  expect(request.type).toBe('user');
  expect(request.message.role).toBe('user');
  expect(request.message.content).toEqual([
    { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: expect.any(String) } },
    { type: 'text', text: expect.stringContaining('[?]') },
  ]);
  const image = request.message.content[0].source.data;
  expect(Buffer.from(image, 'base64').includes('Private test camera note')).toBe(false);
  const dimensions = await p.evaluate(async (data: string) => {
    const bitmap = await createImageBitmap(
      new Blob([Uint8Array.from(atob(data), (c) => c.charCodeAt(0))]),
    );
    return [bitmap.width, bitmap.height];
  }, image);
  expect(dimensions).toEqual([1725, 2300]);
  await expect(action(p, 'Use corrected text')).toBeDisabled();
  await field(p, 'I checked the amounts and directions against this page').check();
  await action(p, 'Use corrected text').click();
  await expect(field(p, 'Recipe name')).toHaveValue('Soup for two');
  await expect(field(p, 'Servings')).toHaveValue('2');
  await expect(field(p, 'Ingredients (one per line)')).toHaveValue('1 cup carrots\n½ tsp salt');
  await expect(field(p, 'Method & notes')).toHaveValue('Stir for 2 minutes.');
  await action(p, 'Cancel').click();
  await expect(top(p)).not.toContainText('½ tsp salt');
});

test('the display remembers a verified subscription, rejects API billing and can turn reading off', async ({
  calendar,
  folder,
}) => {
  let p = calendar.page;
  await household(p);
  install(folder, 'codex');
  install(folder, 'claude');
  const codexFile = path.join(folder, 'codex-status');
  await writeFile(codexFile, 'Logged in using an API key - sk-secret');
  await writeFile(path.join(folder, 'claude-status'), claude);
  const reader = await readerSettings(p);
  await reader.selectOption('openai');
  await expect(top(p).getByRole('status')).toContainText('Sign in with ChatGPT', signInCheck);
  await expect(top(p)).not.toContainText('sk-secret');
  await expect(action(p, 'Save reader')).toBeDisabled();
  await writeFile(codexFile, chatGPT);
  await action(p, 'Check again').click();
  await expect(top(p).getByRole('status')).toContainText('ChatGPT sign-in found', signInCheck);
  await action(p, 'Save reader').click();
  await expect(top(p)).toHaveAccessibleName('Settings');
  p = await calendar.restart();
  const saved = await readerSettings(p);
  await expect(saved).toHaveValue('openai');
  await saved.selectOption('claude');
  await expect(top(p).getByRole('status')).toContainText('Claude sign-in found', signInCheck);
  await expect(top(p)).not.toContainText('private@example.com');
  await action(p, 'Save reader').click();
  await action(p, 'Close').click();
  const updated = await readerSettings(p);
  await expect(updated).toHaveValue('claude');
  await updated.selectOption('off');
  await action(p, 'Save reader').click();
  await action(p, 'Close').click();
  await expect(await readerSettings(p)).toHaveValue('off');
});
