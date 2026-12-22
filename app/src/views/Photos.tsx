import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { useApp } from '../context.ts';
import { clock, fmt } from '../domain/dates.ts';
import { maxPhotos, without, type Photo } from '../domain/model.ts';
import { host } from '../host.ts';
import { imageTypes, pictureUrl, preparePicture, saveJpeg } from '../pictures.ts';
import { Button, Check, Confirm, FormActions, Modal, TextField } from '../ui.tsx';

const samples = [
  { src: 'assets/lake.jpg', caption: '', alt: 'A cabin beside a mountain lake' },
  { src: 'assets/forest.jpg', caption: '', alt: 'A forest landscape' },
  { src: 'assets/peaks.jpg', caption: '', alt: 'Mountain peaks' },
];

export function PhotoFrame({ idle, dismiss }: { idle: boolean; dismiss: () => void }) {
  const { data, time, today, go, open, workspace, fullscreen, toggleFullscreen } = useApp();
  const { showSamples, slideSeconds, use24h, fillPhotos } = data.preferences;
  const dialog = useRef<HTMLDialogElement>(null);
  const [paused, setPaused] = useState(false);
  const [current, setCurrent] = useState(0);
  const [broken, setBroken] = useState<string[]>([]);
  const available = data.photos
    .map((p) => ({ src: pictureUrl(p.id), caption: p.caption, alt: p.caption || 'Family photo' }))
    .filter((p) => !broken.includes(p.src));
  const slides =
    showSamples || !available.length
      ? [...available, ...samples.filter((p) => !broken.includes(p.src))]
      : available;
  const count = slides.length;
  const selected = count ? slides[current % count] : null;
  const nextSrc = count > 1 ? slides[(current + 1) % count].src : null;
  const fit = selected && available.includes(selected) && !fillPhotos;
  const slide = (step: number) => {
    if (count > 1) setCurrent((c) => (c + step + count) % count);
  };
  const contact = useRef<Touch | null>(null);
  useLayoutEffect(() => {
    const frame = dialog.current!;
    frame.showModal();
    return () => frame.close();
  }, []);
  useEffect(() => {
    if (paused || !nextSrc) return;
    // Decode only the upcoming frame ahead of time. A full family album can
    // contain hundreds of megabytes of images on a memory-limited wall PC.
    const upcoming = new Image();
    upcoming.src = nextSrc;
    void upcoming.decode().catch(() => {});
    const timer = window.setTimeout(() => slide(1), slideSeconds * 1000);
    return () => {
      clearTimeout(timer);
      upcoming.removeAttribute('src');
    };
  }, [paused, nextSrc, count, current, slideSeconds]);
  useLayoutEffect(() => {
    const keyboard = (event: KeyboardEvent) => {
      if (event.repeat || event.ctrlKey || event.altKey || event.metaKey) return;
      if (idle || event.key === 'Escape') {
        event.preventDefault();
        event.stopImmediatePropagation();
        dismiss();
      } else if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
        event.preventDefault();
        slide(event.key === 'ArrowRight' ? 1 : -1);
      }
    };
    window.addEventListener('keydown', keyboard, true);
    return () => window.removeEventListener('keydown', keyboard, true);
  });
  // Keep the dashboard inert for the entire gesture. WebView2 can omit the
  // compatibility click immediately after a quick swipe. Consume touchend
  // directly, preventing that click from reaching a button under the frame.
  return (
    <dialog
      ref={dialog}
      class="photo-frame"
      aria-label={idle ? 'Idle slideshow' : 'Photos'}
      onCancel={(e) => {
        e.preventDefault();
        dismiss();
      }}
    >
      {fit && (
        <div
          class="slide-mat"
          aria-hidden="true"
          style={{ backgroundImage: 'url("' + selected.src + '")' }}
        />
      )}
      {selected && (
        <img
          class={'slide' + (fit ? ' fit' : '')}
          key={selected.src}
          alt={selected.alt}
          src={selected.src}
          onError={() => setBroken((old) => [...old, selected.src])}
        />
      )}
      <div class="frame-shade">
        {selected?.caption && <div class="caption">{selected.caption}</div>}
        {!idle && !!broken.length && <small class="missing-notice">Some photos are unavailable</small>}
        <time>{clock(time, use24h)}</time>
        <div class="frame-date">
          {fmt(today)}
          {workspace === 'demo' && <span> · Demo</span>}
        </div>
      </div>
      <button
        type="button"
        class="dismiss-photo"
        aria-label="Return to dashboard"
        onClick={dismiss}
        onTouchStart={(e) => {
          contact.current = e.touches.length === 1 ? e.touches[0] : null;
        }}
        onTouchCancel={() => {
          contact.current = null;
        }}
        onTouchEnd={(e) => {
          // The end of a pan can be non-cancelable (no click is generated).
          // A plain tap is cancelable, so it can be handled exactly once here.
          if (e.cancelable) e.preventDefault();
          const start = contact.current;
          contact.current = null;
          const end = e.changedTouches[0];
          if (!start || !end || start.identifier !== end.identifier || e.touches.length) return;
          const dx = end.clientX - start.clientX,
            dy = end.clientY - start.clientY;
          if (!idle && Math.abs(dx) >= 72 && Math.abs(dx) > 2 * Math.abs(dy)) slide(dx < 0 ? 1 : -1);
          else if (e.cancelable && Math.hypot(dx, dy) < 32) dismiss();
        }}
      />
      {!idle && (
        <>
          <div class="frame-controls">
            <Button
              icon="Photos"
              label="Manage album"
              onClick={() => {
                dismiss();
                open(<Album />);
              }}
            />
            <Button
              icon={fullscreen ? 'collapse' : 'expand'}
              label={fullscreen ? 'Exit full screen' : 'Full screen'}
              onClick={toggleFullscreen}
            />
            {count > 1 && (
              <>
                <Button icon="back" label="Previous photo" onClick={() => slide(-1)} />
                <Button
                  icon={paused ? 'play' : 'pause'}
                  label={paused ? 'Resume slideshow' : 'Pause slideshow'}
                  onClick={() => setPaused(!paused)}
                />
                <Button icon="next" label="Next photo" onClick={() => slide(1)} />
              </>
            )}
          </div>
          <Button className="back-home" onClick={() => go('Home')}>
            Back to Home
          </Button>
        </>
      )}
    </dialog>
  );
}

