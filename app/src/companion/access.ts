import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import * as v from 'valibot';
import { useSetupAccess } from './administration.tsx';
import { PhotoInbox } from './inbox.ts';
import { host, listenToPhones } from '../host.ts';
import { blankCalendar } from '../domain/seed.ts';
import { groceryId, writerId, type Dashboard } from '../domain/model.ts';
import { groceryState, reconcile } from '../domain/grocery-sync.ts';
import { addDays, clock, isDay, weekStart } from '../domain/dates.ts';
import { due, eventsOn, mealName } from '../domain/planner.ts';
import type { ActiveApp } from '../context.ts';
import {
  fingerprint,
  phoneRequest,
  type PhoneRequest,
  type PhoneResponse,
  type SharedView,
} from './protocol.ts';

const digest = v.pipe(v.string(), v.regex(/^[0-9a-f]{64}$/));
const deviceSchema = v.strictObject({
  key: digest,
  icons: v.optional(v.array(digest)),
  ticket: v.optional(v.strictObject({ key: digest, expires: v.number() })),
  name: v.pipe(v.string(), v.minLength(1), v.maxLength(40)),
  member: v.pipe(v.string(), v.minLength(1), v.maxLength(64)),
  photos: v.optional(v.boolean()),
  events: v.optional(v.boolean()),
});
export type Device = v.InferOutput<typeof deviceSchema>;
export const deviceKeys = (device: Device) => [device.key, ...(device.icons ?? [])];
type IconLink = {
  received?: string;
  issue: () => NonNullable<Device['ticket']>;
  clear: () => void;
};
type Invitation = {
  expires: number;
  request?: { key: string; name: string; code: string };
  approved?: boolean;
  drive?: boolean;
  photos?: boolean;
  events?: boolean;
};
const storage = 'companion.devices.v1';

function shared(
  data: Dashboard,
  device: Device,
  today: string,
  schedule?: Dashboard,
  key = device.key,
): SharedView {
  const { member } = device;
  return {
    status: 'ready',
    household: data.household,
    person: data.members.find((p) => p.id === member)!.name,
    device: writerId(key),
    choreClock: data.choreReceipts?.[writerId(key)] ?? 0,
    photos: device.photos === true,
    meals: data.meals
      .filter((m) => m.day === today)
      .sort((a, b) => a.time.localeCompare(b.time))
      .map((m) => ({
        title: mealName(data, m),
        when: m.slot + ' · ' + clock(m.time, data.preferences.use24h),
      })),
    agenda:
      device.events && schedule
        ? eventsOn(schedule, today, member).map((e) => ({
            title: e.title,
            when: !e.time
              ? 'All day'
              : e.google && e.day < today
                ? 'Ongoing'
                : clock(e.time, data.preferences.use24h),
          }))
        : undefined,
    clock: groceryState(data).clock,
    today,
    chores: data.chores
      .filter((c) => c.personId === member && due(c, today))
      .map((c) => ({ id: c.id, title: c.title, done: c.doneOn === today })),
    groceries: data.lists.find((l) => l.id === groceryId)!,
  };
}

