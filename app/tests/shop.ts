import { createServer } from 'node:http';
import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
import type { AddressInfo } from 'node:net';
import { expect, type Browser, type BrowserContext, type Page } from '@playwright/test';
import { button } from './windows/fixtures.ts';

export const phoneOptions = {
  proxy: { server: 'http://127.0.0.1:1', bypass: '127.0.0.1,localhost' },
  hasTouch: true,
  viewport: { width: 360, height: 740 },
};

// Only static shopper files. The household has no API or Windows listener here.
// Each context receives a different short-lived grant at the Google boundary.
export async function shoppingCloud(grantSeconds = 3600) {
  const mime: Record<string, string> = {
    html: 'text/html',
    js: 'text/javascript',
    css: 'text/css',
    png: 'image/png',
    svg: 'image/svg+xml',
    webmanifest: 'application/manifest+json',
    json: 'application/json',
  };
  const web = createServer(async (req, res) => {
    const f = req.url === '/shop/' ? 'index.html' : (req.url?.replace(/^\/shop\//, '') ?? '');
    if (!/^[\w.-]+$/.test(f) || !mime[f.split('.').at(-1)!]) {
      res.writeHead(404).end();
      return;
    }
    try {
      const body =
        f === 'config.json'
          ? JSON.stringify({
              clientId: '12345-household.apps.googleusercontent.com',
              apiKey: 'AIza' + 'x'.repeat(35),
            })
          : await readFile('build/shop/' + f);
      res
        .writeHead(200, {
          'Content-Type': mime[f.split('.').at(-1)!],
          'Content-Security-Policy':
            "frame-src 'none'; connect-src 'self' https://www.googleapis.com https://sheets.googleapis.com;",
        })
        .end(body);
    } catch {
      res.writeHead(404).end();
    }
  });
  web.listen(0, '127.0.0.1');
  await once(web, 'listening');
  const origin = 'http://127.0.0.1:' + (web.address() as AddressInfo).port;
  const notes: string[] = [];
  const sheets = {
    id: 'weekly-food',
    rows: [['Family Calendar groceries 1']],
    lost: false,
    revoked: false,
    version: undefined as string | undefined,
    checks: 0,
    downloads: 0,
    blocked: new Map<string, number>(),
    publicLink: false,
    waitForRead: undefined as (() => Promise<void>) | undefined,
    created: false,
    switchAccount: false,
    offlineAccounts: new Set<string>(),
    readers: new Set<string>(),
    writers: new Set<string>(),
  };
  const pages: Page[] = [];
  async function phone(
    browser: Browser | BrowserContext,
    user: string,
    personal?: { id: string; plan: string; rows: string[][] },
    startUrl = origin + '/shop/',
  ) {
    const p = 'browserType' in browser ? await browser.newPage(phoneOptions) : await browser.newPage();
    pages.push(p);
    p.setDefaultTimeout(10000);
    p.on('pageerror', (e) => notes.push(e.message));
    const access = 'sample-private-' + user;

    const identity =
      'window.google={accounts:{oauth2:{initTokenClient:o=>({requestAccessToken:()=>{if(o.client_id!=="12345-household.apps.googleusercontent.com" || o.scope!=="https://www.googleapis.com/auth/drive.file" || o.include_granted_scopes!==false)throw Error("Unexpected grant");o.callback({access_token:' +
      JSON.stringify(access) +
      ',scope:o.scope,expires_in:' +
      JSON.stringify(grantSeconds) +
      '})}})}}};';
    const picker =
      'window.gapi={load:(n,o)=>{const P=google.picker={Action:{PICKED:"picked",CANCEL:"cancel"},ViewId:{SPREADSHEETS:"sheets"},PickerBuilder:class {setAppId(k){this.app=k;return this}setDeveloperKey(k){this.key=k;return this}setOAuthToken(t){this.token=t;return this}addView(v){return this}setCallback(cb){this.cb=cb;return this}build(){if(this.app!=="12345"||!this.key||!this.token)throw Error("Picker credentials");return {setVisible:()=>this.cb({action:"picked",docs:[{id:' +
      JSON.stringify(personal?.id ?? sheets.id) +
      '}]})}}}};(o.callback||o)()}}';
    async function replyTo(
      href: string,
      method: string,
      authorization: string | undefined,
      body?: string | null,
    ) {
      const url = new URL(href),
        full = url.origin + url.pathname;
      const reply = (json: unknown, status = 200) => ({ json, status });
      if (method === 'OPTIONS') return reply({});
      if (authorization !== 'Bearer ' + access) {
        notes.push('Unexpected grant for ' + url.hostname);
        return reply({}, 401);
      }
      if (sheets.offlineAccounts.has(user)) return undefined;
      if (sheets.revoked) return reply({}, 403);
      for (const [id, status] of sheets.blocked) {
        if (
          full === 'https://www.googleapis.com/drive/v3/files/' + id ||
          full.startsWith('https://sheets.googleapis.com/v4/spreadsheets/' + id + '/')
        )
          return reply({}, status);
      }
      if (full === 'https://www.googleapis.com/drive/v3/about')
        return reply({ user: { permissionId: sheets.switchAccount ? 'other-account' : 'id-' + user } });
      if (personal) {
        if (full === 'https://www.googleapis.com/drive/v3/files/' + personal.id)
          return reply({
            id: personal.id,
            ownedByMe: user === 'parent',
            writersCanShare: false,
            permissions: user === 'parent' ? [{ type: 'user', role: 'owner', id: 'parent' }] : undefined,
            mimeType: 'application/vnd.google-apps.spreadsheet',
            trashed: false,
            capabilities: { canEdit: true },
          });
        const endpoint = 'https://sheets.googleapis.com/v4/spreadsheets/' + personal.id + '/values';
        if (
          full === endpoint + ':batchGet' &&
          url.searchParams.getAll('ranges').join(',') === 'Plan!A1,Checks!A1:A' &&
          url.searchParams.get('valueRenderOption') === 'FORMULA'
        )
          return reply({
            spreadsheetId: personal.id,
            valueRanges: [{ values: [[personal.plan]] }, { values: personal.rows }],
          });
        if (
          decodeURIComponent(full) === endpoint + '/Checks!A1:A:append' &&
          url.searchParams.get('valueInputOption') === 'RAW' &&
          url.searchParams.get('insertDataOption') === 'INSERT_ROWS'
        ) {
          const changes = JSON.parse(body!).values as string[][];
          personal.rows.push(...changes);
          if (sheets.lost) {
            sheets.lost = false;
            return undefined;
          }
          return reply({ spreadsheetId: personal.id, updates: { updatedRows: changes.length } });
        }
      }
      if (full === 'https://sheets.googleapis.com/v4/spreadsheets' && method === 'POST') {
        const first = JSON.parse(body!).sheets?.[0];
        if (
          first?.properties?.title !== 'Groceries' ||
          first?.data?.[0]?.rowData[0].values[0].userEnteredValue.stringValue !==
            'Family Calendar groceries 1'
        )
          return reply({}, 400);
        sheets.created = true;
        return reply({ spreadsheetId: sheets.id });
      }
      if (full === 'https://www.googleapis.com/drive/v3/files/' + sheets.id) {
        sheets.checks++;
        return reply({
          id: sheets.id,
          version: url.searchParams.get('fields')?.split(',').includes('version')
            ? sheets.version
            : undefined,
          ownedByMe: user === 'parent',
          permissions: [
            { type: 'user', role: 'owner', id: 'parent' },
            { type: sheets.publicLink ? 'anyone' : 'user', role: 'writer', id: 'member' },
          ],
          mimeType: 'application/vnd.google-apps.spreadsheet',
          trashed: false,
          capabilities: { canEdit: true },
        });
      }
      if (full.startsWith('https://sheets.googleapis.com/v4/spreadsheets/' + sheets.id + '/values/')) {
        if (method === 'GET') {
          sheets.downloads++;
          sheets.readers.add(user);
          await sheets.waitForRead?.();
          return reply({ values: sheets.rows });
        }
        if (
          method === 'POST' &&
          url.pathname.endsWith(':append') &&
          url.searchParams.get('valueInputOption') === 'RAW' &&
          url.searchParams.get('insertDataOption') === 'INSERT_ROWS'
        ) {
          const rows = JSON.parse(body!).values as string[][];
          sheets.writers.add(user);
          sheets.rows.push(...rows);
          if (sheets.lost) {
            sheets.lost = false;
            return undefined;
          }
          return reply({ spreadsheetId: sheets.id, updates: { updatedRows: rows.length } });
        }
      }
      notes.push('Unexpected request ' + full);
      return reply({}, 404);
    }

    // Edge and Firefox load scripts and exercise CORS against intercepted URLs.
    // WebKit can bypass Playwright network interception when a worker controls
    // the page. Use the same fake SDK and API at fetch there. Keep the dead
    // outbound proxy and the real service worker.
    if (p.context().browser()?.browserType().name() !== 'webkit') {
      await p.context().route(/^https:\/\//, async (r) => {
        const req = r.request();
        // In a home HTTPS test the installer and its worker are real. Mock
        // only the Google boundary. No launcher can supply a customer URL.
        if (req.url().startsWith(startUrl)) return r.fallback();
        const full = req.url().split('?')[0];
        if (full === 'https://accounts.google.com/gsi/client')
          return r.fulfill({ contentType: 'text/javascript', body: identity });
        if (full === 'https://apis.google.com/js/api.js')
          return r.fulfill({ contentType: 'text/javascript', body: picker });
        const response = await replyTo(
          req.url(),
          req.method(),
          req.headers().authorization,
          req.postData(),
        );
        if (!response) return r.abort();
        return r.fulfill({
          ...response,
          headers: {
            'access-control-allow-origin': new URL(startUrl).origin,
            'access-control-allow-methods': 'GET,POST,OPTIONS',
            'access-control-allow-headers': 'authorization,content-type',
          },
        });
      });
    } else {
      await p.exposeFunction('calendarTestGoogle', replyTo);
      await p.addInitScript({ content: identity + '\n' + picker });
      await p.addInitScript(() => {
        const original = window.fetch.bind(window);
        window.fetch = async (input, init) => {
          if (typeof input !== 'string' || !input.startsWith('https://')) return original(input, init);
          init?.signal?.throwIfAborted();
          if (!navigator.onLine) throw new TypeError('Offline');
          const api = Reflect.get(window, 'calendarTestGoogle') as typeof replyTo;
          const result = await api(
            input,
            init?.method || 'GET',
            new Headers(init?.headers).get('authorization') ?? undefined,
            init?.body?.toString(),
          );
          init?.signal?.throwIfAborted();
          if (!result) throw new TypeError('Connection lost');
          return Response.json(result.json, { status: result.status });
        };
      });
    }
    const start = await p.goto(startUrl);
    expect(start?.status()).toBe(200);
    return p;
  }
  async function stopHosting() {
    if (!web.listening) return;
    const closed = new Promise<void>((resolve) => web.close(() => resolve()));
    web.closeAllConnections();
    await closed;
  }
  return {
    sheets,
    phone,
    origin,
    stopHosting,
    async close() {
      await Promise.all(pages.filter((p) => !p.isClosed()).map((p) => p.context().close()));
      await stopHosting();
      expect(notes).toEqual([]);
    },
  };
}

export async function openSheet(p: Page) {
  await button(p, 'Continue with Google').click();
  await expect(button(p, 'Choose shopping sheet').or(p.getByRole('alert'))).toHaveText(
    'Choose shopping sheet',
  );
  await button(p, 'Choose shopping sheet').click();
  await button(p, 'Use this shopping sheet').click();
  await expect(p.getByRole('heading', { name: 'Groceries' })).toBeVisible();
}