function AlbumPicture({ photo, preview = false }: { photo: Photo; preview?: boolean }) {
  const [missing, setMissing] = useState(false);
  const className = preview ? 'picture-preview' : '';
  return missing ? (
    <span class={'missing-picture ' + className}>Photo unavailable</span>
  ) : (
    <img
      class={className}
      src={pictureUrl(photo.id)}
      alt={photo.caption || 'Family photo'}
      loading={preview ? 'eager' : 'lazy'}
      onError={() => setMissing(true)}
    />
  );
}

function EditPhoto({ photo }: { photo: Photo }) {
  const { open, close, change } = useApp();
  const [caption, setCaption] = useState(photo.caption);
  const remove = () =>
    open(
      <Confirm
        title="Remove photo?"
        action="Remove"
        onConfirm={async () => {
          if (
            await change((d) => {
              d.photos = without(d.photos, photo.id);
              if (!d.photos.length) d.preferences.showSamples = true;
            })
          )
            close(2);
        }}
      >
        This removes the picture from the slideshow. Your original file stays where it is.
      </Confirm>,
    );
  return (
    <Modal
      title="Edit photo"
      onSave={async () => {
        if (
          await change((d) => {
            d.photos.find((p) => p.id === photo.id)!.caption = caption.trim();
          })
        )
          close();
      }}
      footer={<FormActions onDelete={remove} />}
    >
      <AlbumPicture photo={photo} preview />
      <TextField label="Caption (optional)" value={caption} onValue={setCaption} maxLength={120} />
    </Modal>
  );
}

