import { host } from './host.ts';
import { preparePicture, saveJpeg } from './pictures.ts';
import type { ActiveApp } from './context.ts';
import { maxPhotos } from './domain/model.ts';

export async function importPhotos(
  app: Pick<ActiveApp, 'data' | 'album' | 'google'>,
  replace: boolean,
  status: (text: string) => void,
  canceled: () => boolean,
  key?: string,
) {
  const { google, data, album } = app;
  const limit = maxPhotos - (replace ? data.photos.length : album.length);
  let acquired = false;
  try {
    const selection = key
      ? await host('claimPhonePhotos', { google: { key, limit } })
      : await host('pickGooglePhotos', { google: { limit } });
    acquired = true;
    const ids = new Set((replace ? data.photos : album).map((p) => p.id));
    const keys: string[] = [];
    let skipped = selection.skipped,
      duplicates = 0;
    for (let index = 0; index < selection.count; index++) {
      if (canceled()) throw Error('Selection canceled.');
      status('Preparing photo ' + (index + 1) + ' of ' + selection.count + '…');
      const encoded = await host('downloadGooglePhoto', { google: { index } });
      const bytes = Uint8Array.from(atob(encoded), (v) => v.charCodeAt(0));
      let image: Blob;
      try {
        image = await preparePicture(new File([bytes], 'selection.jpg', { type: 'image/jpeg' }));
      } catch {
        if (replace) throw Error('One image could not be opened. Your earlier selection is unchanged.');
        skipped++;
        continue;
      }
      if (canceled()) throw Error('Selection canceled.');
      const id = await saveJpeg(image, true);
      if (ids.has(id)) duplicates++;
      else {
        ids.add(id);
        keys.push(id);
      }
    }
    if (canceled()) throw Error('Selection canceled.');
    if (!keys.length && replace)
      throw Error('Choose at least one photo that isn’t already in your local files.');
    if (!keys.length && !duplicates)
      throw Error('No readable photos were selected. Your album is unchanged.');
    status('Saving selection…');
    await google.run(
      key ? { action: 'finishPhonePhotos', keys, key } : { action: 'finishPhotos', keys, replace },
    );
    return [
      replace
        ? 'Selection updated'
        : keys.length
          ? keys.length + (keys.length === 1 ? ' Google photo added' : ' Google photos added')
          : '',
      duplicates ? duplicates + ' already in the album' : '',
      skipped ? skipped + ' skipped' : '',
    ]
      .filter(Boolean)
      .join(' · ');
  } finally {
    if (acquired) await host('endGooglePhotos', { google: {} }).catch(() => {});
  }
}
