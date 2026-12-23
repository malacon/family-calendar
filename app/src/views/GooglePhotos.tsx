import { useRef, useState } from 'preact/hooks';
import { useApp } from '../context.ts';
import { maxPhotos } from '../domain/model.ts';
import { host } from '../host.ts';
import { importPhotos } from '../photo-selection.ts';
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
        message = await importPhotos({ data, album, google }, replace, setStatus, () => stop.current);
      } finally {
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
