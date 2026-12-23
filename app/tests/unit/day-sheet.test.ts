import test from 'node:test';
import assert from 'node:assert/strict';
import { blankCalendar } from '../../src/domain/seed.ts';
import { newId, validated, type Dashboard } from '../../src/domain/model.ts';
import {
  dayInZone,
  projectPlan,
  localDay,
  syncDay,
  receiveChecks,
  type DayStore,
  type Check,
  type DailyLink,
} from '../../src/domain/day-sheet.ts';

const today = '2026-12-23';
function household() {
  const d = blankCalendar('Not for publication', ['Alex', 'Evan']);
  const member = d.members[0].id;
  d.chores = [
    {
      id: 'private-id',
      title: 'Feed the fish',
      personId: member,
      repeat: 'daily',
      start: today,
      doneOn: null,
      pinned: false,
    },
    {
      id: 'gate',
      title: 'Fix the gate',
      personId: member,
      repeat: 'once',
      start: today,
      doneOn: null,
      pinned: true,
    },
    {
      id: 'evan',
      title: 'Other person',
      personId: d.members[1].id,
      repeat: 'daily',
      start: today,
      doneOn: null,
      pinned: true,
    },
  ];
  d.meals = [
    {
      day: today,
      slot: 'Dinner',
      time: '18:00',
      recipeId: null,
      title: 'Soup',
      sides: [{ recipeId: null, title: 'Biscuits' }],
    },
  ];
  d.lists[0].items.push({ id: 'milk', title: 'Milk', quantity: '', group: '', done: false });
  const link: DailyLink = { sheet: 'fictitious', member, meals: false };
  return { d, link };
}

test('publishing a personal week discloses only that assignment and the meal names explicitly allowed', async () => {
  const { d, link } = household();
  const plan = await projectPlan(d, link, today, 'America/Chicago');
  assert.equal(plan.days.length, 7);
  assert.equal(plan.days[6].day, '2026-12-29');
  assert.deepEqual(
    plan.days[0].chores.map((c) => c.title),
    ['Feed the fish', 'Fix the gate'],
  );
  assert.doesNotMatch(
    JSON.stringify(plan),
    /Milk|Other person|Evan|Alex|Soup|private-id|Not for publication/,
  );
  assert.ok(!JSON.stringify(plan).includes(link.member));
  const withMeals = await projectPlan(d, { ...link, meals: true }, today, 'America/Chicago');
  assert.equal(withMeals.days[0].meals[0].title, 'Soup + Biscuits');
  assert.equal(dayInZone(plan.zone, new Date('2026-12-24T01:00:00Z')), today);
  assert.equal(localDay({ plan, changes: [] }, '2026-12-30'), undefined);
  await assert.rejects(projectPlan(d, { ...link, member: 'missing' }, today), /member/);
});
async function sample() {
  const { d, link } = household();
  let current = JSON.stringify(await projectPlan(d, link, today));
  const rows = [['Family Calendar chores 1']];
  const store: DayStore = {
    async read() {
      return { plan: current, rows: structuredClone(rows) };
    },
    async append(values) {
      rows.push(...values);
    },
  };
  const publish = async (data: Dashboard) => {
    current = JSON.stringify(await projectPlan(data, link, today));
  };
  return { d, link, rows, store, publish };
}

test('phones exchange checkmarks while Windows sleeps and an acknowledged check never replays an undo', async () => {
  const { d, link, rows, store, publish } = await sample();
  const a = await syncDay(store, []);
  const b = await syncDay(store, []);
  const done: Check = { id: newId(), day: today, task: a.plan.days[0].chores[0].task, done: true };
  const once = { ...done, id: newId(), task: b.plan.days[0].chores[1].task };
  await assert.rejects(
    syncDay(
      {
        ...store,
        async append(values) {
          await store.append(values);
          throw Error('lost reply');
        },
      },
      [done],
      a.mark,
    ),
    /lost reply/,
  );
  const both = await syncDay(store, [once], b.mark);
  assert.deepEqual(
    localDay(both, today)!.chores.map((c) => c.done),
    [true, true],
  );
  const tomorrow = localDay(both, '2026-12-24')!;
  assert.deepEqual(
    tomorrow.chores.map((c) => [c.title, c.done]),
    [['Feed the fish', false]],
  );
  const retry = await syncDay(store, [done], a.mark);
  assert.equal(rows.length, 3);
  assert.deepEqual(localDay(retry, today), localDay(both, today));
  await receiveChecks(d, link, today, await store.read());
  assert.deepEqual(
    d.chores.map((c) => c.doneOn),
    [today, today, null],
  );
  d.chores[0].doneOn = null;
  await publish(d);
  const fresh = await syncDay(store, [], retry.mark);
  assert.equal(localDay(fresh, today)!.chores[0].done, false);
  rows.push(rows[1]); // same change arrived again after Windows restored the chore
  const restart = validated(structuredClone(d));
  await receiveChecks(restart, link, today, await store.read());
  assert.equal(restart.chores[0].doneOn, null);
  const undo = { ...once, id: newId(), done: false };
  await syncDay(store, [undo], fresh.mark);
  await receiveChecks(restart, link, today, await store.read());
  assert.equal(restart.chores[1].doneOn, null);
});

test('a personal sheet cannot assign, rename, backdate or check off someone else’s chore', async () => {
  const { d, link, store, rows } = await sample();
  const synced = await syncDay(store, []);
  const other = await projectPlan(d, { ...link, member: d.members[1].id }, today);
  const edited = structuredClone(synced.plan);
  edited.days[0].chores[0].title = 'Malicious rename';
  for (const [task, day] of [
    [other.days[0].chores[0].task, today],
    [synced.plan.days[0].chores[0].task, today],
    [synced.plan.days[0].chores[1].task, '2026-12-24'],
    [synced.plan.days[0].chores[1].task, '2026-12-22'],
  ])
    rows.push([JSON.stringify({ id: newId(), task, day, done: true })]);
  d.chores[0].title = 'Replace water';
  await receiveChecks(d, link, today, { plan: JSON.stringify(edited), rows });
  assert.deepEqual(
    d.chores.map((c) => c.title),
    ['Replace water', 'Fix the gate', 'Other person'],
  );
  assert.ok(d.chores.every((c) => c.doneOn === null));
  const previous = structuredClone(d);
  rows[1][0] = rows[1][0].replace('true', 'false');
  await assert.rejects(receiveChecks(d, link, today, await store.read()), /Earlier/);
  assert.deepEqual(d, previous);
  await assert.rejects(syncDay(store, [], { rows: 2, digest: 'a'.repeat(64) }), /Earlier/);
});
