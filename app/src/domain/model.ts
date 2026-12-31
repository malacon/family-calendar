import type { GoogleOrigin } from './google-calendar.ts';
import * as v from 'valibot';
import { sheetMark } from './row-history.ts';
import { isDay } from './dates.ts';
import { reconcile } from './grocery-sync.ts';
import { batches, dishes } from './dishes.ts';

export const palette = {
  // Give the first eight people distinct hues before offering related shades.
  Cobalt: '#2459c6',
  Tangerine: '#dc610a',
  Emerald: '#00844f',
  Violet: '#833ac2',
  Sunflower: '#e1ac08',
  Ruby: '#bd2045',
  Lagoon: '#009bba',
  Graphite: '#414559',

  Periwinkle: '#7884db',
  Coral: '#f47b62',
  Lime: '#90b534',
  Lilac: '#b77add',
  Peach: '#f5a35d',
  Pink: '#ec69a3',
  Aqua: '#40bca9',
  Stone: '#98918a',

  Blue: '#4d78a7',
  Clay: '#b96839',
  Sage: '#758955',
  Plum: '#976688',
  Ochre: '#aa7824',
  Rose: '#b4586d',
  Sky: '#367d95',
  Cocoa: '#885b47',

  Indigo: '#6967a2',
  Rust: '#993b1e',
  Pine: '#40795a',
  Berry: '#af4b86',
  Olive: '#777b3d',
  Wine: '#77264e',
  Navy: '#163964',
  // The shared calendar uses teal. Assign other colors to new people first.
  Teal: '#47827c',
};
export type Color = keyof typeof palette;
export const colors = Object.keys(palette) as Color[];
export const foodImages = ['chicken', 'tacos', 'pizza', 'pasta'] as const;
export const frequencies = ['once', 'daily', 'weekdays', 'weekly', 'monthly', 'yearly'] as const;
export const defaultTimes = { Breakfast: '08:00', Lunch: '12:00', Dinner: '18:30' };
export type Slot = keyof typeof defaultTimes;
export const slots = Object.keys(defaultTimes) as Slot[];
export const maxPhotos = 100;
export const maxRecipePages = 150;
export const groceryId = 'groceries';

const text = (max: number) => v.pipe(v.string(), v.maxLength(max));
const name = (max: number) => v.pipe(v.string(), v.trim(), v.minLength(1), v.maxLength(max));
const id = v.pipe(v.string(), v.regex(/^[a-zA-Z0-9_-]{1,64}$/));
const day = v.pipe(v.string(), v.check(isDay));
const time = v.pipe(v.string(), v.regex(/^([01]\d|2[0-3]):[0-5]\d$/));
const imageId = v.pipe(v.string(), v.regex(/^[a-f0-9]{64}$/));
const count = (max: number) => v.pipe(v.number(), v.integer(), v.minValue(1), v.maxValue(max));

const memberSchema = v.strictObject({
  id,
  name: name(32),
  aliases: v.optional(v.pipe(v.array(name(32)), v.maxLength(8))),
  color: v.picklist(colors),
});

const eventSchema = v.pipe(
  v.strictObject({
    id,
    title: name(100),
    day,
    lastDay: v.nullable(day),
    time: v.nullable(time),
    end: v.nullable(time),
    personId: v.nullable(id),
    location: text(160),
    notes: text(2000),
    repeat: v.picklist(frequencies),
    until: v.nullable(day),
    skip: v.array(day),
  }),
  v.check((e) => !e.end || (!!e.time && e.end > e.time), 'End time must be after start time.'),
  v.check(
    (e) => !e.lastDay || (e.repeat === 'once' && !e.time && e.lastDay >= e.day),
    'Check the last day.',
  ),
  v.check((e) => !e.until || (e.repeat !== 'once' && e.until >= e.day), 'Check the repeat end date.'),
);

export const choreChoices = [
  { value: 'once', name: 'Once' },
  { value: 'wholeWeek', name: 'Whole week' },
  { value: 'daily', name: 'Every day' },
  { value: 'weekdays', name: 'Every weekday' },
  { value: 'weekly', name: 'Every week' },
] as const;
export const choreFields = {
  title: name(90),
  personId: id,
  repeat: v.picklist(choreChoices.map((choice) => choice.value)),
  start: day,
  pinned: v.boolean(),
};
const choreSchema = v.strictObject({ id, ...choreFields, doneOn: v.nullable(day) });

