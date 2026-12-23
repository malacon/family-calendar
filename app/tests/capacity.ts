import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { copyFile, mkdir, readFile, readdir, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { addDays, dateKey, weekStart } from '../src/domain/dates.ts';
import { blankCalendar } from '../src/domain/seed.ts';
import {
  maxPhotos,
  maxRecipePages,
  parseCalendar,
  pictureKeys,
  validated,
} from '../src/domain/model.ts';
import { clearTestFolder, launchNative, testFolder } from './native.ts';
import { action, button, field, nav, top } from './windows/fixtures.ts';

// Use two independently initialized profiles to exercise a large handoff.
// No personal photos, existing calendar files or network access are needed.
const from = await testFolder();
const to = await testFolder();
const day = dateKey();
const started = Date.now();
const log = (event: string) => console.log(Math.round((Date.now() - started) / 100) / 10 + 's', event);
const sha = (bytes: Buffer) => createHash('sha256').update(bytes).digest('hex');

async function seed() {
  const d = blankCalendar(
    'Capacity test',
    Array.from({ length: 12 }, (_, i) => 'Person ' + (i + 1)),
  );
  const folder = path.join(from, 'Data', 'Pictures');
  await mkdir(folder, { recursive: true });
  const samples = await Promise.all(
    ['forest', 'lake', 'peaks', 'pizza'].map((name) => readFile('assets/' + name + '.jpg')),
  );
  for (let i = 0; i < maxPhotos + maxRecipePages; i++) {
    const original = samples[i % samples.length];
    // A numbered JPEG comment creates distinct, decodable file fixtures.
    // Everything after the marker is the original packaged sample.
    const comment = Buffer.from([0xff, 0xfe, 0, 4, i >> 8, i & 255]);
    const jpeg = Buffer.concat([original.subarray(0, 2), comment, original.subarray(2)]);
    const id = sha(jpeg);
    await writeFile(path.join(folder, id + '.jpg'), jpeg);
    if (i < maxPhotos) d.photos.push({ id, caption: 'Photo ' + (i + 1) });
    else
      d.recipes.push({
        id: 'recipe-' + i,
        name: 'Recipe ' + (i - maxPhotos + 1),
        image: null,
        scan: id,
        book: 'Family book',
        page: String(i + 1),
        servings: 4,
        minutes: 35,
        ingredients: ['Sage', 'Pasta'],
        directions: 'Sample directions',
      });
  }
  d.preferences.showSamples = false;
  for (let i = 0; i < 4500; i++) {
    d.events.push({
      id: 'event-' + i,
      title: 'Appointment ' + i,
      day: addDays(day, i % 1701),
      time: '18:00',
      personId: i % 4 === 0 ? null : d.members[i % d.members.length].id,
      end: '18:45',
      lastDay: null,
      location: 'Community center',
      notes: 'Local calendar capacity check',
      repeat: 'once',
      until: null,
      skip: [],
    });
  }
  d.chores.push({
    id: 'plants',
    title: 'Water the plants',
    personId: d.members[0].id,
    start: day,
    doneOn: null,
    repeat: 'daily',
    pinned: true,
  });
  d.chores.push({
    id: 'feed-cat',
    title: 'Feed the cat',
    personId: d.members[7].id,
    start: weekStart(day, d.preferences.weekStart),
    doneOn: day,
    repeat: 'wholeWeek',
    pinned: false,
  });
  const data = validated(d);
  assert.equal(pictureKeys(data).length, maxPhotos + maxRecipePages);
  const file = path.join(from, 'Data', 'family.json');
  await writeFile(file, JSON.stringify(data));
  return file;
}

let app: Awaited<ReturnType<typeof launchNative>> | undefined;
try {
  const original = await seed();
  log('Created 4,500 events, 12 people and ' + (maxPhotos + maxRecipePages) + ' attachments');
  app = await launchNative(from);
  const p = app.page;
  p.setDefaultTimeout(60000);
  await p.getByRole('navigation').waitFor();
  log('Opened household');
  await button(p, 'Settings').click();
  await top(p)
    .getByRole('button', { name: /Earlier on this PC/ })
    .click();
  await field(p, 'Search all events').fill('Appointment 4499');
  await top(p).getByText('Appointment 4499', { exact: true }).waitFor();
  await action(p, 'Close').click();
  await action(p, 'Close').click();
  log('Found the last archived appointment');
  const saveStart = Date.now();
  await p.getByRole('checkbox', { name: /Water the plants/ }).check();
  await p.locator('.home-chores').getByText('1 of 1 done').waitFor();
  const before = parseCalendar(await readFile(original, 'utf8'));
  assert.equal(before.chores[0].doneOn, day);
  assert.equal(before.chores[1].repeat, 'wholeWeek');
  assert.equal(new Set(before.members.map((person) => person.color)).size, 12);
  assert.equal(before.events.length, 4500);
  log('Saved and reread the chore in ' + (Date.now() - saveStart) + ' ms');
  await button(p, 'Settings').click();
  await top(p).getByText('Backup & recovery').click();
  await action(p, 'Save backup').click();
  await top(p).getByText('Backup saved.').waitFor();
  const backup = path.join(from, 'transfer.familycalendar');
  log('Exported ' + (await stat(backup)).size + ' bytes');
  assert.deepEqual(app.errors, []);
  await app.close();
  app = undefined;
  await copyFile(backup, path.join(to, 'transfer.familycalendar'));
  app = await launchNative(to);
  const q = app.page;
  q.setDefaultTimeout(60000);
  await button(q, 'Settings').click();
  await action(q, 'Use my household').click();
  await action(q, 'Restore a household backup').click();
  await top(q)
    .getByText(/4[,.]?500 events/)
    .waitFor();
  await action(q, 'Restore').click();
  await q.locator('.home-heading').getByText('Capacity test').waitFor();
  log('Imported into the new Windows profile');
  const after = parseCalendar(await readFile(path.join(to, 'Data', 'family.json'), 'utf8'));
  assert.deepEqual(after, before);
  const pictures = path.join(to, 'Data', 'Pictures');
  assert.equal((await readdir(pictures)).length, maxPhotos + maxRecipePages);
  for (const key of pictureKeys(after))
    assert.equal(sha(await readFile(path.join(pictures, key + '.jpg'))), key);
  log('Verified the complete calendar and every image against its original content');
  await nav(q, 'Photos');
  await action(q, 'Pause slideshow').click();
  await action(q, 'Previous photo').click();
  const last = top(q).getByText('Photo ' + maxPhotos, { exact: true });
  await last.waitFor();
  await top(q)
    .locator('.slide')
    .evaluate((img) => (img as HTMLImageElement).decode());
  await action(q, 'Manage album').click();
  assert.ok(await action(q, 'Add photos').isDisabled());
  await action(q, 'Close').click();
  await nav(q, 'Meals');
  await button(q, 'Cookbooks').click();
  await field(q, 'Search recipes').fill('Recipe ' + maxRecipePages);
  await top(q)
    .getByText('Recipe ' + maxRecipePages, { exact: true })
    .click();
  await action(q, 'View page').click();
  await top(q)
    .locator('img')
    .evaluate((img) => (img as HTMLImageElement).decode());
  assert.deepEqual(app.errors, []);
  log('Opened the last photo and the last cookbook page. Capacity check passed.');
} finally {
  await app?.close();
  await clearTestFolder(from);
  await clearTestFolder(to);
}
