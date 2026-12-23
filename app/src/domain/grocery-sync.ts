import type { Dashboard, GroceryChange, ListItem } from './model.ts';

export function grocerySnapshot(items: ListItem[]) {
  return reconcile(items.map((item, i) => ({ kind: 'add', item, device: 'initial', n: i + 1 })));
}

export function groceryState(d: Dashboard) {
  return d.groceryJournal
    ? reconcile(d.groceryJournal)
    : grocerySnapshot(d.lists.find((l) => l.id === 'groceries')!.items);
}

export function reconcile(changes: GroceryChange[]) {
  // Logical time increases after every observed change. Only concurrent
  // edits to the same field need the device ID tie break.
  const journal: GroceryChange[] = [];
  const items = new Map<string, ListItem>();
  const removed = new Set<string>();
  const ordered = [...changes].sort(
    (a, b) => a.n - b.n || (a.device < b.device ? -1 : a.device > b.device ? 1 : 0),
  );
  for (const entry of ordered) {
    const prev = journal.at(-1);
    if (prev && prev.n === entry.n && prev.device === entry.device) {
      const a: Partial<ListItem> = prev.item;
      const b: Partial<ListItem> = entry.item;
      if (
        // Wall time never decides which edit wins. A retransmission of an
        // existing edit still needs to agree with the original history.
        prev.at !== entry.at ||
        prev.kind !== entry.kind ||
        a.id !== b.id ||
        a.title !== b.title ||
        a.done !== b.done ||
        a.quantity !== b.quantity ||
        a.group !== b.group
      )
        throw new Error('Conflicting grocery changes. The saved list is unchanged.');
      continue;
    }
    // Every increment followed a real purchase change. A gap after sorting
    // means the history is incomplete. Never advance a household clock past it.
    if (entry.n > (prev?.n ?? 0) + 1)
      throw Error('Incomplete grocery history. Check for a missing change file.');
    journal.push(entry);
    const { id } = entry.item;
    if (entry.kind === 'add') {
      if (items.has(id) || removed.has(id))
        throw Error('Duplicate grocery ID. The saved list is unchanged.');
      items.set(id, { ...entry.item });
      continue;
    }
    if (removed.has(id)) continue;
    const current = items.get(id);
    if (!current) throw Error('A purchase is missing from the grocery history. Check the change files.');
    if (entry.kind === 'remove') {
      items.delete(id);
      removed.add(id);
    } else Object.assign(current, entry.item);
  }
  return { journal, items: [...items.values()], clock: journal.at(-1)?.n ?? 0 };
}

export function recordGroceryEdits(
  before: ReturnType<typeof reconcile>,
  device: string,
  next: ListItem[],
) {
  const journal = [...before.journal];
  const existing = new Map(before.items.map((i) => [i.id, i]));
  let n = before.clock;
  const stamp = () => ({ device, n: ++n, at: Date.now() });
  for (const item of next) {
    const old = existing.get(item.id);
    existing.delete(item.id);
    if (!old) {
      journal.push({ ...stamp(), kind: 'add', item });
      continue;
    }
    const patch: Partial<ListItem> & { id: string } = { id: item.id };
    if (old.done !== item.done) patch.done = item.done;
    if (old.title !== item.title) patch.title = item.title;
    if (old.quantity !== item.quantity) patch.quantity = item.quantity;
    if (old.group !== item.group) patch.group = item.group;
    if (Object.keys(patch).length > 1) journal.push({ ...stamp(), kind: 'edit', item: patch });
  }
  for (const id of existing.keys()) journal.push({ ...stamp(), kind: 'remove', item: { id } });
  return journal;
}
