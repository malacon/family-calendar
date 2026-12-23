import assert from 'node:assert/strict';
import test from 'node:test';
import { grocerySnapshot, reconcile, recordGroceryEdits } from '../../src/domain/grocery-sync.ts';
import { readTrip } from '../../src/companion/protocol.ts';
import type { ListItem } from '../../src/domain/model.ts';

const milk: ListItem = { id: 'milk', title: 'Milk', quantity: '1', group: 'Dairy', done: false };
const bread: ListItem = { id: 'bread', title: 'Bread', quantity: '', group: 'Bakery', done: false };

test('earlier offline chore queues get consecutive receipts without discarding groceries or accepting damaged changes', () => {
  const first = { kind: 'chore', day: '2026-12-18', id: 'feed', done: true };
  const grocery = { kind: 'add', device: 'phone', n: 1, item: milk };
  const pending = [first, grocery, { ...first, done: false }];
  assert.deepEqual(readTrip(JSON.stringify({ pending }))?.pending, [
    { ...first, n: 1 },
    grocery,
    { ...first, done: false, n: 2 },
  ]);
  assert.equal(readTrip(JSON.stringify({ pending: [{ ...first, n: 0 }] }))?.damaged, true);
  assert.equal(readTrip(JSON.stringify({ pending: [{ ...first, day: 'unknown' }] }))?.damaged, true);
});

test('offline checkmarks, quantity edits and new groceries survive reordered and duplicate delivery', () => {
  const start = grocerySnapshot([milk]);
  const store = recordGroceryEdits(start, 'phone', [{ ...milk, done: true }]);
  const home = recordGroceryEdits(start, 'display', [{ ...milk, quantity: '2' }, bread]);
  const expected = [{ ...milk, quantity: '2', done: true }, bread];
  assert.deepEqual(reconcile([...home, ...store, ...home]).items, expected);
  assert.deepEqual(reconcile([...store, ...home].reverse()).items, expected);
  assert.deepEqual(start.items, [milk]);
});

test('a removed purchase stays gone when a stale phone edits it, and a new one may have the same name', () => {
  const start = grocerySnapshot([milk]);
  const stale = recordGroceryEdits(start, 'phone', [{ ...milk, done: true }]);
  const another = { ...milk, id: 'new', quantity: '3' };
  const fresh = recordGroceryEdits(start, 'display', [another]);
  assert.deepEqual(reconcile([...stale, ...fresh]).items, [another]);
});

test('a retry is harmless but two different changes with one stamp must never lose data silently', () => {
  const start = grocerySnapshot([milk]);
  const a = recordGroceryEdits(start, 'phone', [{ ...milk, quantity: '2' }]);
  const b = recordGroceryEdits(start, 'phone', [{ ...milk, quantity: '5' }]);
  assert.deepEqual(reconcile([...a, ...a]).items, [{ ...milk, quantity: '2' }]);
  assert.throws(() => reconcile([...b, ...a]), /conflicting/i);
  assert.throws(() => reconcile([...a, ...b]), /conflicting/i);
});

test('a duplicate can arrive in any order but cannot quietly replace the time shown in history', () => {
  const earlier = { kind: 'add' as const, device: 'phone', n: 1, at: 125000, item: milk };
  const altered = { ...earlier, at: 3000 };
  assert.deepEqual(reconcile([earlier, structuredClone(earlier)]).journal, [earlier]);
  for (const input of [
    [earlier, altered],
    [altered, earlier],
  ]) {
    assert.throws(() => reconcile(input), /conflicting/i);
  }
  const later = {
    kind: 'edit' as const,
    device: 'wall',
    n: 2,
    at: 1500,
    item: { id: milk.id, done: true },
  };
  assert.deepEqual(reconcile([later, earlier]).items, [{ ...milk, done: true }]);
});

test('all seven-change delivery orders converge after a retry, a conflicting edit and a fresh purchase', () => {
  const fresh = { ...bread, id: 'bread-next' };
  const events: Parameters<typeof reconcile>[0] = [
    { kind: 'add', n: 1, device: 'wall', item: milk },
    { kind: 'add', n: 2, device: 'wall', item: bread },
    { kind: 'edit', n: 3, device: 'a', item: { id: 'milk', quantity: '2', group: 'Cold' } },
    { kind: 'edit', n: 3, device: 'b', item: { id: 'milk', done: true, group: 'Fridge' } },
    { kind: 'remove', n: 4, device: 'a', item: { id: 'bread' } },
    { kind: 'edit', n: 4, device: 'b', item: { id: 'bread', quantity: '3' } },
    { kind: 'add', n: 5, device: 'a', item: fresh },
  ];
  const expected = [{ ...milk, quantity: '2', group: 'Fridge', done: true }, fresh];
  let checked = 0;
  function deliver(order: typeof events, remaining: typeof events) {
    if (!remaining.length) {
      const result = reconcile([...order, order[0], order[order.length - 1]]);
      assert.deepEqual(result.items, expected);
      assert.deepEqual(result.journal, events);
      checked++;
      return;
    }
    for (const event of remaining)
      deliver(
        [...order, event],
        remaining.filter((other) => other !== event),
      );
  }
  deliver([], events);
  assert.equal(checked, 5040);
});
