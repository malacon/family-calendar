import * as v from 'valibot';
import { groceryChange, type GroceryChange } from './model.ts';
import { reconcile } from './grocery-sync.ts';

// One RAW cell per change. Row one identifies the application and schema.
export const groceriesHeading = 'Family Calendar groceries 1';
export interface RowStore {
  read(): Promise<unknown>;
  append(rows: string[][]): Promise<void>;
}
import { readColumn, type SheetMark } from './row-history.ts';
export type { SheetMark } from './row-history.ts';
const stamp = ({ device, n }: GroceryChange) => device + ':' + n;
const limit = 40000;
async function load(source: RowStore, prior?: SheetMark) {
  const { lines, mark } = await readColumn(
    await source.read(),
    groceriesHeading,
    'shopping',
    limit,
    prior,
  );
  let journal: GroceryChange[];
  try {
    journal = lines.slice(1).map((line) => v.parse(groceryChange, JSON.parse(line)));
    reconcile(journal);
  } catch {
    throw Error('Unreadable grocery history. Your saved list is unchanged.');
  }
  return { journal, stamps: new Set(journal.map(stamp)), mark };
}

export async function syncSharedList(source: RowStore, local: GroceryChange[], prior?: SheetMark) {
  let remote = await load(source, prior);
  const merged = reconcile([...remote.journal, ...local]);
  const send = merged.journal.filter((entry) => !remote.stamps.has(stamp(entry)));
  if (remote.mark.rows + send.length > limit)
    throw Error('This shopping sheet is full. Keep a backup and start a new one.');
  if (send.length) {
    for (let offset = 0; offset < send.length; offset += 256) {
      await source.append(send.slice(offset, offset + 256).map((entry) => [JSON.stringify(entry)]));
    }
    // Another editor can append between our first read and our write. Read
    // back the actual order, also covering an earlier attempt with a lost reply.
    remote = await load(source, remote.mark);
    if (send.some((change) => !remote.stamps.has(stamp(change))))
      throw Error('Waiting for Drive to confirm changes.');
  }
  return { ...reconcile([...remote.journal, ...local]), mark: remote.mark };
}
