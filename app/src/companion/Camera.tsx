import { useEffect, useRef, useState } from 'preact/hooks';
import { imageTypes, preparePicture, prepareCookbookPage } from '../pictures.ts';
import { useAmountReview } from '../views/AmountReview.tsx';
import type { OnlineReader } from '../host.ts';
import { readers } from '../readers.ts';
import { readPrintedPage, recipeText } from '../reader.ts';
import { applyPage, distinctLabels } from '../domain/cookbooks.ts';
import { upload, readOnDisplay, UnconfirmedSave } from './client.ts';
import type { RecipeUpload } from './protocol.ts';

type Page = { dimensions?: string; jpeg: Blob; url: string; original: string; name: string };
const prompt =
  'Transcribe this recipe exactly. Use the title on line one, then Serves and the printed count if stated, then Ingredients and Directions on their own lines. Keep one ingredient per line. Preserve fractions, units and temperatures. Mark anything uncertain with [?] instead of guessing. Do not add commentary or formatting.';
const empty: RecipeUpload['recipe'] = {
  name: '',
  book: '',
  page: '',
  servings: null,
  ingredients: [],
  directions: '',
};

function TakePhoto({
  label,
  onPhoto,
  retake = false,
}: {
  label: string;
  onPhoto: (file: File) => void;
  retake?: boolean;
}) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <input
        ref={input}
        hidden
        type="file"
        accept="image/*"
        capture="environment"
        onChange={(event) => {
          const file = event.currentTarget.files?.[0];
          event.currentTarget.value = '';
          if (file) onPhoto(file);
        }}
      />
      <button
        type="button"
        class={retake ? 'minimal retake' : ''}
        onClick={() => input.current?.click()}
      >
        {label}
      </button>
    </>
  );
}

