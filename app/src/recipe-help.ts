import { host, type OnlineReader } from './host.ts';
import { jpegText, preparePicture } from './pictures.ts';
import { reviewablePage } from './domain/interpretation.ts';

export async function interpretPage(picture: Blob, signal: AbortSignal, provider?: OnlineReader) {
  const key = crypto.randomUUID();
  const stop = () => void host('cancelRecipeHelp', { key }).catch(() => {});
  // Re-encode even a saved page. A picture from an older backup could still
  // contain a camera comment or location metadata.
  const copy = provider
    ? await preparePicture(new File([picture], 'page.jpg', { type: 'image/jpeg' }))
    : picture;
  const content = await jpegText(copy);
  signal.throwIfAborted();
  signal.addEventListener('abort', stop, { once: true });
  try {
    const reply = provider
      ? await host('readOnline', { key, content, provider, value: true })
      : await host('interpretPage', { key, content });
    signal.throwIfAborted();
    return reviewablePage(reply);
  } finally {
    signal.removeEventListener('abort', stop);
  }
}
