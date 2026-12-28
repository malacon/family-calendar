import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { createServer, type IncomingMessage } from 'node:http';
import { once } from 'node:events';
import path from 'node:path';
import { expect, type Page } from '@playwright/test';
import { test as windows, action, button, household, top, setting } from './windows/fixtures.ts';

export const client = {
  installed: {
    client_id: '1234567890-fake123.apps.googleusercontent.com',
    client_secret: 'TEST-ONLY-NATIVE-SECRET',
    redirect_uris: ['http://localhost'],
    auth_uri: 'https://not-google.invalid/',
    token_uri: 'https://not-google.invalid/',
  },
};

export const webClient = {
  client_id: '1234567890-phone.apps.googleusercontent.com',
  client_secret: 'TEST-ONLY-WEB-SECRET',
};

export type GoogleRequest = {
  url: URL;
  method: string;
  headers: IncomingMessage['headers'];
  body: string;
};
export type GoogleResponse = { status?: number; data?: unknown; text?: string; location?: string };
const scope = 'https://www.googleapis.com/auth/';

// The isolated TEST_BUILD translates Google HTTPS requests to this loopback
// server. Native browser redirects, PKCE, consent and API requests otherwise
// follow the same code paths. All accounts and answers here are fictional.
export class GoogleExample {
  calendarColors = new Map<string, string>();
  failColor = '';
  familyCalendars: { id: string; summary: string; accessRole: string }[] = [];
  calendarRules = new Map<
    string,
    { id: string; etag: string; role: string; scope: { type: string; value: string } }
  >();
  events: Record<string, SampleEvent[]> = {};
  // Private calendar links, by host and path.
  links: Record<string, GoogleResponse> = {};
  series: Record<string, SampleEvent> = {};
  failPage: Record<string, number> = {};
  expandedSeries: SampleEvent[] = [];
  failWrite = 0;
  loseCreationReply = false;
  holdRefresh?: Promise<void>;
  holdSeries?: Promise<void>;
  holdWrite?: Promise<void>;
  holdForest?: Promise<void>;
  listFailure: GoogleResponse | undefined;
  revoke = false;
  incomplete: 'calendar' | 'time' | undefined;
  signIn: 'approve' | 'deny' | 'wait' | 'wrong-state' = 'approve';
  expired = 0;
  personalRole: 'owner' | 'reader' | 'writer' = 'owner';
  photoNames = ['lake', 'video', 'forest', 'lake'];
  pickCount = 0;
  completedPick = false;
  account = 'alex@example.test';
  scopes = '';
  requests: GoogleRequest[] = [];
  private failures: string[] = [];
  private grant?: URLSearchParams;
  private accountScopes = new Map<string, string>();
  private server = createServer(async (req, res) => {
    try {
      const data: Buffer[] = [];
      for await (const chunk of req) data.push(chunk);
      const request: GoogleRequest = {
        url: new URL('https:/' + req.url!),
        method: req.method!,
        headers: req.headers,
        body: Buffer.concat(data).toString(),
      };
      this.requests.push(request);
      const result = await this.answer(request);
      if (!result)
        throw Error(
          'Unexpected Google request ' +
            request.method +
            ' ' +
            request.url.origin +
            request.url.pathname,
        );
      if (Buffer.isBuffer(result.data)) {
        res.writeHead(200, { 'Content-Type': 'image/jpeg' });
        res.end(result.data);
        return;
      }
      if (result.text !== undefined || result.location) {
        res.writeHead(result.status ?? (result.location ? 302 : 200), {
          'Content-Type': 'text/calendar; charset=utf-8',
          ...(result.location && { Location: result.location }),
        });
        res.end(result.text);
        return;
      }
      res.writeHead(result.status ?? 200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(result.data ?? {}));
    } catch (e) {
      this.failures.push(String(e));
      res.writeHead(500);
      res.end('{}');
    }
  });

  // Playwright controls the display clock. Fixed-date scenarios also need
  // the native Google request to cover the same dates on future test runs.
  private folder!: string;
  private syncDay?: string;
  async setSyncDay(day: string) {
    this.syncDay = day;
    await writeFile(path.join(this.folder, 'google-test.day'), day);
  }

