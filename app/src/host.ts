import type { GoogleCommand, Connections } from './google.ts';
import type { GoogleSeries } from './domain/google-calendar.ts';
import type { FileInfo } from './domain/ledger.ts';
export type Workspace = 'family' | 'demo';
export type OnlineReader = 'openai' | 'claude';
export type ReaderChoice = OnlineReader | 'off';
export type ReaderStatus = 'missing' | 'signIn' | 'ready' | 'unavailable';
export type HostStatus = {
  workspace: Workspace;
  fullscreen: boolean;
  launchFullscreen: boolean;
  version: string;
  interrupted: boolean;
  adminPin: boolean;
  dedicated: boolean;
  firstRun: boolean;
  // Phone sharing was on when an automatic update closed the display.
  resumeSharing: boolean;
};
export type UpdateStatus = {
  supported: boolean;
  automatic: boolean;
  working: boolean;
  ready: string | null;
  hold: boolean;
  overdue: boolean;
  check: string | null;
  problem: string | null;
};
export type Snapshot = { key: string; updated: string };

export type HomeStatus = {
  ready: boolean;
  networks: { key: string; label: string; ip: string }[];
  address: null | {
    host: string;
    ip: string;
    expires: string | null;
    retry: string | null;
    connected: boolean;
    due: boolean;
    key: string | null;
  };
};

type RequestMap = {
  cookbookReader: [undefined, ReaderChoice];
  setCookbookReader: [{ key: ReaderChoice }, null];
  checkReader: [{ key: OnlineReader }, ReaderStatus];
  readerGuide: [{ key: OnlineReader }, null];
  readerSignIn: [{ key: OnlineReader }, null];
  hasHome: [undefined, boolean];
  homeStatus: [undefined, HomeStatus];
  dedicate: [{ value: boolean }, boolean];
  finishSetup: [undefined, null];
  updates: [{ key: 'status' | 'auto' | 'check' | 'on' | 'off' | 'install' }, UpdateStatus];
  activeHours: [undefined, null];
  networkSettings: [undefined, null];
  removeHome: [{ key: string }, null];
  stopHomeSetup: [undefined, null];
  reserveHome: [{ key: string; value: boolean }, string];
  prepareHome: [{ key: string; value: boolean }, string];
  voiceReady: [undefined, boolean];
  listenVoice: [{ key: string }, string];
  speakVoice: [{ key: string; content: string }, string];
  wakeVoice: [{ key: string }, string];
  stopVoice: [{ key: string }, null];
  mealIdea: [{ key: string; content: string }, string];
  interpretPage: [{ key: string; content: string }, string];
  readOnline: [{ key: string; content: string; provider: OnlineReader; value: true }, string];
  cancelRecipeHelp: [{ key: string }, null];
  beginGoogle: [
    { google: { key: string; content: 'calendars' | 'drive' | 'photos'; limit: number; index: number } },
    { status: 'googleReserved'; ticket: string; needsClient: boolean },
  ];
  reviewGoogle: [{ google: { key: string } }, import('./companion/protocol.ts').GoogleOptions];
  endPhoneConsent: [{ key: string }, null];
  beginPhoneColors: [
    { google: { key: string; email: string; replace: boolean } },
    { redirect: string; url?: string },
  ];
  phoneColorStatus: [{ key: string }, 'waiting' | 'expired' | 'canceled' | 'ready'];
  personalRead: [{ google: { key: string; file: string } }, import('./domain/day-sheet.ts').DaySheet];
  personalPublish: [{ google: { key: string; file: string; content: string } }, null];
  shoppingRead: [{ google: { key: string; file: string } }, string[][]];
  shoppingAppend: [{ google: { key: string; file: string; content: string } }, null];
  driveList: [{ google: { key: string } }, FileInfo[]];
  driveRead: [{ google: { key: string; file: string } }, string];
  driveAppend: [{ google: { key: string; file: string; content: string } }, FileInfo];
  drivePublish: [{ google: { key: string; content: string } }, FileInfo];
  checkPin: [{ key: string }, null];
  setPin: [{ key: string; content: string }, null];
  startLists: [{ key?: string; content?: string }, string];
  stopLists: [undefined, null];
  listsRunning: [undefined, boolean];
  startCompanion: [undefined, string];
  stopCompanion: [undefined, null];
  companionRunning: [undefined, boolean];
  companionReply: [{ key: string; content: string; iconTicket?: string }, null];
  claimPhonePhotos: [{ google: { key: string; limit: number } }, { count: number; skipped: number }];
  pickGooglePhotos: [{ google: { limit: number } }, { count: number; skipped: number }];
  downloadGooglePhoto: [{ google: { index: number } }, string];
  stageGooglePhoto: [{ google: { content: string } }, string];
  endGooglePhotos: [{ google: Record<string, never> }, null];
  cancelGoogle: [undefined, null];
  readSeries: [{ google: { key: string; eventId: string } }, GoogleSeries];
  google: [{ google: GoogleCommand }, Connections];
  status: [undefined, HostStatus];
  open: [{ workspace: Workspace; key?: string }, string | null];
  exists: [{ workspace: Workspace }, boolean];
  history: [{ workspace: Workspace }, Snapshot[]];
  save: [{ workspace: Workspace; content: string; launchFullscreen?: boolean }, null];
  activate: [{ workspace: Workspace }, null];
  editing: [{ value: boolean }, null];
  fullscreen: [{ value: boolean }, boolean];
  awake: [{ value: boolean }, boolean];
  picture: [{ content: string }, string];
  readPicture: [{ key: string }, string];
  export: [{ workspace: Workspace; keys: string[] }, boolean];
  import: [undefined, { workspace: Workspace; content: string } | null];
  restorePictures: [{ keys: string[] }, null];
  cancelImport: [undefined, null];
};

