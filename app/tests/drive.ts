import { expect } from '@playwright/test';
import type { GoogleExample, GoogleRequest, GoogleResponse } from './google.ts';

type FileInfo = {
  name: string;
  id: string;
  version: string;
  mimeType: string;
  parents: string[];
  trashed: boolean;
};
export class DriveExample {
  files = new Map<string, { meta: FileInfo; contents: string }>();
  folder = 'household-folder';
  writes = 0;
  reads = 0;
  failure = 0;
  owned = true;
  created = 0;
  revokeOnce = false;
  loseFirstReport = false;
  reservations = 0;
  constructor(google: GoogleExample) {
    const previous = google.answer.bind(google);
    google.answer = async (req) => {
      const { url } = req;
      if (url.host === 'www.googleapis.com' && /^\/(upload\/)?drive\/v3\/files/.test(url.pathname)) {
        expect(req.headers.authorization).toBe('Bearer fake-access-' + google.account);
        return this.drive(req);
      }
      return previous(req);
    };
  }
  get report() {
    return [...this.files.values()].find((f) => f.meta.name === 'Groceries.md')?.contents ?? '';
  }
  get changes() {
    return [...this.files.values()].filter((f) => f.meta.mimeType === 'application/json');
  }
  add(name: string, mimeType: string, contents: string, id = 'file-' + (this.files.size + 1)) {
    const meta = { id, name, version: '1', mimeType, parents: [this.folder], trashed: false };
    this.files.set(id, { meta, contents });
    return meta;
  }
  drive({ url, headers, method, body }: GoogleRequest): GoogleResponse {
    if (this.failure) return { status: this.failure };
    if (this.revokeOnce) {
      this.revokeOnce = false;
      return { status: 401 };
    }
    const file = url.pathname.split('/files/')[1];
    if (method === 'POST' && url.pathname === '/drive/v3/files') {
      this.created++;
      const folder = JSON.parse(body);
      expect(folder.mimeType).toBe('application/vnd.google-apps.folder');
      expect(folder.name).toContain('Family Calendar');
      return { data: { ...folder, id: this.folder, trashed: false } };
    }
    if (method === 'GET' && file === 'generateIds') {
      expect(url.searchParams.get('count')).toBe('1');
      return { data: { ids: ['reserved-' + ++this.reservations], space: 'drive' } };
    }
    if (method === 'GET' && file === this.folder)
      return {
        data: {
          id: file,
          mimeType: 'application/vnd.google-apps.folder',
          trashed: false,
          ownedByMe: this.owned,
        },
      };
    if (method === 'GET' && !file) {
      expect(url.searchParams.get('q')).toContain("'" + this.folder + "' in parents");
      expect(url.searchParams.get('q')).toContain('trashed = false');
      return { data: { files: [...this.files.values()].map((f) => f.meta) } };
    }
    if (method === 'GET' && file) {
      expect(url.searchParams.get('alt')).toBe('media');
      this.reads++;
      return { data: JSON.parse(this.files.get(file)!.contents) };
    }
    if (method === 'POST' && url.pathname === '/upload/drive/v3/files') {
      expect(url.searchParams.get('uploadType')).toBe('multipart');
      const type = headers['content-type']!;
      expect(type).toContain('multipart/related');
      const boundary = /boundary="?([^";]+)/.exec(type)![1];
      const parts = body.split('--' + boundary);
      const section = (i: number) =>
        parts[i].split('\r\n\r\n').slice(1).join('\r\n\r\n').replace(/\r\n$/, '');
      const meta = JSON.parse(section(1));
      expect(meta.parents).toEqual([this.folder]);
      this.writes++;
      if (meta.id && this.files.has(meta.id)) return { status: 409 };
      const data = this.add(meta.name, meta.mimeType, section(2), meta.id);
      if (meta.name === 'Groceries.md' && this.loseFirstReport) {
        this.loseFirstReport = false;
        return { status: 503 };
      }
      return { data };
    }
    if (method === 'PATCH' && file) {
      const target = this.files.get(file)!;
      expect(target.meta.name).toBe('Groceries.md');
      expect(url.searchParams.get('uploadType')).toBe('media');
      target.contents = body;
      target.meta.version = String(Number(target.meta.version) + 1);
      this.writes++;
      return { data: target.meta };
    }
    throw Error('Unexpected Drive request ' + method + ' ' + url.pathname);
  }
}