  async phoneConsent(phone: Page, address: string) {
    const callback = address + 'google-return';
    const context = phone.context();
    const redirects: string[] = [];
    await context.route(/^https:\/\//, async (route) => {
      const url = new URL(route.request().url());
      if (url.origin === new URL(address).origin) return route.fallback();
      if (url.href === 'https://photos.google.com/picker/selection') {
        expect(route.request().headers().authorization).toBeUndefined();
        this.completedPick = true;
        return route.fulfill({
          status: 200,
          contentType: 'text/plain',
          body: 'Your selection is complete',
        });
      }
      if (url.origin + url.pathname !== 'https://accounts.google.com/o/oauth2/v2/auth')
        return route.abort();
      const query = url.searchParams;
      expect(query.get('client_id')).toBe(webClient.client_id);
      expect(query.get('response_type')).toBe('code');
      expect(query.get('code_challenge_method')).toBe('S256');
      expect(query.get('state')!.length).toBeGreaterThan(30);
      expect(query.get('redirect_uri')).toBe(callback);
      expect(query.get('access_type')).toBe(query.get('scope') === photosScope ? 'online' : 'offline');
      expect(url.toString()).not.toContain(webClient.client_secret);
      this.grant = query;
      this.scopes = query.get('scope')!;
      const redirect = new URL(callback);
      redirect.searchParams.set('state', query.get('state')!);
      redirects.push(redirect.href);
      if (this.signIn === 'deny') redirect.searchParams.set('error', 'access_denied');
      else redirect.searchParams.set('code', '4/test+code=');
      if (this.signIn === 'wrong-state') redirect.searchParams.set('state', 'other-browser');
      if (this.signIn === 'wait')
        return route.fulfill({ status: 200, contentType: 'text/plain', body: 'Waiting for consent' });
      // WebKit's Playwright adapter cannot synthesize an HTTP redirect.
      // Keep the test on the intercepted account page and navigate through
      // the same top-level callback, with the real return cookie and state.
      if (
        context.browser()?.browserType().name() === 'webkit' ||
        query.get('scope')?.endsWith('/calendar.calendarlist')
      ) {
        const target = redirect.href.replaceAll('&', '&amp;');
        return route.fulfill({
          status: 200,
          contentType: 'text/html',
          body: `<!doctype html><meta name="referrer" content="no-referrer"><meta http-equiv="refresh" content="0;url=${target}">`,
        });
      }
      return route.fulfill({ status: 303, headers: { location: redirect.href }, body: '' });
    });
    return redirects;
  }

  async start(folder: string) {
    this.folder = folder;
    this.server.listen(0, '127.0.0.1');
    await once(this.server, 'listening');
    const port = (this.server.address() as { port: number }).port;
    await writeFile(path.join(folder, 'google-test.port'), String(port));
    await writeFile(path.join(folder, 'google-client.json'), JSON.stringify(client));
  }
  async stop() {
    this.server.closeAllConnections();
    await new Promise<void>((resolve) => this.server.close(() => resolve()));
    expect(this.failures).toEqual([]);
  }

  async answer({ url, headers, method, body }: GoogleRequest): Promise<GoogleResponse | undefined> {
    const route = url.host + url.pathname;
    if (this.links[route]) {
      expect(method).toBe('GET');
      expect(headers.authorization).toBeUndefined();
      expect(headers.cookie).toBeUndefined();
      return this.links[route];
    }
    if (url.host === 'console.cloud.google.com' || url.host === 'myaccount.google.com') {
      expect(headers.authorization).toBeUndefined();
      expect(method).toBe('GET');
      expect(url.search).toBe('');
      return {};
    }
    if (route === 'accounts.google.com/o/oauth2/v2/auth') {
      const query = url.searchParams;
      expect(query.get('client_id')).toBe(client.installed.client_id);
      expect(query.get('response_type')).toBe('code');
      expect(query.get('code_challenge_method')).toBe('S256');
      expect(query.get('state')!.length).toBeGreaterThan(30);
      expect(query.get('redirect_uri')).toMatch(/^http:\/\/127\.0\.0\.1:\d+\/$/);
      expect(query.get('access_type')).toBe(
        [photosScope, createScope, sharingScope].includes(query.get('scope')!) ? 'online' : 'offline',
      );
      this.grant = query;
      this.scopes = query.get('scope')!;
      const redirect = new URL(query.get('redirect_uri')!);
      redirect.searchParams.set('state', query.get('state')!);
      if (this.signIn === 'wait') return {};
      if (this.signIn === 'wrong-state') {
        const altered = new URL(redirect);
        altered.searchParams.set('state', 'unrelated-tab');
        altered.searchParams.set('code', 'wrong-code');
        expect((await fetch(altered)).status).toBe(400);
      }
      if (this.signIn === 'deny') redirect.searchParams.set('error', 'access_denied');
      else redirect.searchParams.set('code', '4/test+code=');
      const response = await fetch(redirect);
      expect(response.ok).toBeTruthy();
      return {};
    }
    if (route === 'oauth2.googleapis.com/token') {
      expect(method).toBe('POST');
      const form = new URLSearchParams(body);
      const configuration = form.get('client_id') === webClient.client_id ? webClient : client.installed;
      expect(form.get('client_id')).toBe(configuration.client_id);
      expect(form.get('client_secret')).toBe(configuration.client_secret);
      if (form.get('grant_type') === 'refresh_token') {
        if (this.revoke) return { status: 400, data: { error: 'invalid_grant' } };
        const id = form.get('refresh_token')?.replace(/^fake-refresh-/, '');
        const granted = id && this.accountScopes.get(id);
        if (!granted) return { status: 400, data: { error: 'invalid_grant' } };
        return {
          data: {
            access_token: 'fake-access-' + id,
            token_type: 'Bearer',
            expires_in: 3600,
            scope: granted,
          },
        };
      }
      expect(form.get('grant_type')).toBe('authorization_code');
      expect(form.get('code')).toBe('4/test+code=');
      expect(form.get('redirect_uri')).toBe(this.grant!.get('redirect_uri'));
      expect(createHash('sha256').update(form.get('code_verifier')!).digest('base64url')).toBe(
        this.grant!.get('code_challenge'),
      );
      const online = this.grant!.get('access_type') === 'online';
      if (!online) this.accountScopes.set(this.account, this.scopes);
      return {
        data: {
          access_token: 'fake-access-' + this.account,
          expires_in: 3599,
          refresh_token: online ? undefined : 'fake-refresh-' + this.account,
          token_type: 'Bearer',
          scope: this.scopes,
        },
      };
    }
    if (route === 'photos.google.com/picker/selection') {
      expect(headers.authorization).toBeUndefined();
      this.completedPick = true;
      return {};
    }
    if (url.host === 'photospicker.googleapis.com' || url.host === 'lh3.googleusercontent.com') {
      expect(headers.authorization).toBe('Bearer fake-access-' + this.account);
      const id = 'pick-id';
      if (route === 'photospicker.googleapis.com/v1/sessions' && method === 'POST') {
        this.pickCount++;
        this.completedPick = false;
        expect(Number(JSON.parse(body).pickingConfig.maxItemCount)).toBeLessThanOrEqual(100);
        return {
          data: {
            id,
            pickerUri: 'https://photos.google.com/picker/selection',
            pollingConfig: { pollInterval: '0.25s', timeoutIn: '30s' },
          },
        };
      }
      if (route === 'photospicker.googleapis.com/v1/sessions/pick-id') {
        if (method === 'DELETE') return { data: {} };
        expect(method).toBe('GET');
        return {
          data: {
            id,
            mediaItemsSet: this.completedPick,
            pollingConfig: { pollInterval: '0.25s', timeoutIn: '25s' },
          },
        };
      }
      if (route === 'photospicker.googleapis.com/v1/mediaItems') {
        expect(url.searchParams.get('sessionId')).toBe(id);
        const items = this.photoNames.map((n, i) => ({
          id: 'item' + i,
          type: n === 'video' ? 'VIDEO' : 'PHOTO',
          mediaFile: {
            baseUrl: 'https://lh3.googleusercontent.com/' + n,
            mimeType: n === 'video' ? 'video/mp4' : 'image/jpeg',
            filename: 'personal-original.jpg',
          },
        }));
        return {
          data:
            url.searchParams.get('pageToken') === 'next+photos'
              ? { mediaItems: items.slice(1) }
              : {
                  mediaItems: items.slice(0, 1),
                  nextPageToken: items.length > 1 ? 'next+photos' : undefined,
                },
        };
      }
      if (route === 'lh3.googleusercontent.com/unavailable=w2300-h2300') return { status: 503 };
      const media = route.match(/^lh3\.googleusercontent\.com\/(lake|forest|peaks)=w2300-h2300$/);
      if (media?.[1] === 'forest') await this.holdForest;
      if (media) return { data: await readFile('assets/' + media[1] + '.jpg') };
    }
    if (url.host === 'www.googleapis.com' && this.expired > 0) {
      this.expired--;
      return {
        status: 401,
        data: { error: { code: 401, errors: [{ reason: 'authError', domain: 'global' }] } },
      };
    }
    const identity = headers.authorization?.replace(/^Bearer fake-access-/, '');
    const acl = route.match(
      /^www\.googleapis\.com\/calendar\/v3\/calendars\/([^/]+)\/acl(?:\/([^/]+))?$/,
    );
    if (acl) {
      const id = decodeURIComponent(acl[1]);
      expect(this.familyCalendars.some((c) => c.id === id)).toBeTruthy();
      if (method === 'GET') {
        const items = [...this.calendarRules]
          .filter(([key]) => key.startsWith(id + '/'))
          .map(([, r]) => r);
        return url.searchParams.has('pageToken')
          ? { data: { items } }
          : {
              data: {
                items: [
                  { id: 'owner', etag: '"1"', role: 'owner', scope: { type: 'user', value: identity } },
                ],
                nextPageToken: 'more',
              },
            };
      }
      const entry = body && JSON.parse(body);
      const ruleId = acl[2] ? decodeURIComponent(acl[2]) : 'user:' + entry.scope.value;
      const key = id + '/' + ruleId;
      const previous = this.calendarRules.get(key);
      if (method !== 'POST' && (!previous || headers['if-match'] !== previous.etag))
        return { status: 412 };
      if (method === 'DELETE') {
        this.calendarRules.delete(key);
        return { status: 204 };
      }
      expect(url.searchParams.get('sendNotifications')).toBe('true');
      expect(method).toBe(previous ? 'PUT' : 'POST');
      expect(entry.scope.type).toBe('user');
      const rule = { ...entry, id: ruleId, etag: previous ? '"updated"' : '"first"' };
      this.calendarRules.set(key, rule);
      return { data: rule };
    }
    if (route === 'www.googleapis.com/calendar/v3/calendars') {
      expect(method).toBe('POST');
      const { summary, timeZone } = JSON.parse(body);
      expect(timeZone).toBe(Intl.DateTimeFormat().resolvedOptions().timeZone);
      const entry = {
        id: 'family' + this.familyCalendars.length + '@group.calendar.google.com',
        summary,
        accessRole: 'owner',
      };
      this.familyCalendars.push(entry);
      if (this.loseCreationReply) return { status: 503 };
      return { data: { id: entry.id, summary, timeZone } };
    }
    const colorPath = route.match(
      /^www\.googleapis\.com\/calendar\/v3\/users\/me\/calendarList\/([^/]+)$/,
    );
    if (colorPath) {
      expect(method).toBe('PATCH');
      expect(url.searchParams.get('colorRgbFormat')).toBe('true');
      expect(headers['if-match']).toBe('"color-1"');
      const id = decodeURIComponent(colorPath[1]);
      if (id === this.failColor) return { status: 412 };
      const { backgroundColor } = JSON.parse(body);
      expect(JSON.parse(body)).toEqual({ backgroundColor });
      this.calendarColors.set(identity + '/' + id, backgroundColor);
      return { data: { id, backgroundColor } };
    }
    if (route === 'www.googleapis.com/calendar/v3/users/me/calendarList') {
      expect(method).toBe('GET');
      expect(identity).toMatch(/@example\.test$/);
      await this.holdRefresh;
      if (this.listFailure) return this.listFailure;
      return {
        data:
          url.searchParams.get('pageToken') === 'second/page'
            ? {
                items: [
                  ...this.familyCalendars.map((c) => ({
                    ...c,
                    etag: '"color-1"',
                    backgroundColor: this.calendarColors.get(identity + '/' + c.id),
                  })),
                  {
                    id: 'school@group.calendar.google.com',
                    summary: 'School calendar',
                    accessRole: 'reader',
                  },
                ],
              }
            : {
                items: [
                  {
                    id: this.incomplete === 'calendar' ? undefined : identity,
                    summary: 'Personal',
                    summaryOverride:
                      identity === 'alex@example.test' ? 'Alex’s calendar' : 'Devon’s calendar',
                    primary: true,
                    accessRole: this.personalRole,
                    etag: '"color-1"',
                    backgroundColor: this.calendarColors.get(identity + '/' + identity),
                  },
                ],
                nextPageToken: 'second/page',
              },
      };
    }
    const move = route.match(
      /^www\.googleapis\.com\/calendar\/v3\/calendars\/([^/]+)\/events\/([^/]+)\/move$/,
    );
    if (move) {
      const id = decodeURIComponent(move[1]);
      const eventId = decodeURIComponent(move[2]);
      const target = url.searchParams.get('destination')!;
      expect(method).toBe('POST');
      expect(identity).toBe(id);
      expect(body).toBe('');
      expect(url.searchParams.get('sendUpdates')).toBe('all');
      if (this.failWrite) return { status: this.failWrite };
      const entries = this.events[id];
      const event = this.series[eventId] ?? entries.find((e) => e.id === eventId);
      if (!event) return { status: 404 };
      if (headers['if-match'] !== event.etag) return { status: 412 };
      const moving = entries.filter((e) => e.id === eventId || e.recurringEventId === eventId);
      this.events[id] = entries.filter((e) => !moving.includes(e));
      (this.events[target] ??= []).push(...moving);
      return { data: { id: eventId, status: 'cancelled' } };
    }
    const instance = route.match(
      /^www\.googleapis\.com\/calendar\/v3\/calendars\/([^/]+)\/events\/([^/]+)$/,
    );
    if (instance) {
      const id = decodeURIComponent(instance[1]);
      expect(identity).toBe(id);
      const entries = this.events[id];
      const eventId = decodeURIComponent(instance[2]);
      const parent = this.series[eventId];
      if (parent) {
        if (method === 'GET') {
          await this.holdSeries;
          expect(url.searchParams.get('fields')).toContain('recurrence');
          return { data: parent };
        }
        expect(method).toBe('PATCH');
        if (headers['if-match'] !== parent.etag) return { status: 412 };
        const changed = { ...parent, ...JSON.parse(body), etag: '"series-2"' };
        this.series[eventId] = changed;
        this.events[id] = [
          ...entries.filter((e) => e.recurringEventId !== eventId),
          ...this.expandedSeries.map((e) => ({ ...e, recurringEventId: eventId })),
        ];
        return { data: changed };
      }
      const index = entries.findIndex((e) => e.id === eventId);
      const event = entries[index];
      if (!event) return { status: 404 };
      if (method === 'GET') return { data: event };
      if (headers['if-match'] !== event.etag) return { status: 412 };
      if (method === 'DELETE') {
        entries.splice(index, 1);
        return { status: 204 };
      }
      if (method === 'PATCH') {
        const changed = { ...event, ...JSON.parse(body), etag: '"7702"' };
        entries[index] = changed;
        return { data: changed };
      }
    }
    const eventPath = route.match(/^www\.googleapis\.com\/calendar\/v3\/calendars\/([^/]+)\/events$/);
    if (eventPath) {
      const id = decodeURIComponent(eventPath[1]);
      const school = id === 'school@group.calendar.google.com';
      if (!school && !this.familyCalendars.some((c) => c.id === id)) expect(identity).toBe(id);
      if (method === 'POST') {
        if (school) return { status: 403 };
        await this.holdWrite;
        if (this.failWrite) return { status: this.failWrite };
        const created = {
          ...JSON.parse(body),
          etag: '"1001"',
          status: 'confirmed',
          eventType: 'default',
          organizer: { self: true },
        };
        if (this.events[id]?.some((e) => e.id === created.id)) return { status: 409 };
        if (created.recurrence) {
          this.series[created.id] = created;
          (this.events[id] ??= []).push(
            ...this.expandedSeries.map((e) => ({ ...e, recurringEventId: created.id })),
          );
        } else (this.events[id] ??= []).push(created);
        return { data: created };
      }
      expect(method).toBe('GET');
      expect(url.searchParams.get('singleEvents')).toBe('true');
      expect(url.searchParams.get('orderBy')).toBe('startTime');
      const from = Date.parse(url.searchParams.get('timeMin')!);
      const until = Date.parse(url.searchParams.get('timeMax')!);
      const today = this.syncDay ? Date.parse(this.syncDay) : Date.now();
      expect(from).toBeLessThan(today);
      expect(until).toBeGreaterThan(today);
      const items = (this.events[id] ?? []).filter(
        (event) =>
          Date.parse(event.end.dateTime ?? event.end.date!) > from &&
          Date.parse(event.start.dateTime ?? event.start.date!) < until,
      );
      const token = url.searchParams.get('pageToken');
      if (token && this.failPage[id]) return { status: this.failPage[id] };
      const page = token ? items.slice(1) : items.slice(0, 1);
      return {
        data: {
          accessRole: school ? 'reader' : this.personalRole,
          items:
            this.incomplete === 'time' ? page.map((event) => ({ ...event, start: {}, end: {} })) : page,
          nextPageToken: items.length > 1 && !token ? 'more+events=' : undefined,
        },
      };
    }
  }
}

