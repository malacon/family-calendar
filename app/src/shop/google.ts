import { groceriesHeading, type RowStore } from '../domain/shared-groceries.ts';
import type { DayStore } from '../domain/day-sheet.ts';
import { validClient } from '../list-project.ts';
const scope = 'https://www.googleapis.com/auth/drive.file';
const files = 'https://www.googleapis.com/drive/v3/';
const identity = files + 'about?fields=user(permissionId)';
const sheets = 'https://sheets.googleapis.com/v4/spreadsheets';
const sheetType = 'application/vnd.google-apps.spreadsheet';
export const validKey = (id: string) => /^[a-zA-Z0-9_-]{1,256}$/.test(id);
export { validClient };
export type Setup = { clientId: string; apiKey: string };
type Grant = { token: string; expires: number; signal?: AbortSignal; account?: string };
type TokenResponse = { access_token?: string; expires_in?: string | number; scope?: string };
type Picker = {
  setAppId(id: string): Picker;
  setDeveloperKey(key: string): Picker;
  setOAuthToken(token: string): Picker;
  addView(view: string): Picker;
  setCallback(cb: (data: { action: string; docs?: { id?: string }[] }) => void): Picker;
  build(): { setVisible(show: boolean): void };
};
const sdk = window as Window & {
  google?: {
    accounts?: {
      oauth2: {
        initTokenClient(input: {
          client_id: string;
          scope: string;
          include_granted_scopes: false;
          callback: (r: TokenResponse) => void;
          error_callback: () => void;
        }): { requestAccessToken(): void };
      };
    };
    picker?: {
      PickerBuilder: new () => Picker;
      Action: { PICKED: string; CANCEL: string };
      ViewId: { SPREADSHEETS: string };
    };
  };
  gapi?: {
    load(
      name: string,
      options: { callback: () => void; onerror: () => void; timeout: number; ontimeout: () => void },
    ): void;
  };
};
export class NeedsConsent extends Error {}
const unavailable = 'Google could not connect. Check the network and this site’s Google setup.';
function script(url: string) {
  return new Promise<void>((resolve, reject) => {
    const tag = document.createElement('script');
    const fail = () => {
      tag.remove();
      reject(Error(unavailable));
    };
    const timer = setTimeout(fail, 15000);
    tag.onload = () => {
      clearTimeout(timer);
      resolve();
    };
    tag.onerror = () => {
      clearTimeout(timer);
      fail();
    };
    tag.src = url;
    document.head.append(tag);
  });
}
async function requestPermission(clientId: string): Promise<Grant> {
  if (!validClient(clientId)) throw Error('Enter a Web application client ID for this site.');
  if (!sdk.google?.accounts) await script('https://accounts.google.com/gsi/client');
  const api = sdk.google?.accounts?.oauth2;
  if (!api) throw Error(unavailable);
  if (navigator.userActivation && !navigator.userActivation.isActive)
    throw Error('Google is ready. Tap Continue with Google again to open the account chooser.');
  return new Promise((resolve, reject) => {
    const fail = () =>
      reject(Error('Sign-in canceled or blocked. Allow popups for this page and try again.'));
    const client = api.initTokenClient({
      client_id: clientId,
      scope,
      include_granted_scopes: false,
      callback: (r) => {
        const seconds = Number(r.expires_in);
        if (
          !r.access_token ||
          !Number.isFinite(seconds) ||
          seconds <= 0 ||
          !r.scope?.split(' ').includes(scope)
        )
          return fail();
        resolve({ token: r.access_token, expires: Date.now() + Math.max(1, seconds - 30) * 1000 });
      },
      error_callback: fail,
    });
    client.requestAccessToken();
  });
}
export async function choose(sheet: Setup, auth: Grant): Promise<string | undefined> {
  if (!sdk.gapi) await script('https://apis.google.com/js/api.js');
  if (!sdk.gapi) throw Error(unavailable);
  const pickerLoader = sdk.gapi;
  await new Promise<void>((resolve, reject) => {
    const failed = () =>
      reject(Error('Google Picker could not load. Check the Picker API and browser key.'));
    pickerLoader.load('picker', {
      callback: resolve,
      onerror: failed,
      timeout: 15000,
      ontimeout: failed,
    });
  });
  const api = sdk.google?.picker;
  if (!api) throw Error(unavailable);
  return new Promise((resolve, reject) => {
    new api.PickerBuilder()
      .setAppId(sheet.clientId.split('-')[0])
      .setDeveloperKey(sheet.apiKey)
      .setOAuthToken(auth.token)
      .addView(api.ViewId.SPREADSHEETS)
      .setCallback((data) => {
        if (data.action === api.Action.CANCEL) return resolve(undefined);
        if (data.action !== api.Action.PICKED) return;
        const id = data.docs?.[0]?.id;
        if (id && validKey(id)) resolve(id);
        else reject(Error('Choose one spreadsheet.'));
      })
      .build()
      .setVisible(true);
  });
}
async function googleJson(auth: Grant, url: string, body?: unknown) {
  if (
    !(url.startsWith(files) || url === sheets || url.startsWith(sheets + '/')) ||
    Date.now() >= auth.expires
  )
    throw new NeedsConsent('Sign in again to resume.');
  auth.signal?.throwIfAborted();
  const control = new AbortController();
  const cancel = () => control.abort();
  auth.signal?.addEventListener('abort', cancel, { once: true });
  const timer = setTimeout(() => control.abort(), 16000);
  try {
    const response = await fetch(url, {
      method: body === undefined ? 'GET' : 'POST',
      redirect: 'error',
      credentials: 'omit',
      cache: 'no-store',
      referrerPolicy: 'no-referrer',
      headers: {
        Authorization: 'Bearer ' + auth.token,
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: control.signal,
    });
    const denied = response.status === 403 || response.status === 404;
    // A removed invitation must not disconnect an unrelated sheet. A
    // denied account lookup, by contrast, affects the entire session.
    if (denied && url !== identity) {
      await driveAccount(auth);
      throw Error('Check editor access to this file and the enabled APIs. Changes stay here.');
    }
    if (response.status === 401 || denied)
      throw new NeedsConsent(
        'Check your Google account, editor access and enabled APIs. Changes are kept here.',
      );
    if (response.status === 429) throw Error('Google is busy. Waiting before retrying.');
    if (!response.ok) throw Error(unavailable);
    const data = await response.text();
    if (data.length > 16 * 1024 * 1024) throw Error('This file is too large to open here.');
    try {
      return JSON.parse(data);
    } catch {
      throw Error('Google returned an unreadable response.');
    }
  } finally {
    auth.signal?.removeEventListener('abort', cancel);
    clearTimeout(timer);
  }
}
async function driveAccount(grant: Grant): Promise<string> {
  const account = (await googleJson(grant, identity)).user?.permissionId;
  if (typeof account !== 'string' || !validKey(account) || (grant.account && grant.account !== account))
    throw new NeedsConsent('Could not verify the current Drive account.');
  return account;
}
export async function signIn(clientId: string) {
  const grant = await requestPermission(clientId);
  return { ...grant, account: await driveAccount(grant) };
}
export async function createSheet(auth: Grant) {
  const result = await googleJson(auth, sheets, {
    properties: { title: 'Family Calendar · Groceries' },
    sheets: [
      {
        properties: { title: 'Groceries' },
        data: [{ rowData: [{ values: [{ userEnteredValue: { stringValue: groceriesHeading } }] }] }],
      },
    ],
  });
  if (typeof result?.spreadsheetId !== 'string' || !validKey(result.spreadsheetId))
    throw Error('Check Drive before creating another sheet.');
  return result.spreadsheetId as string;
}
export async function checkSheet(auth: Grant, id: string, kind = 'shopping') {
  if (!validKey(id)) throw Error('Choose a shopping sheet.');
  const file = await googleJson(
    auth,
    files +
      'files/' +
      id +
      '?fields=id,version,mimeType,trashed,capabilities(canEdit,canShare),ownedByMe,writersCanShare,permissions(id,type,role,deleted)',
  );
  if (file.id !== id || file.mimeType !== sheetType || file.trashed || !file.capabilities?.canEdit)
    throw Error('Choose a ' + kind + ' sheet you can edit.');
  // Drive only includes the complete permission list for people who can
  // share the file. For a restricted editor the owner enforces this check.
  const people: { type?: string; id?: string; deleted?: boolean; role?: string }[] | undefined =
    file.permissions;
  if (people !== undefined || file.ownedByMe || file.capabilities.canShare) {
    if (
      !Array.isArray(people) ||
      people.filter((p) => p?.role === 'owner').length !== 1 ||
      people.some((p) => p?.type !== 'user' || !p.id || !validKey(p.id) || p.deleted)
    )
      throw Error('Set Drive access to Restricted and share only with named people. Changes stay here.');
    if (
      kind === 'personal' &&
      (people.length > 2 || people.some((p) => p.role !== 'owner' && p.role !== 'writer'))
    )
      throw Error('A personal sheet can have only the owner and one editor.');
  }
  if (kind === 'personal' && file.writersCanShare !== false)
    throw Error('Ask the owner to turn off sharing by editors for this personal sheet.');
  // Drive version is an int64 string. Coercing it to a JS number can hide an edit.
  const version =
    typeof file.version === 'string' && /^\d{1,20}$/.test(file.version) ? file.version : undefined;
  return { owner: !!file.ownedByMe, version };
}
export function sharedRows(auth: Grant, id: string): RowStore {
  if (!validKey(id)) throw Error('Choose a shopping sheet.');
  const table = sheets + '/' + id + '/values/Groceries!A1:A';
  return {
    read: async () => {
      const result = await googleJson(auth, table + '?valueRenderOption=FORMULA');
      return result?.values;
    },
    append: appendRows(auth, id, table),
  };
}
function appendRows(auth: Grant, id: string, table: string, kind = 'shopping') {
  return async (values: string[][]) => {
    await checkSheet(auth, id, kind);
    const result = await googleJson(
      auth,
      table + ':append?valueInputOption=RAW&insertDataOption=INSERT_ROWS',
      { values },
    );
    if (result?.spreadsheetId !== id || result?.updates?.updatedRows !== values.length)
      throw Error('Waiting for confirmation from Drive.');
  };
}

export function dayRows(auth: Grant, id: string): DayStore {
  if (!validKey(id)) throw Error('Choose a personal sheet.');
  const table = sheets + '/' + id + '/values';
  return {
    async read() {
      const result = await googleJson(
        auth,
        table + ':batchGet?ranges=Plan!A1&ranges=Checks!A1:A&valueRenderOption=FORMULA',
      );
      if (result?.spreadsheetId !== id || result?.valueRanges?.length !== 2)
        throw Error('Choose a Family Calendar personal sheet.');
      return { plan: result.valueRanges[0]?.values?.[0]?.[0], rows: result.valueRanges[1]?.values };
    },
    append: appendRows(auth, id, table + '/Checks!A1:A', 'personal'),
  };
}
