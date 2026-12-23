import { useEffect, useRef, useState } from 'preact/hooks';
import { useApp } from '../context.ts';
import { type Recipe, recipePages, maxRecipePages } from '../domain/model.ts';
import { host, type ReaderChoice } from '../host.ts';
import { pictureUrl, imageTypes, prepareCookbookPage, saveJpeg, jpegFromText } from '../pictures.ts';
import { type recipeText } from '../reader.ts';
import { Button, Modal } from '../ui.tsx';
import { Admin } from './Admin.tsx';
import { readers, ReaderSettings } from './ReaderSettings.tsx';
import { Transcription, type PageReader } from './Transcription.tsx';

function PageButtons({
  total,
  index,
  show,
}: {
  total: number;
  index: number;
  show: (n: number) => void;
}) {
  return total > 1 ? (
    <div class="page-buttons">
      <Button icon="back" label="Previous page" disabled={!index} onClick={() => show(index - 1)} />
      <span>
        Page {index + 1} of {total}
      </span>
      <Button
        icon="next"
        label="Next page"
        disabled={index + 1 >= total}
        onClick={() => show(index + 1)}
      />
    </div>
  ) : null;
}

export function PageViewer({ recipe, source }: { recipe: Recipe; source?: string }) {
  const [expanded, zoom] = useState(false);
  const [missing, setMissing] = useState(false);
  const [index, setIndex] = useState(0);
  const pages = source ? [source] : recipePages(recipe).map((key) => pictureUrl(key));
  return (
    <Modal
      title={recipe.name || 'Cookbook page'}
      wide
      className="page-viewer"
      subtitle={[recipe.book, recipe.page && 'p. ' + recipe.page].filter(Boolean).join(' · ')}
      footer={
        pages.length > 1 ? (
          <PageButtons
            total={pages.length}
            index={index}
            show={(n) => {
              setMissing(false);
              zoom(false);
              setIndex(n);
            }}
          />
        ) : undefined
      }
    >
      {missing ? (
        <p>This page is unavailable. Edit the recipe to add it again.</p>
      ) : (
        <button
          type="button"
          class={expanded ? 'actual-page' : 'fit-page'}
          onClick={() => zoom(!expanded)}
          aria-label={expanded ? 'Fit to window' : 'Enlarge page'}
        >
          <img
            key={index}
            src={pages[index]}
            alt={'Cookbook page for ' + recipe.name}
            onError={() => setMissing(true)}
          />
        </button>
      )}
    </Modal>
  );
}

