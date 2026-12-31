import * as v from 'valibot';
import type { OnlineReader } from '../host.ts';
import { validClient, validPickerKey } from '../list-project.ts';
import {
  choreFields,
  colors,
  groceryChange,
  listSchema,
  phoneWriter,
  recipeMetadata,
} from '../domain/model.ts';
import { isDay, type WeekStart } from '../domain/dates.ts';

const label = (max: number) => v.pipe(v.string(), v.trim(), v.minLength(1), v.maxLength(max));
const token = v.pipe(v.string(), v.uuid());
const count = (min: number, max: number) =>
  v.pipe(v.number(), v.integer(), v.minValue(min), v.maxValue(max));
const text = (length: number) => v.pipe(v.string(), v.trim(), v.maxLength(length));
export async function fingerprint(input: BufferSource) {
  const bytes = await crypto.subtle.digest('SHA-256', input);
  return Array.from(new Uint8Array(bytes), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

export const chunkSize = 96 * 1024;
const originalChore = v.strictObject({
  kind: v.literal('chore'),
  id: label(64),
  day: v.pipe(v.string(), v.check(isDay)),
  done: v.boolean(),
});
const change = v.union([
  groceryChange,
  v.strictObject({ ...originalChore.entries, n: count(1, Number.MAX_SAFE_INTEGER) }),
]);
export type PhoneChange = v.InferOutput<typeof change>;

const setupFields = {
  household: label(40),
  members: v.pipe(
    v.array(
      v.strictObject({
        name: label(32),
        color: v.picklist(colors),
        aliases: v.pipe(v.array(label(32)), v.maxLength(8)),
      }),
    ),
    v.minLength(1),
    v.maxLength(12),
  ),
  preferences: v.strictObject({
    servings: v.optional(count(1, 999)),
    weekStart: v.picklist([0, 1]),
    use24h: v.boolean(),
    startView: v.picklist(['Home', 'Month', 'Week', 'Agenda']),
    idleMinutes: v.picklist([0, 1, 2, 5, 10, 15, 30]),
  }),
};
export const phoneRequest = v.variant('action', [
  // Naming a provider records the cook's confirmation for this one page.
  v.strictObject({
    action: v.literal('readPage'),
    token,
    transfer: token,
    provider: v.optional(v.picklist(['openai', 'claude'])),
  }),
  v.strictObject({ action: v.literal('cancelReading'), token, transfer: token }),
  v.strictObject({
    action: v.literal('chunk'),
    token,
    transfer: token,
    sequence: count(0, 56),
    page: count(0, 3),
    content: v.pipe(
      v.string(),
      v.minLength(4),
      v.maxLength(chunkSize),
      v.regex(/^[A-Za-z0-9+/]+={0,2}$/),
    ),
  }),
  v.strictObject({
    action: v.literal('addPhoto'),
    token,
    transfer: token,
    count: v.literal(1),
    caption: text(120),
  }),
  v.strictObject({
    action: v.literal('addRecipe'),
    token,
    transfer: token,
    count: count(1, 4),
    recipe: v.strictObject({
      ...recipeMetadata,
      name: label(90),
      book: text(100),
      page: text(16),
      servings: v.nullable(count(1, 999)),
      ingredients: v.pipe(v.array(label(160)), v.maxLength(150)),
      directions: text(12000),
    }),
  }),
  v.strictObject({
    action: v.literal('onDisplay'),
    token,
    step: v.picklist(['calendars', 'drive', 'photos']),
  }),
  v.strictObject({
    action: v.literal('beginGoogle'),
    token,
    purpose: v.picklist(['calendars', 'drive', 'photos']),
  }),
  v.strictObject({
    action: v.literal('prepareLists'),
    token,
    clientId: v.pipe(v.string(), v.check(validClient)),
    apiKey: v.pipe(v.string(), v.check(validPickerKey)),
  }),
  v.strictObject({
    action: v.literal('addCalendarLink'),
    token,
    link: label(2000),
    name: text(80),
  }),
  v.strictObject({ action: v.literal('reviewGoogle'), token }),
  v.strictObject({ action: v.literal('shareGooglePhotos'), token }),
  v.strictObject({ action: v.literal('cancelGoogle'), token }),
  v.strictObject({
    action: v.literal('shareDrive'),
    token,
    sheet: v.optional(v.pipe(v.string(), v.regex(/^[\w-]{1,256}$/))),
  }),
  v.strictObject({
    action: v.literal('shareGoogle'),
    token,
    keys: v.pipe(
      v.array(v.pipe(v.string(), v.regex(/^[0-9a-f]{32}$/))),
      v.minLength(1),
      v.maxLength(100),
    ),
  }),
  v.strictObject({ action: v.literal('finishSetup'), token }),
  v.strictObject({ action: v.literal('pair'), token, name: label(40) }),
  v.strictObject({ action: v.literal('install'), token }),
  v.strictObject({ action: v.literal('open'), token }),
  v.strictObject({
    action: v.literal('choreOptions'),
    token,
    personId: v.optional(choreFields.personId),
  }),
  v.strictObject({
    action: v.literal('addChore'),
    token,
    id: token,
    ...choreFields,
  }),
  v.strictObject({ action: v.literal('forget'), token }),
  v.strictObject({
    action: v.literal('sync'),
    token,
    changes: v.pipe(v.array(change), v.minLength(1), v.maxLength(50)),
  }),
  v.strictObject({ action: v.literal('create'), token, ...setupFields }),
  v.strictObject({
    action: v.literal('findCity'),
    token,
    query: v.pipe(v.string(), v.trim(), v.minLength(2), v.maxLength(100)),
  }),
  v.strictObject({ action: v.literal('chooseCity'), token, choice: v.nullable(token) }),
  v.strictObject({ action: v.literal('setupDetails'), token }),
  v.strictObject({ action: v.literal('saveSetup'), token, revision: token, ...setupFields }),
]);

export type PhoneRequest = v.InferOutput<typeof phoneRequest>;
export type ChoreOptions = {
  status: 'choreOptions';
  member: string;
  today: string;
  weekStart: WeekStart;
  members: { id: string; name: string }[];
  other?: { personId: string; chores: { title: string; done: boolean }[] };
};
export type RecipeUpload = Extract<PhoneRequest, { action: 'addRecipe' }>;
export type MediaUpload = Extract<PhoneRequest, { action: 'addRecipe' | 'addPhoto' }>;
export type SetupDetails = Omit<Extract<PhoneRequest, { action: 'create' }>, 'action' | 'token'>;
export type SetupProgress = {
  session: string;
  remainingMs: number;
  city?: string;
  calendars: boolean;
  drive: boolean;
  allowDrive?: boolean;
  phoneSignIn?: boolean;
  album: boolean;
};
// Validate the durable subset separately. Setup privileges and calendar rows
// exist only in a live response from the display.
const offlineView = v.strictObject({
  status: v.literal('ready'),
  household: label(40),
  person: label(32),
  device: phoneWriter,
  choreClock: v.optional(count(0, Number.MAX_SAFE_INTEGER), 0),
  photos: v.boolean(),
  meals: v.array(v.strictObject({ title: v.string(), when: v.string() })),
  clock: count(0, Number.MAX_SAFE_INTEGER),
  today: v.pipe(v.string(), v.check(isDay)),
  chores: v.array(v.strictObject({ id: label(64), title: label(90), done: v.boolean() })),
  groceries: listSchema,
});
export type SharedView = v.InferOutput<typeof offlineView> & {
  // The display's online reader. Known only while connected.
  reader?: OnlineReader;
  setupAccess?: SetupProgress;
  agenda?: { title: string; when: string }[];
};

type CachedTrip = { view?: SharedView; pending: PhoneChange[]; damaged?: boolean };
export function readTrip(raw: string | null): CachedTrip | undefined {
  if (raw === null) return;
  try {
    const data: unknown = JSON.parse(raw);
    if (data && typeof data === 'object' && 'pending' in data) {
      const result = v.safeParse(offlineView, 'view' in data ? data.view : null);
      // Older queues have no chore receipts. Upgrade them locally before the
      // first retry. The network still requires a sequence on every change.
      let sequence = result.success ? result.output.choreClock : 0;
      const pending = v.parse(v.array(v.union([change, originalChore])), data.pending).map((edit) => {
        if (edit.kind !== 'chore') return edit;
        if (!('n' in edit)) return { ...edit, n: ++sequence };
        sequence = Math.max(sequence, edit.n);
        return edit;
      });
      // A damaged view can be downloaded again. Unsent edits cannot.
      return { pending, view: result.success ? result.output : undefined };
    }
  } catch {
    /* Do not overwrite an unreadable queue without asking. */
  }
  return { pending: [], damaged: true };
}

export type GoogleOptions =
  | {
      status: 'googleOptions';
      purpose: 'calendars' | 'drive';
      hasSheet?: boolean;
      choices: { key: string; name: string }[];
    }
  | {
      status: 'googleOptions';
      purpose: 'photos';
      picker?: string;
      delay: number;
      count: number;
      skipped: number;
    };
export type PhoneResponse =
  | ChoreOptions
  | { status: 'reading' | 'readerUnavailable' | 'readingFailed' | 'readerSignIn' | 'readerChanged' }
  | { status: 'transcription'; text: string }
  | GoogleOptions
  | { status: 'googleReserved'; ticket: string; needsClient: boolean }
  | { status: 'googleProblem' }
  | { status: 'linkProblem'; message: string }
  | { status: 'photoProgress'; message: string; complete: boolean }
  | SharedView
  | { status: 'cities'; places: { id: string; name: string }[] }
  | { status: 'settings'; revision: string; details: SetupDetails }
  | { status: 'changed' | 'opened' | 'received' | 'saved' | 'full' | 'differentCaption' | 'forbidden' }
  | { status: 'waiting'; code: string }
  | { status: 'denied' | 'setup' | 'retry' | 'invalid' | 'closed' };
