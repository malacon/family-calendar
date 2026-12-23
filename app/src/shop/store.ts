import * as v from 'valibot';
import { groceryChange } from '../domain/model.ts';
import { reconcile } from '../domain/grocery-sync.ts';
import { choreCheck, personalWeek } from '../domain/day-sheet.ts';
import { sheetMark } from '../domain/row-history.ts';
import { validKey } from './google.ts';

const key = v.pipe(v.string(), v.check(validKey));
const cache = v.strictObject({
  id: key,
  device: key,
  account: key,
  journal: v.array(groceryChange),
  mark: sheetMark,
  synced: v.pipe(v.number(), v.integer(), v.minValue(0)),
});
export type Trip = v.InferOutput<typeof cache>;
const daily = v.strictObject({
  id: key,
  account: key,
  mark: sheetMark,
  plan: personalWeek,
  changes: v.array(choreCheck),
  pending: v.array(choreCheck),
});
export type SavedWeek = v.InferOutput<typeof daily>;

export async function shoppingStore() {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open('family-shopping', 1);
    req.onupgradeneeded = () => req.result.createObjectStore('trip');
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(Error('Allow site storage to use your list.'));
  });
  function transaction(mode: IDBTransactionMode, name: 'current' | 'week', value?: Trip | SavedWeek) {
    return new Promise<unknown>((resolve, reject) => {
      const tx = db.transaction('trip', mode);
      const store = tx.objectStore('trip');
      const op =
        mode === 'readonly' ? store.get(name) : value ? store.put(value, name) : store.delete(name);
      tx.oncomplete = () => resolve(op.result);
      tx.onabort = () => reject(Error('Could not save on this browser. Keep this tab open.'));
    });
  }
  return {
    read: async () => {
      const stored = await transaction('readonly', 'current');
      if (stored === undefined) return;
      const trip = v.parse(cache, stored);
      if (reconcile(trip.journal).journal.length < trip.synced)
        throw Error('Check this offline copy before reconnecting.');
      return trip;
    },
    save: (value?: Trip) => transaction('readwrite', 'current', value),
    week: async () => {
      const stored = await transaction('readonly', 'week');
      if (stored !== undefined) return v.parse(daily, stored);
    },
    saveWeek: (value?: SavedWeek) => transaction('readwrite', 'week', value),
    close: () => db.close(),
  };
}
export type ShoppingStore = Awaited<ReturnType<typeof shoppingStore>>;