type Reply = { id: number; result: unknown; error: string | null };
interface WebView {
  postMessage(message: object): void;
  addEventListener(
    name: 'message',
    callback: (
      event: MessageEvent<Reply | Incoming | { voiceForeground: boolean } | { decoding: string }>,
    ) => void,
  ): void;
}

type Incoming = { companion: string; payload: string; iconTicket: string | null };
type IconCookie = { received: string | null; send?: string };
let receive: ((request: unknown, cookie: IconCookie) => Promise<unknown>) | undefined;
export function listenToPhones(handler: NonNullable<typeof receive>) {
  receive = handler;
  return () => {
    if (receive === handler) receive = undefined;
  };
}

async function replyToPhone({ companion: key, payload, iconTicket }: Incoming) {
  let content = '{"status":"retry"}';
  const cookie: IconCookie = { received: iconTicket };
  try {
    if (receive) content = JSON.stringify(await receive(JSON.parse(payload), cookie));
  } catch {
    // The companion never receives Windows paths or exception details.
    content = '{"status":"invalid"}';
  }
  await host('companionReply', { key, content, iconTicket: cookie.send });
}

const bridge = (window as Window & { chrome?: { webview?: WebView } }).chrome?.webview;
const pending = new Map<number, (message: Reply) => void>();
let requestId = 0;

export let voiceForeground = true;
bridge?.addEventListener('message', ({ data }) => {
  if ('voiceForeground' in data) {
    voiceForeground = data.voiceForeground;
    window.dispatchEvent(new Event('voice-foreground'));
    return;
  }
  if ('decoding' in data) {
    window.dispatchEvent(new CustomEvent('voice-decoding', { detail: data.decoding }));
    return;
  }
  if ('companion' in data) {
    void replyToPhone(data).catch(() => {});
    return;
  }
  const callback = pending.get(data.id);
  if (callback) {
    pending.delete(data.id);
    callback(data);
  }
});

export function host<K extends keyof RequestMap>(
  action: K,
  ...args: RequestMap[K][0] extends undefined ? [] : [RequestMap[K][0]]
): Promise<RequestMap[K][1]> {
  return new Promise((resolve, reject) => {
    if (!bridge) {
      reject(new Error('Open Family Calendar.exe to use your household dashboard.'));
      return;
    }
    const id = ++requestId;
    pending.set(id, ({ result, error }) => {
      if (error) reject(new Error(error));
      else resolve(result as RequestMap[K][1]);
    });
    try {
      bridge.postMessage({ id, action, ...args[0] });
    } catch (error) {
      pending.delete(id);
      reject(error);
    }
  });
}
