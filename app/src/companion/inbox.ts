import { interpretPage } from '../recipe-help.ts';
import { maxPhotos, maxRecipePages, recipePages } from '../domain/model.ts';
import type { ActiveApp } from '../context.ts';
import type { OnlineReader } from '../host.ts';
import { preparePicture, prepareCookbookPage, saveJpeg, jpegFromText } from '../pictures.ts';
import {
  chunkSize,
  fingerprint,
  type PhoneRequest,
  type PhoneResponse,
  type MediaUpload,
} from './protocol.ts';

type Part = Extract<PhoneRequest, { action: 'chunk' }>;
type Pending = {
  id: string;
  pages: string[][];
  expires: number;
  reader?: { controller: AbortController; reply: PhoneResponse };
};

// At most one unfinished upload per browser. Incomplete transfers disappear
// on stop, revoke or timeout and never enter a household save.
export class PhotoInbox {
  private transfers = new Map<string, Pending>();
  private expiry = new Map<string, number>();

  clear(key?: string) {
    for (const id of key ? [key] : this.transfers.keys()) {
      this.transfers.get(id)?.reader?.controller.abort();
      clearTimeout(this.expiry.get(id));
      this.expiry.delete(id);
      this.transfers.delete(id);
    }
  }

  receive(key: string, part: Part): PhoneResponse {
    let upload = this.transfers.get(key);
    if (part.page === 0 && part.sequence === 0) {
      this.clear(key);
      if (this.transfers.size >= 3) return { status: 'retry' };
      upload = { id: part.transfer, pages: [], expires: Date.now() + 300000 };
      this.transfers.set(key, upload);
      this.expiry.set(
        key,
        window.setTimeout(() => this.clear(key), 300000),
      );
    }
    if (
      !upload ||
      upload.reader ||
      upload.id !== part.transfer ||
      part.page > upload.pages.length ||
      Date.now() > upload.expires
    )
      return { status: 'invalid' };
    const page = (upload.pages[part.page] ??= []);
    if (
      part.sequence > page.length ||
      (part.sequence === page.length && part.sequence && page[part.sequence - 1].length !== chunkSize)
    )
      return { status: 'invalid' };
    if (page[part.sequence] && page[part.sequence] !== part.content) return { status: 'invalid' };
    page[part.sequence] = part.content;
    return { status: 'received' };
  }

  // A reading is temporary, private to this paired device, and never writes a
  // recipe. Polling through the normal channel keeps slow PCs responsive.
  // A repeated request returns the same reading and never sends a page twice.
  read(key: string, id: string, cancel: boolean, provider?: OnlineReader): PhoneResponse {
    const transfer = this.transfers.get(key);
    if (!transfer || id !== transfer.id || transfer.expires <= Date.now()) return { status: 'invalid' };
    if (cancel) {
      this.clear(key);
      return { status: 'saved' };
    }
    if (transfer.reader) return transfer.reader.reply;
    if (transfer.pages.length !== 1) return { status: 'invalid' };
    const reader: NonNullable<Pending['reader']> = {
      controller: new AbortController(),
      reply: { status: 'reading' },
    };
    transfer.reader = reader;
    const decode = async () => {
      const image = jpegFromText(transfer.pages[0].join(''));
      transfer.pages = [];
      if (image.size > 4 * 1024 * 1024) throw Error('Page too large.');
      // An online reading prepares its own copy just before sending it.
      const page = provider
        ? image
        : await preparePicture(new File([image], 'page.jpg', { type: 'image/jpeg' }));
      return interpretPage(page, reader.controller.signal, provider);
    };
    void decode()
      .then((text) => {
        reader.reply = { status: 'transcription', text };
      })
      .catch((error) => {
        const reason = error instanceof Error ? error.message : '';
        reader.reply = {
          status: reason.includes('Recipes pack')
            ? 'readerUnavailable'
            : reason.includes('No page was sent')
              ? 'readerSignIn'
              : reason.includes('confirm this page again')
                ? 'readerChanged'
                : 'readingFailed',
        };
      });
    return reader.reply;
  }

  async save(key: string, body: MediaUpload, app: ActiveApp): Promise<PhoneResponse> {
    if (body.action === 'addRecipe' && app.data.recipes.some((r) => r.id === body.transfer)) {
      this.clear(key);
      return { status: 'saved' };
    }
    const upload = this.transfers.get(key);
    if (
      !upload ||
      upload.reader ||
      upload.id !== body.transfer ||
      upload.pages.length !== body.count ||
      Date.now() > upload.expires
    )
      return { status: 'invalid' };
    if (
      body.action === 'addRecipe' &&
      app.data.recipes.flatMap(recipePages).length + body.count > maxRecipePages
    )
      return { status: 'full' };
    if (app.busy) return { status: 'retry' };
    const keys: string[] = [];
    let previous: PhoneResponse | undefined;
    // Stage clean JPEGs under the same write lock as local photo imports.
    // Resolve a lost acknowledgement even if that upload filled the last slot.
    const prepared = await app.task(async () => {
      for (const page of upload.pages) {
        const jpeg = jpegFromText(page.join(''));
        if (jpeg.size > 4 * 1024 * 1024) throw Error('Choose a smaller page.');
        const source = new File([jpeg], 'page.jpg', { type: 'image/jpeg' });
        const clean =
          body.action === 'addRecipe'
            ? (await prepareCookbookPage(source)).jpeg
            : await preparePicture(source);
        if (body.action === 'addPhoto') {
          const id = await fingerprint(await clean.arrayBuffer());
          const photo = app.data.photos.find((p) => p.id === id);
          if (photo) {
            previous = { status: photo.caption === body.caption ? 'saved' : 'differentCaption' };
            return;
          }
          if (app.album.length >= maxPhotos) {
            previous = { status: 'full' };
            return;
          }
        }
        if (this.transfers.get(key) !== upload) throw Error('Transfer stopped.');
        keys.push(await saveJpeg(clean));
      }
    });
    if (this.transfers.get(key) !== upload || !prepared) return { status: 'retry' };
    if (previous) {
      this.clear(key);
      return previous;
    }
    const saved = await app.change(
      (d) => {
        if (body.action === 'addPhoto') {
          if (!d.photos.length) d.preferences.showSamples = false;
          d.photos.push({ id: keys[0], caption: body.caption });
          return;
        }
        d.recipes.push({
          ...body.recipe,
          id: body.transfer,
          minutes: null,
          image: null,
          scan: keys[0],
          ...(keys.length > 1 ? { additionalScans: keys.slice(1) } : {}),
        });
      },
      body.action === 'addPhoto' ? 'Album photo received' : 'Recipe received',
    );
    if (this.transfers.get(key) === upload) this.clear(key);
    return { status: saved ? 'saved' : 'retry' };
  }
}