export function Camera({
  token,
  offline,
  reader,
  lock,
}: {
  token: string;
  offline: boolean;
  reader?: OnlineReader;
  lock: (inProgress: boolean) => void;
}) {
  const [pages, setPages] = useState<Page[]>([]);
  const [album, setAlbum] = useState(false);
  const [caption, setCaption] = useState('');
  const [index, show] = useState(0);
  const [recipe, setRecipe] = useState(empty);
  const [lines, setLines] = useState('');
  const [types, setTypes] = useState('');
  const [ocr, setOCR] = useState<string>();
  const [assisted, assist] = useState(false);
  const [asking, ask] = useState<OnlineReader>();
  const amounts = useAmountReview(ocr ?? '', assisted && ocr !== undefined);
  const [zoom, enlarge] = useState(false);
  useEffect(() => {
    if (ocr === undefined) enlarge(false);
  }, [ocr]);
  const [progress, setProgress] = useState('');
  const [readError, setReadError] = useState('');
  const [error, setError] = useState('');
  const [success, done] = useState('');
  const [transfer, next] = useState(() => crypto.randomUUID());
  const live = useRef(new Set<string>());
  const reading = useRef<AbortController>();
  const active = useRef(true);
  const [unconfirmed, hold] = useState(false);
  const busy = !!progress;
  const readOnly = busy || unconfirmed;
  const current = pages[index];
  useEffect(() => {
    setReadError('');
    ask(undefined);
  }, [current, ocr]);
  // Ask again if the display switches readers while the question is open.
  const online = reader && readers[reader];
  const confirming = online && asking === reader ? online : undefined;
  const release = (page: Page) => {
    for (const url of [page.url, page.original]) {
      URL.revokeObjectURL(url);
      live.current.delete(url);
    }
  };
  const clear = () => {
    live.current.forEach((url) => URL.revokeObjectURL(url));
    live.current.clear();
  };
  useEffect(
    () => () => {
      active.current = false;
      reading.current?.abort();
      clear();
    },
    [],
  );
  const patch = (values: Partial<typeof recipe>) => setRecipe((old) => ({ ...old, ...values }));
  const reset = () => {
    hold(false);
    setCaption('');
    clear();
    setPages([]);
    show(0);
    setRecipe(empty);
    setLines('');
    setTypes('');
    setOCR(undefined);
    setError('');
    next(crypto.randomUUID());
  };
  const choose = async (files: File[], retake = false) => {
    if (!files.length) return;
    done('');
    setError('');
    if (!retake && files.length + pages.length > 4)
      return setError('Choose up to four pages per recipe.');
    setProgress('Preparing photos…');
    lock(true);
    const additions: Page[] = [];
    try {
      for (const file of files) {
        const image = album ? { jpeg: await preparePicture(file) } : await prepareCookbookPage(file);
        const { jpeg } = image;
        if (!active.current) return;
        const url = URL.createObjectURL(jpeg);
        const original = URL.createObjectURL(file);
        live.current.add(url);
        live.current.add(original);
        additions.push({ ...image, url, original, name: file.name });
      }
      if (retake) {
        release(current);
        setPages(pages.map((page, i) => (i === index ? additions[0] : page)));
      } else {
        if (pages.length) show(pages.length);
        setPages([...pages, ...additions]);
      }
    } catch (reason) {
      additions.forEach(release);
      setError((reason as Error).message);
    } finally {
      setProgress('');
      lock(false);
    }
  };
  const read = async (localAI = false, provider?: OnlineReader) => {
    assist(localAI);
    ask(undefined);
    setReadError('');
    setError('');
    setProgress('Reading this page on your device…');
    lock(true);
    const controller = new AbortController();
    reading.current = controller;
    const timeout = window.setTimeout(() => controller.abort(), localAI ? 255000 : 45000);
    try {
      const text = await Promise.race([
        localAI
          ? readOnDisplay(current.jpeg, token, controller.signal, setProgress, provider)
          : readPrintedPage(current.jpeg, controller.signal),
        new Promise<never>((_, reject) =>
          controller.signal.addEventListener('abort', () => reject(Error('Canceled')), { once: true }),
        ),
      ]);
      setOCR(text);
    } catch (error) {
      setReadError(
        controller.signal.aborted
          ? 'Reading stopped. Your draft is unchanged.'
          : localAI && error instanceof Error
            ? error.message
            : 'Couldn’t read this page. Check your connection or type the text below.',
      );
    } finally {
      reading.current = undefined;
      clearTimeout(timeout);
      setProgress('');
      lock(false);
    }
  };
  const apply = () => {
    const result = applyPage(recipe, lines, recipeText(ocr ?? ''), index > 0);
    patch(result.fields);
    setLines(result.lines);
    setOCR(undefined);
  };
  const save = async () => {
    const ingredients = lines
      .split(/\r?\n/)
      .map((s) => s.trim())
      .filter(Boolean);
    const tags = distinctLabels(types.split(','));
    if (tags.length > 12 || tags.some((name) => name.length > 40))
      return setError('Use up to 12 food types of 40 characters each.');
    if (
      ingredients.length > 150 ||
      ingredients.some((s) => s.length > 160) ||
      recipe.directions.length > 12000
    )
      return setError(
        'Use up to 150 ingredient lines of 160 characters and 12,000 characters in the method.',
      );
    setError('');
    setProgress('Sending…');
    lock(true);
    try {
      const status = await upload(
        pages.map((p) => p.jpeg),
        album
          ? { action: 'addPhoto', token, transfer, count: 1, caption }
          : {
              action: 'addRecipe',
              token,
              transfer,
              count: pages.length,
              recipe: {
                ...recipe,
                ingredients,
                tags: tags.length ? tags : undefined,
                notes: recipe.notes?.trim() || undefined,
              },
            },
        setProgress,
      );
      if (status === 'differentCaption') {
        hold(false);
        return setError(
          'This photo is already in the slideshow with a different caption. Edit the caption on the display.',
        );
      }
      if (status === 'full')
        return setError(
          album
            ? 'Your album is full. Remove a photo on the display first.'
            : 'Cookbooks is full. Remove a page on the display first.',
        );
      if (status === 'forbidden') return setError('Photo permission is off for this browser.');
      if (status === 'invalid') return setError('Check this page and its details, then send again.');
      if (status !== 'saved') return setError('Display busy. Check sharing and try again.');
      reset();
      done(album ? 'Saved to the slideshow' : 'Saved to Cookbooks');
      window.scrollTo(0, 0);
    } catch (reason) {
      if (reason instanceof UnconfirmedSave || unconfirmed) {
        hold(true);
        setError(
          'Save not confirmed. Check the display and send this same draft again to confirm it. Keep this page open.',
        );
      } else setError('Transfer interrupted. Check your connection and send again.');
    } finally {
      setProgress('');
      lock(false);
    }
  };
  const picker = !readOnly && ocr === undefined && pages.length < (album ? 1 : 4) && (
    <>
      <TakePhoto
        label={pages.length ? 'Take another page' : 'Take a photo'}
        onPhoto={(file) => void choose([file])}
      />
      <label>
        {album ? 'Choose album photo' : 'Choose cookbook pages'}
        <input
          type="file"
          accept={imageTypes}
          multiple={!album}
          onChange={(e) => {
            const files = Array.from(e.currentTarget.files ?? []);
            e.currentTarget.value = '';
            void choose(files);
          }}
        />
      </label>
    </>
  );
  return (
    <section class="camera">
      <div class="eyebrow">Photos</div>
      <h1>{album ? 'Family slideshow' : 'Cookbook pages'}</h1>
      {!current && (
        <div class="row destinations" role="group" aria-label="Add to">
          <button
            disabled={busy}
            aria-pressed={!album}
            onClick={() => {
              setAlbum(false);
              done('');
              setError('');
            }}
          >
            Cookbooks
          </button>
          <button
            disabled={busy}
            aria-pressed={album}
            onClick={() => {
              setAlbum(true);
              done('');
              setError('');
            }}
          >
            Slideshow
          </button>
        </div>
      )}
      {success && (
        <p class="note" role="status">
          {success}
        </p>
      )}
      {offline && <p>Reconnect to send photos. Keep this page open to keep your draft.</p>}
      {!pages.length && (
        <p>
          {album
            ? 'Choose a family photo for the display. You can add a caption before sending it.'
            : 'Photograph a printed or handwritten recipe, or choose up to four pages in order. Cookbook pages stay out of the slideshow.'}
        </p>
      )}
      {!current && picker}
      {current && (
        <>
          {ocr !== undefined && zoom ? (
            <div role="region" class="enlarged-page" tabIndex={0} aria-label="Enlarged cookbook page">
              <img src={current.original} alt={'Cookbook page ' + (index + 1)} />
            </div>
          ) : (
            <img src={current.url} alt={album ? 'Slideshow preview' : 'Cookbook page ' + (index + 1)} />
          )}
          {ocr !== undefined && (
            <button type="button" class="minimal" aria-expanded={zoom} onClick={() => enlarge(!zoom)}>
              {zoom ? 'Fit page' : 'Enlarge page'}
            </button>
          )}
          {!album &&
            ocr === undefined &&
            (busy && reading.current ? (
              <>
                <button type="button" onClick={() => reading.current?.abort()}>
                  Cancel reading
                </button>
                <p role="status">{progress}</p>
              </>
            ) : confirming ? (
              <section class="note" aria-label={'Send this page to ' + confirming.company + '?'}>
                <h2>Send this page to {confirming.company}?</h2>
                <p>
                  The display sends a copy of page {index + 1}, including any handwriting, to{' '}
                  {confirming.company}. It uses the {confirming.name} subscription signed in there.
                </p>
                <button
                  type="button"
                  disabled={readOnly || offline}
                  onClick={() => void read(true, asking)}
                >
                  Send to {confirming.company}
                </button>
                <button type="button" class="minimal" onClick={() => ask(undefined)}>
                  Cancel
                </button>
                <small>
                  Check the whole photo for private details first. Canceling after sending can’t recall
                  the page.
                </small>
              </section>
            ) : (
              <>
                <div class="page-readers">
                  <button type="button" disabled={readOnly || offline} onClick={() => void read()}>
                    Read printed text
                  </button>
                  <button type="button" disabled={readOnly || offline} onClick={() => void read(true)}>
                    Read with local AI
                  </button>
                  {online && (
                    <button type="button" disabled={readOnly || offline} onClick={() => ask(reader)}>
                      Read with {online.name}
                    </button>
                  )}
                </div>
                {readError && <p role="alert">{readError}</p>}
                <p class="reader-hint">
                  Print is read here. Local AI reads this page on your display.{' '}
                  {online
                    ? online.name + ' can also read handwriting. It asks before sending each page.'
                    : 'To use ChatGPT or Claude, choose a Cookbook reader in Settings on Windows.'}
                </p>
              </>
            ))}
          {current.dimensions && <small>{current.dimensions} · JPEG without camera metadata</small>}
          <a href={current.original} download={current.name}>
            Save original on this device
          </a>
          {!readOnly && ocr === undefined && (
            <TakePhoto label="Retake photo" retake onPhoto={(file) => void choose([file], true)} />
          )}
          {album ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void save();
              }}
            >
              <label>
                Caption
                <input
                  disabled={readOnly}
                  maxLength={120}
                  value={caption}
                  onInput={(e) => setCaption(e.currentTarget.value)}
                />
              </label>
              <button disabled={busy || offline}>Add to slideshow</button>
              <button type="button" class="minimal" disabled={busy} onClick={reset}>
                Remove photo
              </button>
            </form>
          ) : (
            <>
              {pages.length > 1 && ocr === undefined && (
                <div class="row page-nav">
                  <button type="button" disabled={busy || !index} onClick={() => show(index - 1)}>
                    Back
                  </button>
                  <span>
                    {index + 1} / {pages.length}
                  </span>
                  <button
                    type="button"
                    disabled={busy || index + 1 === pages.length}
                    onClick={() => show(index + 1)}
                  >
                    Next
                  </button>
                </div>
              )}
              {picker}
              {ocr === undefined && !readOnly && (
                <details>
                  <summary>Use my own transcription</summary>
                  <p>
                    Type or paste text from another tool. To use your own AI app, share the page there
                    yourself and use this prompt. Check that app’s privacy and usage terms first.
                  </p>
                  <label>
                    Optional prompt
                    <textarea
                      rows={4}
                      readOnly
                      value={prompt}
                      onFocus={(e) => e.currentTarget.select()}
                    />
                  </label>
                  <button
                    disabled={readOnly}
                    onClick={() => {
                      assist(false);
                      setOCR('');
                    }}
                  >
                    Paste text for review
                  </button>
                </details>
              )}
              {ocr !== undefined && (
                <>
                  <label>
                    Recognized text
                    <textarea
                      ref={amounts.field}
                      rows={9}
                      value={ocr}
                      onInput={(e) => setOCR(e.currentTarget.value)}
                    />
                  </label>
                  <small>
                    Compare every amount with the page, especially fractions. Put Ingredients and
                    Directions on their own lines.{' '}
                    {index ? 'This page adds to your draft.' : 'This replaces matching draft fields.'}
                  </small>
                  {amounts.review}
                  <button disabled={!ocr.trim() || amounts.waiting} onClick={apply}>
                    Use corrected text
                  </button>
                  <button class="minimal" onClick={() => setOCR(undefined)}>
                    Discard transcription
                  </button>
                </>
              )}
              {ocr === undefined && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void save();
                  }}
                >
                  <fieldset disabled={readOnly} class="recipe-entry">
                    <label>
                      Recipe name
                      <input
                        required
                        maxLength={90}
                        value={recipe.name}
                        onInput={(e) => patch({ name: e.currentTarget.value })}
                      />
                    </label>
                    <label>
                      Cookbook
                      <input
                        maxLength={100}
                        value={recipe.book}
                        onInput={(e) => patch({ book: e.currentTarget.value })}
                      />
                    </label>
                    <div class="row">
                      <label>
                        Page
                        <input
                          maxLength={16}
                          value={recipe.page}
                          onInput={(e) => patch({ page: e.currentTarget.value })}
                        />
                      </label>
                      <label>
                        Servings
                        <input
                          type="number"
                          inputMode="numeric"
                          min={1}
                          max={999}
                          value={recipe.servings ?? ''}
                          onInput={(e) => patch({ servings: Number(e.currentTarget.value) || null })}
                        />
                      </label>
                    </div>
                    <label>
                      Ingredients (one per line)
                      <textarea
                        rows={4}
                        value={lines}
                        onInput={(e) => setLines(e.currentTarget.value)}
                      />
                    </label>
                    <label>
                      Directions
                      <textarea
                        rows={4}
                        maxLength={12000}
                        value={recipe.directions}
                        onInput={(e) => patch({ directions: e.currentTarget.value })}
                      />
                    </label>
                    <details>
                      <summary>Food types, rating &amp; notes</summary>
                      <label>
                        Food types
                        <input
                          placeholder="Soups, Lunch"
                          maxLength={600}
                          value={types}
                          onInput={(e) => setTypes(e.currentTarget.value)}
                        />
                      </label>
                      <small>Separate types with commas.</small>
                      <label>
                        Household rating
                        <select
                          value={recipe.rating ?? ''}
                          onChange={(e) => patch({ rating: Number(e.currentTarget.value) || undefined })}
                        >
                          <option value="">Unrated</option>
                          {[5, 4, 3, 2, 1].map((n) => (
                            <option key={n} value={n}>
                              {'★'.repeat(n)} · {n}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label>
                        Personal notes
                        <textarea
                          rows={3}
                          maxLength={4000}
                          value={recipe.notes ?? ''}
                          onInput={(e) => patch({ notes: e.currentTarget.value })}
                        />
                      </label>
                      <small>Everyone using the cookbook can see your notes.</small>
                    </details>
                  </fieldset>
                  <button disabled={busy || offline || !recipe.name.trim()}>Save to Cookbooks</button>
                  <button
                    type="button"
                    class="minimal"
                    disabled={busy}
                    onClick={() => {
                      if (confirm('Discard these pages and text?')) reset();
                    }}
                  >
                    Discard draft
                  </button>
                </form>
              )}
            </>
          )}
        </>
      )}
      {progress && !reading.current && <p role="status">{progress}</p>}
      {error && <p role="alert">{error}</p>}
      <small>
        Keep your originals. The display saves JPEG copies. Larger pages may be reduced. Drafts are
        temporary.
      </small>
    </section>
  );
}