export function Album() {
  const { data, open, change, task, busy, setError, closeAll, go } = useApp();
  const [status, setStatus] = useState('');
  const [skipped, setSkipped] = useState<{ name: string; reason: string }[]>([]);
  const [revision, refresh] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const add = async (files: File[]) => {
    if (!files.length) return;
    setStatus('');
    setSkipped([]);
    if (data.photos.length + files.length > maxPhotos)
      return setError('Choose up to ' + (maxPhotos - data.photos.length) + ' more photos.');
    const ids = new Set(data.photos.map((p) => p.id));
    const additions: Photo[] = [];
    const unreadable: typeof skipped = [];
    let duplicates = 0;
    const ready = await task(async () => {
      await host('editing', { value: true });
      try {
        for (const [index, file] of files.entries()) {
          setStatus('Adding photo ' + (index + 1) + ' of ' + files.length + '…');
          let jpeg: Blob;
          // A single unreadable photo should not discard a whole selection.
          // Stop on a storage error so it is never reported as a bad image.
          try {
            jpeg = await preparePicture(file);
          } catch (error) {
            unreadable.push({
              name: file.name,
              reason: error instanceof Error ? error.message : 'Could not read this picture.',
            });
            continue;
          }
          const id = await saveJpeg(jpeg);
          if (ids.has(id)) duplicates++;
          else additions.push({ id, caption: '' });
          ids.add(id);
        }
      } finally {
        await host('editing', { value: false });
        setStatus('');
      }
    });
    if (!ready) return;
    // Re-adding a photo can repair a missing local copy. Retry the affected
    // thumbnails even when no new entry needs to be added to the calendar.
    if (duplicates) refresh((n) => n + 1);
    if (
      additions.length &&
      !(await change((d) => {
        if (!d.photos.length) d.preferences.showSamples = false;
        d.photos.push(...additions);
      }))
    )
      return;
    setSkipped(unreadable);
    setStatus(
      [
        additions.length
          ? additions.length + (additions.length === 1 ? ' photo added' : ' photos added')
          : '',
        duplicates
          ? duplicates === files.length
            ? 'Already in your album.'
            : duplicates + ' already in the album'
          : '',
        unreadable.length ? unreadable.length + ' skipped' : '',
      ]
        .filter(Boolean)
        .join(' · '),
    );
  };
  return (
    <Modal
      title="Photo album"
      wide
      subtitle={data.photos.length + ' of ' + maxPhotos + ' local photos'}
      footer={
        <>
          <Button
            kind="quiet"
            disabled={busy}
            onClick={() => {
              closeAll();
              go('Photos');
            }}
          >
            Play slideshow
          </Button>
          <span class="push" />
          <Button
            kind="primary"
            icon="plus"
            disabled={busy || data.photos.length === maxPhotos}
            onClick={() => input.current?.click()}
          >
            Add photos
          </Button>
        </>
      }
    >
      <input
        type="file"
        accept={imageTypes}
        ref={input}
        multiple
        hidden
        aria-label="Choose photos"
        onChange={(e) => {
          const files = Array.from(e.currentTarget.files || []);
          e.currentTarget.value = '';
          void add(files);
        }}
      />
      <small>
        Choose JPEG, PNG or WebP files. This app keeps a local copy for the slideshow. Tap a photo to add
        a caption or remove it.
      </small>
      {status && (
        <div class="note" role="status">
          {status}
        </div>
      )}
      {!!skipped.length && (
        <Button
          kind="quiet"
          onClick={() =>
            open(
              <Modal title="Skipped photos">
                {skipped.map(({ name, reason }, i) => (
                  <p key={i}>
                    <strong>{name}</strong>
                    <br />
                    {reason}
                  </p>
                ))}
              </Modal>,
            )
          }
        >
          Review skipped photos
        </Button>
      )}
      <div class="photo-list">
        {data.photos.map((p) => (
          <button
            type="button"
            key={p.id}
            disabled={busy}
            aria-label={'Edit ' + (p.caption || 'photo')}
            onClick={() => open(<EditPhoto photo={p} />)}
          >
            <AlbumPicture key={revision} photo={p} />
          </button>
        ))}
      </div>
      {!!data.photos.length && (
        <Check
          checked={data.preferences.fillPhotos}
          disabled={busy}
          onChange={(value) =>
            change((d) => {
              d.preferences.fillPhotos = value;
            })
          }
        >
          Crop my photos to fill the screen
        </Check>
      )}
      <Check
        checked={data.preferences.showSamples || !data.photos.length}
        disabled={busy || !data.photos.length}
        onChange={(value) =>
          change((d) => {
            d.preferences.showSamples = value;
          })
        }
      >
        Include sample landscapes
      </Check>
      <div class="photo-list samples">
        {samples.map((p) => (
          <img key={p.src} src={p.src} alt={p.alt} />
        ))}
      </div>
    </Modal>
  );
}