// The QR is an address, never a credential. The phone keeps a random token.
// Windows remembers only its fingerprint, the display name and the chosen member.
export function usePhones() {
  const setup = useSetupAccess();
  const [inbox] = useState(() => new PhotoInbox());
  const [interrupted, setInterrupted] = useState(false);
  const [address, setAddress] = useState('');
  const [devices, setDevices] = useState<Device[]>(() => {
    try {
      return v.parse(v.array(deviceSchema), JSON.parse(localStorage.getItem(storage) ?? '[]'));
    } catch {
      return [];
    }
  });
  const [invite, display] = useState<Invitation>();
  const paired = useRef(devices);
  const current = useRef<Invitation>();
  const active = useRef('');
  function offer(next?: Invitation) {
    current.current = next;
    display(next);
  }
  function remember(next: Device[]) {
    localStorage.setItem(storage, JSON.stringify(next));
    paired.current = next;
    setDevices(next);
  }
  function inviteDevice() {
    offer({ expires: Date.now() + 120000 });
  }
  async function start(inviting = true) {
    const url = await host('startCompanion');
    active.current = url;
    setInterrupted(false);
    setAddress(url);
    if (inviting) inviteDevice();
  }
  // Continue for paired devices only. Nobody is here to approve a new one.
  async function resume() {
    try {
      await start(false);
    } catch {
      setInterrupted(true);
    }
  }
  async function stop() {
    setup.end();
    inbox.clear();
    active.current = '';
    setAddress('');
    offer();
    await host('stopCompanion');
  }
  useEffect(() => {
    if (!address) return;
    let ended = false;
    const timer = window.setInterval(async () => {
      const running = await host('companionRunning').catch(() => false);
      if (!running && !ended && active.current === address) {
        setInterrupted(true);
        await stop().catch(() => {});
      }
    }, 5000);
    return () => {
      ended = true;
      clearInterval(timer);
    };
  }, [address]);
  function approve(member: string, photos: boolean, events: boolean, drive = false) {
    const pending = current.current;
    if (!pending?.request || pending.expires <= Date.now()) return offer();
    if (!member) {
      // Setup access only, while this screen remains open. No Demo data.
      offer({ ...pending, approved: true, photos, events, drive, expires: Date.now() + 600000 });
    } else {
      const { key, name } = pending.request;
      remember([...paired.current.filter((d) => d.key !== key), { key, name, member, photos, events }]);
      offer();
    }
  }
  function permissions(key: string, photos: boolean, events: boolean) {
    if (!photos) {
      clearTransfers(key);
      setup.cancelPhotos(key);
    }
    remember(
      paired.current.map((device) => (device.key === key ? { ...device, photos, events } : device)),
    );
  }
  function clearTransfers(key: string) {
    const device = paired.current.find((d) => d.key === key);
    if (device) for (const id of deviceKeys(device)) inbox.clear(id);
  }
  function revoke(key: string) {
    setup.end(key);
    clearTransfers(key);
    remember(paired.current.filter((d) => d.key !== key));
  }
  function forget() {
    setup.end();
    inbox.clear();
    offer();
    localStorage.removeItem(storage);
    paired.current = [];
    setDevices([]);
  }

  async function exchange(
    body: PhoneRequest,
    key: string,
    app: ActiveApp,
    icon: IconLink,
  ): Promise<PhoneResponse> {
    if (!address || active.current !== address) return { status: 'closed' };
    const pending = current.current;
    if (body.action === 'pair') {
      if (!pending || pending.expires <= Date.now() || pending.request) return { status: 'closed' };
      if (paired.current.some((d) => deviceKeys(d).includes(key))) return { status: 'denied' };
      const code = String(crypto.getRandomValues(new Uint32Array(1))[0] % 1000000).padStart(6, '0');
      offer({ ...pending, request: { name: body.name, key, code } });
      return { status: 'waiting', code };
    }
    if (pending?.request?.key === key && pending.expires > Date.now()) {
      if (!pending.approved) return { status: 'waiting', code: pending.request.code };
      if (body.action === 'open') return { status: 'setup' };
      if (app.workspace !== 'demo' || body.action !== 'create') return { status: 'denied' };
      const names = body.members.map((m) => m.name);
      if (new Set(names.map((n) => n.toLowerCase())).size !== names.length) return { status: 'invalid' };
      const data = blankCalendar(body.household, names);
      data.members = data.members.map((m, i) => ({ ...m, ...body.members[i] }));
      data.preferences = { ...data.preferences, ...body.preferences };
      const member = data.members[0].id;
      const first = {
        key,
        name: pending.request.name,
        member,
        photos: pending.photos,
        events: pending.events,
      };
      const saved = await app.task(async () => {
        if ((await host('exists', { workspace: 'family' })) || pending !== current.current)
          throw Error('Setup is no longer available.');
        await app.switchTo('family', data);
        remember([{ ...first, ticket: icon.issue() }]);
        setup.allow(key, pending.drive);
      });
      return saved ? shared(data, first, app.today) : { status: 'retry' };
    }
    // The icon has a separate queue. Consume the copied cookie once, binding
    // its fresh writer to the same revocable pairing. A lost reply can be
    // retried with that writer, even after the cookie has been cleared.
    const installing = body.action === 'install';
    const known = paired.current.find((d) => deviceKeys(d).includes(key));
    const device =
      known ??
      (installing && icon.received
        ? paired.current.find(
            (d) => d.ticket && d.ticket.key === icon.received && d.ticket.expires > Date.now(),
          )
        : undefined);
    if (!device || app.workspace !== 'family' || !app.data.members.some((p) => p.id === device.member)) {
      icon.clear();
      return { status: 'denied' };
    }
    if (installing) {
      if (!known) {
        remember(
          paired.current.map((d) =>
            d === device ? { ...d, ticket: undefined, icons: [...(d.icons ?? []), key] } : d,
          ),
        );
      }
      icon.clear();
    }
    if (body.action === 'forget') {
      revoke(device.key);
      icon.clear();
      return { status: 'saved' };
    }
    if (body.action === 'choreOptions') {
      const { personId } = body;
      return {
        status: 'choreOptions',
        member: device.member,
        today: app.today,
        weekStart: app.data.preferences.weekStart,
        members: app.data.members.map(({ id, name }) => ({ id, name })),
        // Send only the selected person's due chores. Only the paired member
        // receives IDs for checkmarks, through their usual My day response.
        other:
          personId && personId !== device.member && app.data.members.some((p) => p.id === personId)
            ? {
                personId,
                chores: app.data.chores
                  .filter((c) => c.personId === personId && due(c, app.today))
                  .map((c) => ({ title: c.title, done: c.doneOn === app.today })),
              }
            : undefined,
      };
    }
    if (
      ((body.action === 'beginGoogle' && body.purpose === 'photos') ||
        body.action === 'shareGooglePhotos') &&
      !device.photos
    )
      return { status: 'forbidden' };
    if (body.action === 'readPage' || body.action === 'cancelReading') {
      if (!device.photos) return { status: 'forbidden' };
      const cancel = body.action === 'cancelReading';
      const provider = body.action === 'readPage' ? body.provider : undefined;
      return inbox.read(key, body.transfer, cancel, provider);
    }
    if (body.action === 'chunk' || body.action === 'addRecipe' || body.action === 'addPhoto') {
      if (!device.photos) return { status: 'forbidden' };
      return body.action === 'chunk' ? inbox.receive(key, body) : inbox.save(key, body, app);
    }
    const ready = async (data: Dashboard): Promise<PhoneResponse> => {
      const choice = device.photos ? await host('cookbookReader').catch(() => 'off' as const) : 'off';
      // Existing pairings also get a ticket the next time Chrome connects.
      // Re-check the live record after an asynchronous save. A revoke wins.
      const live = paired.current.find((d) => deviceKeys(d).includes(key));
      if (!live) return { status: 'denied' };
      if (
        key === live.key &&
        !installing &&
        (!live.ticket ||
          live.ticket.key !== icon.received ||
          live.ticket.expires <= Date.now() + 3600000)
      ) {
        remember(paired.current.map((d) => (d === live ? { ...d, ticket: icon.issue() } : d)));
      }
      return {
        ...shared(data, live, app.today, app.schedule, key),
        reader: live.photos && choice !== 'off' ? choice : undefined,
        setupAccess: setup.progress(live.key, app),
      };
    };
    if (body.action === 'sync' || body.action === 'addChore') {
      if (app.busy || (['Lists', 'Family'].includes(app.page) && document.querySelector('dialog[open]')))
        return { status: 'retry' };
      if (body.action === 'addChore') {
        const { id, personId, title, start, repeat, pinned } = body;
        if (!app.data.members.some((p) => p.id === personId)) return { status: 'changed' };
        // A retry after a lost reply must never overwrite an edited chore.
        if (app.data.chores.some((c) => c.id === id)) return ready(app.data);
        if (
          repeat === 'wholeWeek' &&
          (start !== weekStart(start, app.data.preferences.weekStart) || !isDay(addDays(start, 6)))
        )
          return { status: 'invalid' };
        let committed: Dashboard;
        const ok = await app.change((d) => {
          d.chores.push({ id, personId, title, start, repeat, pinned, doneOn: null });
          committed = d;
        }, 'Chore added');
        return ok ? ready(committed!) : { status: 'retry' };
      }
      const before = groceryState(app.data);
      const groceries = body.changes.filter((c) => c.kind !== 'chore');
      // One ordered queue per paired browser. Save its last chore sequence
      // with the requested changes, so a lost reply cannot redo an older edit.
      const writer = writerId(key);
      const seen = app.data.choreReceipts?.[writer] ?? 0;
      const chores = body.changes.filter((c) => c.kind === 'chore').filter((c) => c.n > seen);
      if (chores.some((c, i) => c.n !== seen + i + 1)) return { status: 'invalid' };
      const known = new Set(before.journal.filter((c) => c.kind === 'add').map((c) => c.item.id));
      for (const c of groceries) {
        if (c.device !== writer || c.n > before.clock + body.changes.length)
          return { status: 'invalid' };
        if (
          c.kind === 'add' &&
          known.has(c.item.id) &&
          !before.journal.some((old) => old.device === c.device && old.n === c.n)
        )
          return { status: 'invalid' };
        known.add(c.item.id);
      }
      const next = reconcile([...before.journal, ...groceries]);
      if (chores.length || next.journal.length !== before.journal.length) {
        let committed: Dashboard;
        const ok = await app.change((d) => {
          if (groceries.length) {
            d.groceryJournal = next.journal;
            d.lists.find((list) => list.id === groceryId)!.items = next.items;
          }
          if (chores.length) (d.choreReceipts ??= {})[writer] = seen + chores.length;
          for (const edit of chores) {
            const chore = d.chores.find((c) => c.id === edit.id && c.personId === device.member);
            if (
              !chore ||
              edit.day > app.today ||
              !due(chore, edit.day) ||
              (chore.doneOn && chore.doneOn > edit.day)
            )
              continue;
            if (edit.done) chore.doneOn = edit.day;
            else if (chore.doneOn === edit.day) chore.doneOn = null;
          }
          committed = d;
        });
        if (!ok) return { status: 'retry' };
        return ready(committed!);
      }
    } else if (body.action !== 'open' && !installing) return setup.handle(device.key, body, app);
    return ready(app.data);
  }

  return {
    address,
    interrupted,
    setup,
    devices,
    invite,
    inviteDevice,
    permissions,
    approve,
    stop,
    start: () => start(),
    startWithoutPairing: () => start(false),
    resume,
    revoke,
    forget,
    exchange,
    cancel: () => offer(),
  };
}

export function usePhoneRequests(app: ActiveApp) {
  const current = useRef<ActiveApp>();
  useLayoutEffect(() => {
    current.current = app;
    return () => {
      current.current = undefined;
    };
  });
  useLayoutEffect(
    () =>
      listenToPhones(async (message, cookie) => {
        const result = v.safeParse(phoneRequest, message);
        if (!result.success) return { status: 'invalid' };
        const body = result.output;
        const hash = (value: string) => fingerprint(new TextEncoder().encode(value));
        const ticket = crypto.randomUUID();
        const [key, received, next] = await Promise.all([
          hash(body.token),
          cookie.received ? hash(cookie.received) : undefined,
          hash(ticket),
        ]);
        // Resolve the current member, grant and save state after the asynchronous digest.
        const latest = current.current;
        if (!latest) return { status: 'retry' };
        return latest.phones.exchange(body, key, latest, {
          received,
          issue() {
            cookie.send = ticket;
            return { key: next, expires: Date.now() + 86400000 };
          },
          clear() {
            if (received) cookie.send = '';
          },
        });
      }),
    [],
  );
}
