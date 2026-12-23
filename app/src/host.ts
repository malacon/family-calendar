import type { GoogleCommand, Connections } from './google.ts';
import type { GoogleSeries } from './domain/google-calendar.ts';
export type Workspace = 'family' | 'demo';
export type HostStatus = {
  workspace: Workspace;
  fullscreen: boolean;
  launchFullscreen: boolean;
  version: string;
  interrupted: boolean;
};
export type Snapshot = { key: string; updated: string };

type RequestMap = {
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
  export: [{ workspace: Workspace; keys: string[] }, boolean];
  import: [undefined, { workspace: Workspace; content: string } | null];
  restorePictures: [{ keys: string[] }, null];
  cancelImport: [undefined, null];
};

type Reply = { id: number; result: unknown; error: string | null };
interface WebView {
  postMessage(message: object): void;
  addEventListener(name: 'message', callback: (event: MessageEvent<Reply>) => void): void;
}

const bridge = (window as Window & { chrome?: { webview?: WebView } }).chrome?.webview;
const pending = new Map<number, (message: Reply) => void>();
let requestId = 0;

bridge?.addEventListener('message', ({ data }) => {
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
