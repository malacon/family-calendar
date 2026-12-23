import assert from 'node:assert/strict';
import { test } from 'node:test';
import { grocerySnapshot, recordGroceryEdits } from '../../src/domain/grocery-sync.ts';
import { syncSharedList, type RowStore } from '../../src/domain/shared-groceries.ts';

const milk = { id: 'm', title: 'Milk', quantity: '1', group: 'Dairy', done: false };
const bread = { id: 'b', title: 'Bread', quantity: '', group: '', done: false };
const rows = () => [['Family Calendar groceries 1']];

test('two shoppers exchange purchases before Windows comes back, including a lost acknowledgment', async () => {
  const remote = rows();
  const store: RowStore = {
    async read() {
      return structuredClone(remote);
    },
    async append(lines) {
      remote.push(...lines);
    },
  };
  const before = grocerySnapshot([milk]);
  const first = await syncSharedList(store, before.journal);
  const second = await syncSharedList(store, []);
  const checked = recordGroceryEdits(first, 'phone-a', [{ ...milk, done: true }]);
  const edited = recordGroceryEdits(second, 'phone-b', [{ ...milk, quantity: '3' }, bread]);
  await assert.rejects(
    syncSharedList(
      {
        ...store,
        async append(lines) {
          await store.append(lines);
          throw Error('lost reply');
        },
      },
      checked,
      first.mark,
    ),
    /lost reply/,
  );
  const b = await syncSharedList(store, edited, second.mark);
  const a = await syncSharedList(store, checked, first.mark);
  assert.deepEqual(a.items, [{ ...milk, done: true, quantity: '3' }, bread]);
  assert.deepEqual(b.items, a.items);
  const wall = await syncSharedList(store, before.journal);
  assert.deepEqual(wall.items, a.items);
  assert.equal(remote.length, 5);
});
test('a changed row, a missing prefix or a formula prevents the next upload', async () => {
  let remote = rows();
  const store: RowStore = {
    async read() {
      return remote;
    },
    async append(values) {
      remote.push(...values);
    },
  };
  const shared = await syncSharedList(store, grocerySnapshot([milk]).journal);
  const local = recordGroceryEdits(shared, 'guest', [milk, bread]);
  remote[1][0] = remote[1][0].replace('Milk', 'Rye');
  await assert.rejects(syncSharedList(store, local, shared.mark), /Earlier changes/);
  assert.equal(remote.length, 2);
  remote = rows();
  await assert.rejects(syncSharedList(store, local, shared.mark), /Earlier changes/);
  remote.push(['=NOW()']);
  await assert.rejects(syncSharedList(store, local), /Unreadable/);
  assert.equal(remote.length, 2);
});
