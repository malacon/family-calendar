import { jpegText } from '../pictures.ts';
import { chunkSize, type PhoneRequest, type PhoneResponse, type MediaUpload } from './protocol.ts';

export async function exchange(request: PhoneRequest): Promise<PhoneResponse> {
  const response = await fetch('/exchange', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(request),
    signal: AbortSignal.timeout(18000),
    redirect: 'error',
  });
  if (!response.ok) throw Error('Connection interrupted.');
  return response.json();
}

export class UnconfirmedSave extends Error {}

async function sendPages(
  pages: Blob[],
  request: Pick<MediaUpload, 'transfer' | 'token'>,
  progress: (s: string) => void,
  signal?: AbortSignal,
) {
  const { transfer, token } = request;
  for (const [page, image] of pages.entries()) {
    const payload = await jpegText(image);
    for (let offset = 0; offset < payload.length; offset += chunkSize) {
      signal?.throwIfAborted();
      progress(
        'Sending ' +
          (page + 1) +
          ' of ' +
          pages.length +
          ' · ' +
          Math.floor((offset / payload.length) * 100) +
          '%',
      );
      const reply = await exchange({
        action: 'chunk',
        token,
        transfer,
        page,
        sequence: offset / chunkSize,
        content: payload.slice(offset, offset + chunkSize),
      });
      if (reply.status !== 'received') return reply.status;
    }
  }
  return 'received' as const;
}

export async function readOnDisplay(
  page: Blob,
  token: string,
  signal: AbortSignal,
  progress: (s: string) => void,
) {
  const transfer = crypto.randomUUID();
  const stop = () => void exchange({ action: 'cancelReading', token, transfer }).catch(() => {});
  signal.addEventListener('abort', stop, { once: true });
  try {
    const result = await sendPages([page], { token, transfer }, progress, signal);
    if (result !== 'received') throw Error('Check photo permission and sharing on the display.');
    progress('Reading privately on the display. This can take a few minutes…');
    for (;;) {
      signal.throwIfAborted();
      const reply = await exchange({ action: 'readPage', transfer, token });
      signal.throwIfAborted();
      if (reply.status === 'transcription') return reply.text;
      if (reply.status === 'readerUnavailable')
        throw Error(
          'Set up the offline Recipes pack on the display first. The printed reader is still available.',
        );
      if (reply.status !== 'reading')
        throw Error('The display couldn’t read this page. Check sharing and try again.');
      await new Promise((resolve) => setTimeout(resolve, 1200));
    }
  } finally {
    signal.removeEventListener('abort', stop);
    stop();
  }
}

export async function upload(pages: Blob[], request: MediaUpload, progress: (s: string) => void) {
  const status = await sendPages(pages, request, progress);
  if (status !== 'received') return status;
  progress('Saving on the display…');
  try {
    return (await exchange(request)).status;
  } catch {
    // The display might have committed this transfer. A retry must use
    // the identical pages, metadata and transfer ID.
    throw new UnconfirmedSave();
  }
}