type Page = { key: string; url: string } | { jpeg: Blob; url: string; dimensions: string };
export function usePages(
  draft: Recipe,
  replace: boolean,
  apply: (text: ReturnType<typeof recipeText>, append: boolean) => void,
) {
  const { data, busy, task, open, workspace } = useApp();
  const [online, setOnline] = useState<ReaderChoice>('off');
  useEffect(() => {
    if (workspace === 'family')
      void host('cookbookReader')
        .then(setOnline)
        .catch(() => {});
  }, [workspace]);
  const [pages, setPages] = useState<Page[]>(() =>
    recipePages(draft).map((key) => ({ key, url: pictureUrl(key) })),
  );
  const [index, show] = useState(0);
  const current = pages[index];
  const fileInput = useRef<HTMLInputElement>(null);
  const append = useRef(false);
  const live = useRef(new Set<string>());
  useEffect(
    () => () => {
      live.current.forEach((url) => URL.revokeObjectURL(url));
    },
    [],
  );
  function release() {
    if (current && 'jpeg' in current) {
      live.current.delete(current.url);
      URL.revokeObjectURL(current.url);
    }
  }
  function choose(add: boolean) {
    append.current = add;
    fileInput.current?.click();
  }
  function preview() {
    open(<PageViewer recipe={draft} source={current.url} />);
  }
  function setupReader() {
    open(
      <Admin>
        <ReaderSettings saved={setOnline} />
      </Admin>,
    );
  }
  function read(reader: PageReader) {
    void task(async () => {
      const photo =
        'jpeg' in current ? current.jpeg : jpegFromText(await host('readPicture', { key: current.key }));
      const dialog = (
        <Transcription
          reader={reader}
          pageNumber={index + 1}
          url={current.url}
          picture={photo}
          replace={replace}
          preview={preview}
          apply={(page) => apply(page, index > 0)}
          append={index > 0}
        />
      );
      open(reader === 'print' || reader === 'local' ? dialog : <Admin>{dialog}</Admin>);
    });
  }
  async function save() {
    const count =
      data.recipes.filter((r) => r.id !== draft.id).flatMap(recipePages).length + pages.length;
    if (count > maxRecipePages)
      throw Error('Save up to ' + maxRecipePages + ' cookbook pages. Remove some before adding more.');
    const keys: string[] = [];
    for (const page of pages) keys.push('key' in page ? page.key : await saveJpeg(page.jpeg));
    return { scan: keys[0] ?? null, additionalScans: keys.length > 1 ? keys.slice(1) : undefined };
  }
  const field = (
    <div class="page-field">
      <div class="page-chooser">
        <div class="trip-shortcuts">
          <Button kind="quiet" icon="Photos" disabled={busy} onClick={() => choose(false)}>
            {current ? 'Change page' : 'Choose cookbook page'}
          </Button>
          {current && pages.length < 8 && (
            <Button kind="text" icon="plus" disabled={busy} onClick={() => choose(true)}>
              Add another page
            </Button>
          )}
          {current && (
            <Button
              kind="text"
              disabled={busy}
              onClick={() => {
                release();
                setPages(pages.filter((_, i) => i !== index));
                show(Math.max(0, index - 1));
              }}
            >
              Remove page
            </Button>
          )}
        </div>
        {current && 'dimensions' in current ? (
          <small>{current.dimensions} · JPEG without camera metadata</small>
        ) : (
          <small>Choose up to eight pages in order. Use JPEG, PNG or WebP.</small>
        )}
        <input
          hidden
          type="file"
          ref={fileInput}
          aria-label="Cookbook page"
          accept={imageTypes}
          disabled={busy}
          onChange={(e) => {
            const file = e.currentTarget.files?.[0];
            e.currentTarget.value = '';
            if (file)
              void task(async () => {
                const { jpeg, dimensions } = await prepareCookbookPage(file);
                const url = URL.createObjectURL(jpeg);
                live.current.add(url);
                const n = append.current ? pages.length : index;
                if (!append.current) release();
                const next = [...pages];
                next[n] = { jpeg, url, dimensions };
                setPages(next);
                show(n);
              });
          }}
        />
      </div>
      {current && (
        <>
          <PageButtons total={pages.length} index={index} show={show} />
          <div class="page-preview">
            <button type="button" aria-label="Preview cookbook page" onClick={preview}>
              <img src={current.url} alt="Cookbook page" />
            </button>
            <div class="page-readers">
              <div class="reading-options">
                <Button kind="quiet" icon="book" onClick={() => read('print')} disabled={busy}>
                  Read printed text
                </Button>
                <Button kind="quiet" onClick={() => read('local')} disabled={busy}>
                  Read with local AI
                </Button>
              </div>
              <small>Local AI uses the optional Recipes pack on this PC.</small>
              {workspace === 'family' && (
                <div class="reading-options">
                  {online !== 'off' && (
                    <Button kind="quiet" onClick={() => read(online)} disabled={busy}>
                      Read with {readers[online].name}
                    </Button>
                  )}
                  <Button kind="text" icon="settings" onClick={setupReader} disabled={busy}>
                    {online === 'off' ? 'Set up online reading' : 'Reader settings'}
                  </Button>
                  {online === 'off' && <small>ChatGPT or Claude</small>}
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
  return { field, save, count: pages.length };
}
