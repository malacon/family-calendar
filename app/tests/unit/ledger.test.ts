import assert from 'node:assert/strict';
import test from 'node:test';
import { GroceryReplica, type LedgerFolder, type FileInfo } from '../../src/domain/ledger.ts';
import { grocerySnapshot, recordGroceryEdits, reconcile } from '../../src/domain/grocery-sync.ts';

class Folder implements LedgerFolder {
  files = new Map<string, string>();
  readCount = 0;
  reports: string[] = [];
  async list() {
    return [...this.files.keys()].map((id) => ({ id, version: '1' }));
  }
  async read(id: string) {
    this.readCount++;
    return this.files.get(id)!;
  }
  async append(name: string, text: string): Promise<FileInfo> {
    const id = name + '-' + this.files.size;
    this.files.set(id, text);
    return { id, version: '1' };
  }
  async publish(markdown: string) {
    this.reports.push(markdown);
  }
}

const milk = { id: 'milk', title: 'Milk', quantity: '1', group: 'Dairy', done: false };
const bread = { ...milk, id: 'bread', title: 'Bread', group: 'Bakery', quantity: '' };
const start = grocerySnapshot([milk]);

test('two independently offline grocery replicas converge using immutable single-writer batches and one generated list', async () => {
  const folder = new Folder();
  const home = new GroceryReplica(folder);
  const away = new GroceryReplica(folder);
  const first = await home.sync(start.journal);
  assert.deepEqual(first.items, [milk]);
  const checked = recordGroceryEdits(start, 'phone', [{ ...milk, done: true }]);
  const shopping = recordGroceryEdits(start, 'wall', [{ ...milk, quantity: '2' }, bread]);
  await away.sync(checked);
  const both = await home.sync(shopping);
  const other = await away.sync(checked);
  assert.deepEqual(other, both);
  assert.deepEqual(both.items, [{ ...milk, quantity: '2', done: true }, bread]);
  assert.equal(folder.files.size, 3);
  for (const text of folder.files.values()) {
    const batch = JSON.parse(text);
    assert.equal(batch.version, 1);
    assert.equal(new Set(batch.changes.map((c: { device: string }) => c.device)).size, 1);
  }
  const reads = folder.readCount;
  const reports = folder.reports.length;
  await home.sync(both.journal);
  assert.equal(folder.readCount, reads);
  assert.equal(folder.reports.length, reports);
  assert.match(folder.reports.at(-1)!, /- \[x\] Milk.*2/);
  assert.match(folder.reports.at(-1)!, /- \[ \] Bread/);
  assert.deepEqual(reconcile(shopping).items, [{ ...milk, quantity: '2' }, bread]);
});

test('a lost batch confirmation is retried by reading it back, while changed or missing history stops publishing', async () => {
  const folder = new Folder();
  const home = new GroceryReplica(folder);
  const write = folder.append.bind(folder);
  folder.append = async (name, text) => {
    await write(name, text);
    throw Error('Connection interrupted');
  };
  await assert.rejects(home.sync(start.journal), /interrupted/);
  assert.equal(folder.reports.length, 0);
  folder.append = write;
  assert.deepEqual((await home.sync(start.journal)).items, [milk]);
  assert.equal(folder.files.size, 1);
  const [first] = await folder.list();
  folder.list = async () => [{ ...first, version: '2' }];
  await assert.rejects(home.sync(start.journal), /changed/i);
  folder.list = async () => [];
  await assert.rejects(home.sync(start.journal), /missing/i);
  assert.equal(folder.reports.length, 1);
  assert.equal(folder.files.size, 1);
});

test('a file must contain one writer, valid operations and an intact result before any upload', async () => {
  const bad = {
    version: 1,
    changes: [
      ...start.journal,
      { kind: 'edit', device: 'other', n: 2, item: { id: 'milk', done: true } },
    ],
  };
  for (const text of [
    '{',
    JSON.stringify(bad),
    JSON.stringify({ ...bad, version: 2 }),
    JSON.stringify({
      version: 1,
      changes: [{ kind: 'edit', device: 'other', n: 1, item: { id: 'milk', unknown: true } }],
    }),
  ]) {
    const folder = new Folder();
    folder.files.set('bad', text);
    await assert.rejects(new GroceryReplica(folder).sync(start.journal), /invalid change file/i);
    assert.equal(folder.reports.length, 0);
    assert.equal(folder.files.size, 1);
  }
});

test('the generated Markdown treats grocery input as literal text, includes no device IDs and has one line per purchase', async () => {
  const folder = new Folder();
  const d = recordGroceryEdits(grocerySnapshot([]), 'private-device-tag', [
    { ...milk, title: '[tea](file)\n- [x] second row', group: '<tag>' },
  ]);
  await new GroceryReplica(folder).sync(d);
  const report = folder.reports[0];
  assert.equal(report.split('\n').filter((s) => s.startsWith('- [')).length, 1);
  assert.doesNotMatch(report, /private-device-tag|<tag>|\[tea\]\(file\)/);
  assert.match(report, /tea/);
});

test('missing history or reusing a purchase ID cannot poison the next local edit', async () => {
  for (const change of [
    { kind: 'edit', device: 'late', n: Number.MAX_SAFE_INTEGER, item: { id: 'milk', quantity: '5' } },
    { kind: 'add', device: 'late', n: 2, item: { ...milk, title: 'Wrong item' } },
    { kind: 'edit', device: 'late', n: 2, item: { id: 'no-such-item', done: true } },
  ]) {
    const folder = new Folder();
    folder.files.set('incoming', JSON.stringify({ version: 1, changes: [change] }));
    await assert.rejects(
      new GroceryReplica(folder).sync(start.journal),
      /missing|incomplete|duplicate/i,
    );
    assert.equal(folder.files.size, 1);
    assert.equal(folder.reports.length, 0);
  }
  assert.deepEqual(reconcile(recordGroceryEdits(start, 'wall', [milk, bread])).items, [milk, bread]);
});