const itemSchema = v.strictObject({
  id,
  title: name(160),
  quantity: text(32),
  group: text(40),
  done: v.boolean(),
});

// The phone's public writer ID identifies edits, never an access credential.
export const phoneWriter = v.pipe(v.string(), v.regex(/^[0-9a-f]{20}$/));
export function writerId(fingerprint: string) {
  return v.parse(phoneWriter, fingerprint.slice(0, 20));
}

const stamp = { device: id, n: count(Number.MAX_SAFE_INTEGER), at: v.optional(count(8640000000000000)) };
export const groceryChange = v.variant('kind', [
  v.strictObject({ ...stamp, kind: v.literal('remove'), item: v.strictObject({ id }) }),
  v.strictObject({ ...stamp, kind: v.literal('add'), item: itemSchema }),
  v.strictObject({
    ...stamp,
    kind: v.literal('edit'),
    item: v.strictObject({
      id,
      title: v.optional(name(160)),
      quantity: v.optional(text(32)),
      group: v.optional(text(40)),
      done: v.optional(v.boolean()),
    }),
  }),
]);
export type GroceryChange = v.InferOutput<typeof groceryChange>;

export const listSchema = v.strictObject({
  id,
  name: name(40),
  note: text(400),
  items: v.array(itemSchema),
});

export const recipeMetadata = {
  tags: v.optional(v.pipe(v.array(name(40)), v.maxLength(12))),
  rating: v.optional(count(5)),
  notes: v.optional(text(4000)),
};
const recipeSchema = v.strictObject({
  id,
  name: name(90),
  book: text(100),
  page: text(16),
  ...recipeMetadata,
  servings: v.nullable(count(999)),
  minutes: v.nullable(count(10080)),
  ingredients: v.pipe(v.array(name(160)), v.maxLength(150)),
  directions: text(12000),
  image: v.nullable(v.picklist(foodImages)),
  scan: v.nullable(imageId),
  additionalScans: v.optional(v.pipe(v.array(imageId), v.maxLength(7))),
});

const dishFields = {
  recipeId: v.nullable(id),
  title: text(90),
  servings: v.optional(count(999)),
  extra: v.optional(count(999)),
  batch: v.optional(id),
  leftoverFrom: v.optional(id),
};
const dishSchema = v.strictObject(dishFields);
const mealSchema = v.strictObject({
  day,
  slot: v.picklist(slots),
  time,
  ...dishFields,
  sides: v.optional(v.pipe(v.array(dishSchema), v.maxLength(11))),
});

const photoSchema = v.strictObject({ id: imageId, caption: text(120) });

const preferencesSchema = v.strictObject({
  servings: v.optional(count(999)),
  weekStart: v.picklist([0, 1]),
  use24h: v.boolean(),
  idleMinutes: v.picklist([0, 1, 2, 5, 10, 15, 30]),
  slideSeconds: v.picklist([5, 10, 15, 30, 60]),
  showSamples: v.boolean(),
  fillPhotos: v.optional(v.boolean(), false),
  startView: v.optional(v.picklist(['Home', 'Month', 'Week', 'Agenda']), 'Home'),
  startExpanded: v.optional(v.boolean(), false),
  // Kept for older backups. Windows now opens the frame before loading a profile.
  startFullscreen: v.optional(v.boolean(), true),
  keepAwake: v.optional(v.boolean(), false),
  displayHours: v.optional(v.nullable(v.strictObject({ start: time, end: time })), null),
});

export type Member = v.InferOutput<typeof memberSchema>;
export type CalendarEvent = v.InferOutput<typeof eventSchema> & { google?: GoogleOrigin };
export type Chore = v.InferOutput<typeof choreSchema>;
export type ListItem = v.InferOutput<typeof itemSchema>;
export type SharedList = v.InferOutput<typeof listSchema>;
export type Recipe = v.InferOutput<typeof recipeSchema>;
export type Dish = v.InferOutput<typeof dishSchema>;
export type Meal = v.InferOutput<typeof mealSchema>;
export type Photo = v.InferOutput<typeof photoSchema>;
export type Preferences = v.InferOutput<typeof preferencesSchema>;