export type SampleEvent = {
  id: string;
  etag: string;
  summary: string;
  status: string;
  eventType: string;
  organizer: { self: boolean };
  start: { date?: string; dateTime?: string; timeZone?: string };
  end: { date?: string; dateTime?: string; timeZone?: string };
  location?: string;
  description?: string;
  locked?: boolean;
  recurringEventId?: string;
  recurrence?: string[];
  attendees?: { self?: boolean; responseStatus?: string }[];
};

export function sampleEvent(summary: string, day: string, hour?: number, id = 'abc123'): SampleEvent {
  const startDate = new Date(day + 'T00:00:00');
  const tomorrow = new Date(startDate);
  tomorrow.setDate(tomorrow.getDate() + 1);
  const endDay = [
    tomorrow.getFullYear(),
    String(tomorrow.getMonth() + 1).padStart(2, '0'),
    String(tomorrow.getDate()).padStart(2, '0'),
  ].join('-');
  const instant = (h: number) => {
    const time = new Date(startDate);
    time.setMinutes(Math.round(h * 60));
    return time.toISOString();
  };
  return {
    id,
    etag: '"7701"',
    summary,
    status: 'confirmed',
    eventType: 'default',
    organizer: { self: true },
    start: hour === undefined ? { date: day } : { dateTime: instant(hour) },
    end: hour === undefined ? { date: endDay } : { dateTime: instant(hour + 1) },
  };
}

