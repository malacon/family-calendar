import * as v from 'valibot';
import { clock, daysFrom, isDay, MAX_DAY, daysBetween } from './dates.ts';
import type { Dashboard, Chore } from './model.ts';
import { due, mealName } from './planner.ts';
import { fingerprint, readColumn, sheetMark, type SheetMark } from './row-history.ts';

export type DailyLink = { sheet: string; member: string; meals: boolean };
const date = v.pipe(v.string(), v.check(isDay));
const text = (size: number) => v.pipe(v.string(), v.nonEmpty(), v.maxLength(size));
const digest = v.pipe(v.string(), v.regex(/^[a-f0-9]{64}$/));
const assignment = v.strictObject({
  task: digest,
  title: text(90),
  done: v.boolean(),
  once: v.boolean(),
});
const menu = v.strictObject({ title: text(1700), when: text(48) });
const schedule = v.strictObject({ day: date, chores: v.array(assignment), meals: v.array(menu) });
export const personalWeek = v.strictObject({
  kind: v.literal('family-day-1'),
  through: v.optional(sheetMark),
  zone: v.pipe(
    text(128),
    v.check((value) => {
      try {
        dayInZone(value);
        return true;
      } catch {
        return false;
      }
    }),
  ),
  days: v.pipe(v.array(schedule), v.minLength(1), v.maxLength(7)),
  meals: v.boolean(),
});
type Week = v.InferOutput<typeof personalWeek>;