const schema = v.strictObject({
  version: v.literal(1),
  household: name(40),
  members: v.pipe(v.array(memberSchema), v.minLength(1), v.maxLength(12)),
  events: v.array(eventSchema),
  chores: v.array(choreSchema),
  lists: v.array(listSchema),
  groceryJournal: v.optional(v.array(groceryChange)),
  personalReceipts: v.optional(v.record(v.pipe(v.string(), v.regex(/^[a-f0-9]{64}$/)), sheetMark)),
  choreReceipts: v.optional(v.record(phoneWriter, count(Number.MAX_SAFE_INTEGER))),
  staples: v.optional(v.pipe(v.array(name(160)), v.maxLength(500))),
  recipes: v.array(recipeSchema),
  meals: v.array(mealSchema),
  photos: v.pipe(v.array(photoSchema), v.maxLength(maxPhotos)),
  preferences: preferencesSchema,
});

export type Dashboard = v.InferOutput<typeof schema>;
export type Mutation = (draft: Dashboard) => void | Promise<void>;

function unique(rows: { id: string }[]) {
  return new Set(rows.map((row) => row.id)).size === rows.length;
}

export function validated(input: unknown): Dashboard {
  const result = v.safeParse(schema, input, { abortEarly: true });
  if (!result.success) {
    const where = result.issues[0].path?.map((p) => p.key).join(' › ');
    throw new Error('Invalid calendar data' + (where ? ' in ' + where : '') + '.');
  }
  const d = result.output;
  const people = new Set(d.members.map((p) => p.id));
  const recipes = new Set(d.recipes.map((r) => r.id));
  if (
    ![d.members, d.events, d.chores, d.lists, d.recipes, d.photos].every(unique) ||
    d.lists.some((l) => !unique(l.items)) ||
    new Set(d.meals.map((m) => m.day + m.slot)).size !== d.meals.length
  ) {
    throw new Error('The calendar has duplicate entries.');
  }
  if (
    !d.lists.some((l) => l.id === groceryId) ||
    d.events.some((e) => e.personId !== null && !people.has(e.personId)) ||
    d.chores.some((c) => !people.has(c.personId)) ||
    d.meals.some((m) => dishes(m).some((dish) => dish.recipeId !== null && !recipes.has(dish.recipeId)))
  ) {
    throw new Error('A member, grocery list or recipe is missing from this calendar.');
  }
  batches(d.meals);
  if (d.recipes.some((r) => !r.scan && r.additionalScans?.length))
    throw new Error('A recipe is missing its first page.');
  if (d.recipes.flatMap(recipePages).length > maxRecipePages) {
    throw new Error('This version supports up to ' + maxRecipePages + ' saved recipe pages.');
  }
  if (d.groceryJournal) {
    const groceries = d.lists.find((l) => l.id === groceryId)!;
    const snapshot = reconcile(d.groceryJournal);
    if (JSON.stringify(snapshot.items) !== JSON.stringify(groceries.items))
      throw Error('Saved grocery changes do not match the list.');
  }
  return d;
}

export function parseCalendar(text: string) {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    throw new Error('This calendar file could not be read.');
  }
  return validated(value);
}

export function recipePages(r: Recipe) {
  return r.scan ? [r.scan, ...(r.additionalScans ?? [])] : [];
}

export function pictureKeys(d: Dashboard) {
  const pages = d.recipes.flatMap(recipePages);
  return Array.from(new Set([...d.photos.map((p) => p.id), ...pages]));
}

export function newId() {
  return crypto.randomUUID();
}

export function put<T extends { id: string }>(rows: T[], changed: T) {
  const i = rows.findIndex((row) => row.id === changed.id);
  if (i < 0) rows.push(changed);
  else rows[i] = changed;
}

export function without<T extends { id: string }>(rows: T[], id: string) {
  return rows.filter((row) => row.id !== id);
}
