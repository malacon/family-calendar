import test from 'node:test';
import assert from 'node:assert/strict';
import { blankCalendar, demoCalendar } from '../../src/domain/seed.ts';
import { parseSpeech, propose, confirmed, commitVoice } from '../../src/domain/voice.ts';
const today = '2027-12-31';

test('read commands use the household day and include unpinned unfinished work', () => {
  const data = demoCalendar(today);
  const run = (words: string) => propose(data, today, parseSpeech(words));
  assert.deepEqual(run('Show tomorrow.'), { kind: 'calendar', mode: 'Agenda', day: '2028-01-01' });
  assert.deepEqual(run('Show this week!'), { kind: 'calendar', mode: 'Week', day: today });
  const meal = run('What’s for dinner tonight?');
  assert.ok(meal.kind === 'answer');
  assert.match(meal.text, /Lemon chicken & potatoes/i);
  assert.match(meal.text, /6:30/);
  const chores = run('What chores are left today?');
  assert.ok(chores.kind === 'answer');
  assert.match(chores.text, /Practice piano/);
  assert.doesNotMatch(chores.text, /Pay water bill/);
  data.meals = [];
  assert.match(JSON.stringify(run("What's for dinner?")), /no dinner/i);
});
test('only one clear request or confirmation is allowed', () => {
  for (const text of [
    '',
    'you',
    'Thank you.',
    'Show tomorrow. Show tomorrow.',
    'Yes. Delete it.',
    'Add milk to groceries and close the app',
    'Add eggs. Add flour to groceries.',
    'Add milk to groceries add milk to groceries',
    '[Music]',
    'Turn on the lights.',
  ])
    assert.equal(parseSpeech(text).kind, 'unknown');
  for (const text of ['Yes, confirm.', 'CONFIRM!', 'Yes.']) assert.equal(confirmed(text), true);
  for (const text of ['Not yes', 'Cancel.', 'Yes, no', 'you', 'confirm that', 'yes yes yes'])
    assert.equal(confirmed(text), false);
});
test('a purchase uses the stable list identity and rechecks current items at confirmation', () => {
  const data = blankCalendar('The pines', ['Jess']);
  const list = data.lists[0];
  list.name = 'Market';
  const request = propose(data, today, parseSpeech('Put milk on the shopping list.'));
  assert.ok(request.kind === 'purchase');
  assert.match(request.text, /Milk.*Market/);
  assert.equal(list.items.length, 0);
  assert.throws(() => commitVoice(data, '2028-01-01', request));
  assert.equal(list.items.length, 0);
  commitVoice(data, today, request);
  assert.equal(list.items[0].title, 'Milk');
  assert.throws(() => commitVoice(data, today, request));
  const again = propose(data, today, parseSpeech('Add milk to groceries.'));
  assert.equal(again.kind, 'answer');
  assert.equal(list.items.length, 1);
  list.items[0].done = true;
  list.items[0].quantity = '1 gal';
  const reuse = propose(data, today, parseSpeech('Add milk to groceries.'));
  assert.ok(reuse.kind === 'purchase');
  commitVoice(data, today, reuse);
  assert.equal(list.items.length, 1);
  assert.equal(list.items[0].done, false);
  assert.equal(list.items[0].quantity, '1 gal');
});
test('ambiguous or stale chores cannot be completed and repeating never toggles a completion', () => {
  const d = blankCalendar('Example', ['Pat', 'Jo']);
  const make = (name: string, i: number) => ({
    title: name,
    id: 'test' + i,
    personId: d.members[i].id,
    doneOn: null,
    repeat: 'daily' as const,
    start: today,
    pinned: true,
  });
  d.chores = [make('Feed the fish', 0)];
  const request = () => propose(d, today, parseSpeech('Mark feed the fish complete.'));
  const first = request();
  assert.ok(first.kind === 'chore');
  d.chores.push(make('Feed the fish', 1));
  assert.equal(request().kind, 'answer');
  assert.throws(() => commitVoice(d, today, first));
  assert.ok(d.chores.every((c) => !c.doneOn));
  d.chores.pop();
  d.chores[0].personId = d.members[1].id;
  assert.throws(() => commitVoice(d, today, first));
  const current = request();
  assert.ok(current.kind === 'chore');
  commitVoice(d, today, current);
  assert.equal(request().kind, 'answer');
  assert.throws(() => commitVoice(d, today, current));
  assert.equal(d.chores[0].doneOn, today);
});