export function dayInZone(zone: string, now = new Date()) {
  const pieces = new Intl.DateTimeFormat('en-US', {
    timeZone: zone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const get = (label: string) => pieces.find((p) => p.type === label)!.value;
  return [get('year'), get('month'), get('day')].join('-');
}

// Changing a chore's title, schedule or assignee retires existing phone
// checkmarks. Local IDs are never published as editable task references.
const identifier = (sheet: string, c: Chore) =>
  fingerprint([sheet, c.id, c.personId, c.start, c.repeat, c.title]);
async function assignments(data: Dashboard, link: DailyLink) {
  if (!data.members.some((m) => m.id === link.member))
    throw Error('This family member is no longer on the display. Unlink the personal sheet.');
  const mine = data.chores.filter((c) => c.personId === link.member);
  return Promise.all(mine.map(async (c) => ({ chore: c, task: await identifier(link.sheet, c) })));
}

export async function projectPlan(
  data: Dashboard,
  link: DailyLink,
  today: string,
  zone = Intl.DateTimeFormat().resolvedOptions().timeZone,
) {
  const mine = await assignments(data, link);
  const days = daysFrom(today, 7)
    .filter((d) => d <= MAX_DAY)
    .map((day) => ({
      day,
      chores: mine
        .filter(({ chore }) => due(chore, day))
        .map(({ chore, task }) => ({
          task,
          title: chore.title,
          done: chore.doneOn === day,
          once: chore.repeat === 'once',
        })),
      meals: link.meals
        ? data.meals
            .filter((m) => m.day === day)
            .sort((a, b) => a.time.localeCompare(b.time))
            .map((m) => ({
              title: mealName(data, m),
              when: m.slot + ' · ' + clock(m.time, data.preferences.use24h),
            }))
        : [],
    }));
  const through = data.personalReceipts?.[await fingerprint([link.sheet])];
  const result = v.parse(personalWeek, { kind: 'family-day-1', zone, days, meals: link.meals, through });
  if (JSON.stringify(result).length > 40000)
    throw Error('Too many chores or meals for a personal sheet. The previous week is unchanged.');
  return result;
}

export type DaySheet = { plan: string; rows: unknown };
export interface DayStore {
  read(): Promise<DaySheet>;
  append(values: string[][]): Promise<void>;
}

export const choreCheck = v.strictObject({
  id: v.pipe(v.string(), v.regex(/^[a-zA-Z0-9_-]{1,64}$/)),
  day: date,
  task: digest,
  done: v.boolean(),
});
export type Check = v.InferOutput<typeof choreCheck>;
const heading = 'Family Calendar chores 1';
const limit = 16000;

async function history(rows: unknown, through?: SheetMark, prior?: SheetMark) {
  const { lines, mark } = await readColumn(rows, heading, 'personal', limit, through, prior);
  const seen = new Map<string, Check>();
  const changes: Check[] = [];
  try {
    for (let i = 1; i < lines.length; i++) {
      const entry = v.parse(choreCheck, JSON.parse(lines[i]));
      const old = seen.get(entry.id);
      if (old) {
        if (old.day !== entry.day || old.done !== entry.done || old.task !== entry.task) throw Error();
        continue;
      }
      seen.set(entry.id, entry);
      if (i >= (through?.rows ?? 1)) changes.push(entry);
    }
  } catch {
    throw Error('Unreadable checkmarks. Restore the original personal sheet.');
  }
  return { changes, mark, seen };
}

export function localDay({ plan, changes }: { plan: Week; changes: Check[] }, day: string) {
  const page = plan.days.find((d) => d.day === day);
  if (!page) return;
  const latest = new Map<string, Map<string, boolean>>();
  for (const c of changes) {
    if (c.day > day) continue;
    const item = latest.get(c.task) ?? new Map<string, boolean>();
    item.set(c.day, c.done);
    latest.set(c.task, item);
  }
  return {
    ...page,
    chores: page.chores.flatMap((c) => {
      const byDay = latest.get(c.task);
      if (c.once && byDay && [...byDay].some(([d, done]) => d < day && done)) return [];
      return [{ ...c, done: byDay?.get(day) ?? c.done }];
    }),
  };
}

// Phone view. Only checkmarks flow back to the household. A lost append
// reply is settled by looking for the same opaque change ID on the next read.
export async function syncDay(store: DayStore, pending: Check[], prior?: SheetMark) {
  async function read(mark?: SheetMark) {
    const raw = await store.read();
    let plan: Week;
    try {
      if (typeof raw.plan !== 'string' || raw.plan.length > 40000) throw Error();
      plan = v.parse(personalWeek, JSON.parse(raw.plan));
    } catch {
      throw Error(
        'Choose a personal sheet published by Family Calendar. If it is new, let Windows sync first.',
      );
    }
    return { plan, ...(await history(raw.rows, plan.through, mark)) };
  }
  let day = await read(prior);
  const send = pending.map((c) => v.parse(choreCheck, c)).filter((c) => !day.seen.has(c.id));
  if (send.length) {
    if (day.mark.rows + send.length > limit)
      throw Error('The personal sheet is full. Create a new one on Windows.');
    for (let i = 0; i < send.length; i += 256)
      await store.append(send.slice(i, i + 256).map((c) => [JSON.stringify(c)]));
    day = await read(day.mark);
    if (send.some((c) => !day.seen.has(c.id))) throw Error('Waiting for Drive to confirm checkmarks.');
  }
  for (const c of pending) {
    const old = day.seen.get(c.id);
    if (!old || old.day !== c.day || old.done !== c.done || old.task !== c.task)
      throw Error('Checkmark conflict. Keep this copy and check the sheet.');
  }
  return { plan: day.plan, changes: day.changes, mark: day.mark };
}

// The owner trusts local assignments only. Never use a remote plan, row
// number or user-supplied date as permission to change another person's task.
// Commit the receipt with the accepted checkmarks, in the same household save.
export async function receiveChecks(data: Dashboard, link: DailyLink, today: string, sheet: DaySheet) {
  const writer = await fingerprint([link.sheet]);
  const prior = data.personalReceipts?.[writer];
  const { changes, mark } = await history(sheet.rows, prior);
  if ((prior?.rows ?? 1) === mark.rows) return false;
  const mine = new Map((await assignments(data, link)).map(({ chore, task }) => [task, chore]));
  for (const edit of changes) {
    const chore = mine.get(edit.task);
    if (
      !chore ||
      edit.day > today ||
      daysBetween(edit.day, today) > 7 ||
      !due(chore, edit.day) ||
      (chore.doneOn && chore.doneOn > edit.day)
    )
      continue;
    if (edit.done) chore.doneOn = edit.day;
    else if (chore.doneOn === edit.day) chore.doneOn = null;
  }
  (data.personalReceipts ??= {})[writer] = mark;
  return true;
}