export const test = windows.extend<{ google: GoogleExample }>({
  google: async ({ folder }, use) => {
    const sample = new GoogleExample();
    await sample.start(folder);
    try {
      await use(sample);
    } finally {
      await sample.stop();
    }
  },
});

export async function openCalendarSettings(p: Page) {
  await button(p, 'Settings').click();
  await setting(p, 'Google calendars');
  await expect(top(p)).toHaveAccessibleName('Google calendars');
}

export async function closeCalendarSettings(p: Page) {
  await action(p, 'Close').click();
  await expect(top(p)).toHaveAccessibleName('Settings');
  await action(p, 'Close').click();
}

export async function configure(p: Page) {
  await household(p);
  await openCalendarSettings(p);
  await action(p, 'Choose client file').click();
  await expect(action(p, 'Connect a Google account')).toBeEnabled();
}

export const photosScope = scope + 'photospicker.mediaitems.readonly';
export const calendarScopes = [scope + 'calendar.calendarlist.readonly', scope + 'calendar.events'];
export const createScope = calendarScopes[0] + ' ' + scope + 'calendar.app.created';
export const sharingScope = calendarScopes[0] + ' ' + scope + 'calendar.acls';

export async function showCalendar(p: Page, name: string, person = 'Everyone') {
  await action(p, 'Add ' + name).click();
  await top(p)
    .getByRole('group', { name: 'Show events for' })
    .getByRole('checkbox', { name: person, exact: true })
    .check();
  await action(p, 'Show calendar').click();
  await expect(top(p)).toHaveAccessibleName('Google calendars');
}

export async function connectCalendar(p: Page) {
  await configure(p);
  await action(p, 'Connect a Google account').click();
  await showCalendar(p, 'Alex’s calendar', 'Alex');
  await closeCalendarSettings(p);
}

export const connectedTest = test.extend<{ connected: void }>({
  connected: [
    async ({ calendar, google }, use) => {
      // Start the Google boundary before the app opens the native client file.
      expect(google.requests).toHaveLength(0);
      await connectCalendar(calendar.page);
      await use();
    },
    { auto: true },
  ],
});

export async function showSeededCalendar(p: Page, opening: 'Home' | 'Week') {
  if (opening === 'Home') await openCalendarSettings(p);
  else await p.getByRole('button', { name: /Google calendars/ }).click();
  await action(p, 'Choose client file').click();
  await action(p, 'Connect a Google account').click();
  await showCalendar(p, 'Alex’s calendar');
  if (opening === 'Home') await closeCalendarSettings(p);
  else await action(p, 'Close').click();
}
