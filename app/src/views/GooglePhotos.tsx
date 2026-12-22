import { useRef, useState } from 'preact/hooks';
import { useApp } from '../context.ts';
import { maxPhotos } from '../domain/model.ts';
import { host } from '../host.ts';
import { preparePicture, saveJpeg } from '../pictures.ts';
import { Button, Check, Modal } from '../ui.tsx';
import { GoogleSetup, GoogleHelp } from './Google.tsx';

export function GooglePhotos({ report }: { report: (status: string) => void }) {
  const { google, data, busy, task, close, change, album } = useApp();
  const [status, setStatus] = useState('');
  const stop = useRef(false);
  const [replace, setReplace] = useState(false);
  const limit = maxPhotos - (replace ? data.photos.length : album.length);
  const select = async () => {
    let message = '';
    const ok = await task(async () => {
      stop.current = false;
      setStatus('Sign in and select photos in your browser. Choose Done to return.');
      try {
        const selection = await host('pickGooglePhotos', { google: { limit } });
        const ids = new Set((replace ? data.photos : album).map((p) => p.id));
        const keys: string[] = [];
        let skipped = selection.skipped,
          duplicates = 0;
        for (let index = 0; index < selection.count; index++) {
          if (stop.current) throw Error('Selection canceled.');
          setStatus('Preparing photo ' + (index + 1) + ' of ' + selection.count + '…');
          const encoded = await host('downloadGooglePhoto', { google: { index } });
          const bytes = Uint8Array.from(atob(encoded), (v) => v.charCodeAt(0));
          let image: Blob;
          try {
            image = await preparePicture(new File([bytes], 'selection.jpg', { type: 'image/jpeg' }));
          } catch {
            if (replace)
              throw Error('One image could not be opened. Your earlier selection is unchanged.');
            skipped++;
            continue;
          }
          const id = await saveJpeg(image, true);
          if (ids.has(id)) duplicates++;
          else {
            ids.add(id);
            keys.push(id);
          }
        }
        if (stop.current) throw Error('Selection canceled.');
        if (!keys.length && replace)
          throw Error('Choose at least one photo that isn’t already in your local files.');
        if (!keys.length && !duplicates)
          throw Error('No readable photos were selected. Your album is unchanged.');
        setStatus('Saving selection…');
        await google.run({ action: 'finishPhotos', keys, replace });
        message = [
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
        await host('endGooglePhotos', { google: {} }).catch(() => {});
        setStatus('');
      }
    });
    if (!ok) return;
    if (
      !album.length &&
      data.preferences.showSamples &&
      !(await change((d) => {
        d.preferences.showSamples = false;
      }))
    )
      return;
    report(message);
    close();
  };
  return (
    <Modal title="Google Photos" subtitle="Choose pictures for your household slideshow.">
      {!google.configured ? (
        <GoogleSetup />
      ) : (
        <>
          <p>
            Anyone at this display can see the pictures you choose. Family Calendar keeps protected
            copies on this PC for offline playback. They stay out of household backups.
          </p>
          <p>
            Use Google Photos again to add new pictures. Changes in your Google library don’t
            automatically change this selection.
          </p>
          <small>
            Only the items you select are requested. Google Photos originals stay unchanged. Family
            Calendar follows Google Photos API Limited Use requirements.
          </small>
          {!!google.photos.length && (
            <div>
              <Check checked={replace} disabled={busy} onChange={setReplace}>
                Replace the Google selection
              </Check>
              <small>
                {replace
                  ? 'The new selection replaces all Google photos on this display. Pictures added from files stay in your album.'
                  : 'Your current selection will stay in the album.'}
              </small>
            </div>
          )}
          {limit < 1 && <small>Make room in the album before choosing more pictures.</small>}
          {status ? (
            <>
              <p role="status">{status}</p>
              {status !== 'Saving selection…' && (
                <Button
                  kind="quiet"
                  onClick={() => {
                    stop.current = true;
                    void host('cancelGoogle');
                  }}
                >
                  Cancel selection
                </Button>
              )}
            </>
          ) : (
            <Button kind="primary" icon="Photos" disabled={busy || limit < 1} onClick={select}>
              Choose in Google Photos
            </Button>
          )}
          <GoogleHelp />
        </>
      )}
    </Modal>
  );
}
