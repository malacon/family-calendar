import { useEffect, useState } from 'preact/hooks';
import { interpretPage } from '../recipe-help.ts';
import type { OnlineReader } from '../host.ts';
import { readers } from './ReaderSettings.tsx';
import { useAmountReview } from './AmountReview.tsx';
import { useApp } from '../context.ts';
import { Button, Confirm, Field, FormActions, Modal } from '../ui.tsx';
import { readPrintedPage, recipeText } from '../reader.ts';

export type PageReader = 'print' | 'local' | OnlineReader;

export function Transcription({
  reader,
  pageNumber,
  picture,
  url,
  apply,
  replace,
  preview,
  append,
}: {
  reader: PageReader;
  pageNumber: number;
  append: boolean;
  picture: Blob;
  url: string;
  replace: boolean;
  preview: () => void;
  apply: (draft: ReturnType<typeof recipeText>) => void;
}) {
  const { close } = useApp();
  const ai = reader !== 'print';
  const provider = reader === 'print' || reader === 'local' ? undefined : reader;
  const online = provider && readers[provider];
  const [confirmed, confirm] = useState(!online);
  const [text, setText] = useState('');
  const [status, setStatus] = useState(
    online
      ? 'Reading with ' + online.name + '…'
      : ai
        ? 'Reading on this PC. This can take a few minutes…'
        : 'Reading this page on your display…',
  );
  const [busy, reading] = useState(true);
  useEffect(() => {
    if (!confirmed) return;
    const stop = new AbortController();
    const timer = window.setTimeout(
      () => {
        stop.abort();
        reading(false);
        setStatus('The reader timed out. Type any text you want to keep.');
      },
      ai ? 245000 : 45000,
    );
    void (ai ? interpretPage(picture, stop.signal, provider) : readPrintedPage(picture, stop.signal))
      .then((value) => {
        if (stop.signal.aborted) return;
        setText(value);
        setStatus(
          value
            ? 'Check fractions, units and serving counts against the page.'
            : 'No printed text found. Try brighter lighting or type the text.',
        );
      })
      .catch((error) => {
        if (!stop.signal.aborted)
          setStatus(
            ai && error instanceof Error
              ? error.message
              : 'The reader couldn’t open this page. You can type the text here.',
          );
      })
      .finally(() => {
        clearTimeout(timer);
        if (!stop.signal.aborted) reading(false);
      });
    return () => {
      clearTimeout(timer);
      stop.abort();
    };
  }, [picture, ai, provider, confirmed]);
  const draft = recipeText(text);
  const amounts = useAmountReview(text, ai && !!text.trim());
  if (online && !confirmed)
    return (
      <Confirm
        title={'Send this page to ' + online.company + '?'}
        action={'Send to ' + online.company}
        destructive={false}
        onConfirm={() => confirm(true)}
      >
        <button type="button" class="reader-confirm" onClick={preview} aria-label="Enlarge page">
          <img src={url} alt={'Cookbook page ' + pageNumber} />
        </button>
        <p>
          {online.client} will send a copy of page {pageNumber}, including any handwriting, to{' '}
          {online.company} for a draft. Only send it with your own {online.name} subscription.
        </p>
        <small>
          Your plan’s usage limits and privacy settings apply. Canceling after sending can’t recall the
          page.
        </small>
      </Confirm>
    );
  const invalid =
    draft.directions.length > 12000 ||
    draft.ingredients.length > 150 ||
    draft.ingredients.some((s) => s.length > 160);
  const save = () => {
    if (invalid || busy || !text.trim() || amounts.waiting) return;
    apply(draft);
    close();
  };
  return (
    <Modal
      title="Check the transcription"
      subtitle={
        online
          ? online.name + ' · Online reading'
          : ai
            ? 'Local AI · Handwriting and print'
            : 'English printed text · Read on this device'
      }
      wide
      onSave={save}
      footer={
        <FormActions
          save="Use corrected text"
          disabled={invalid || busy || !text.trim() || amounts.waiting}
        />
      }
    >
      <p role="status">{status}</p>
      <div class="recipe-layout ocr-layout">
        <div>
          <button type="button" onClick={preview} aria-label="Enlarge original">
            <img src={url} alt="Original cookbook page" />
          </button>
          <Button kind="text" onClick={preview}>
            Enlarge original page
          </Button>
        </div>
        <div>
          <Field label="Recognized text">
            <textarea
              ref={amounts.field}
              value={text}
              rows={11}
              disabled={busy}
              onInput={(e) => setText(e.currentTarget.value)}
            />
          </Field>
          {amounts.review}
          <small>
            Use a title, “Serves 4”, then “Ingredients” and “Directions” on their own lines. Text without
            headings goes into the method.
          </small>
        </div>
      </div>
      {!busy && text && (
        <p>
          {[
            draft.name,
            draft.servings && 'Serves ' + draft.servings,
            draft.ingredients.length + ' ingredients',
            draft.directions && 'Method',
          ]
            .filter(Boolean)
            .join(' · ')}
        </p>
      )}
      {invalid && <p role="alert">Shorten the method or split long ingredient lines before copying.</p>}
      {replace && (
        <div class="note">
          {append
            ? 'This will append ingredients and directions to your draft.'
            : 'This will replace matching fields in your draft.'}{' '}
          Review the recipe before saving.
        </div>
      )}
    </Modal>
  );
}
