import { useEffect, useState } from 'preact/hooks';
import { exchange } from './client.ts';
import type { GoogleOptions } from './protocol.ts';

type Selection = Extract<GoogleOptions, { purpose: 'photos' }>;
export function Picker({
  token,
  initial,
  finish,
  close,
}: {
  token: string;
  initial: Selection;
  finish: () => void;
  close: (message?: string) => void;
}) {
  const [selection, set] = useState(initial);
  const [opened, open] = useState(false);
  const [adding, confirm] = useState(false);
  const [message, report] = useState('');
  const [problem, warn] = useState('');
  useEffect(() => {
    if (!adding && (!opened || selection.count)) return;
    let ended = false,
      timer = 0;
    const schedule = (ms: number) => {
      timer = window.setTimeout(() => void refresh(), ms);
    };
    async function refresh() {
      if (document.hidden) {
        schedule(1000);
        return;
      }
      try {
        const reply = await exchange({ action: adding ? 'shareGooglePhotos' : 'reviewGoogle', token });
        if (ended) return;
        if (reply.status === 'forbidden') return finish();
        if (reply.status === 'retry') {
          schedule(1500);
          return;
        }
        if (reply.status === 'photoProgress') {
          if (reply.complete) return close(reply.message);
          report(reply.message);
          schedule(800);
          return;
        }
        if (reply.status === 'googleOptions' && reply.purpose === 'photos') {
          set(reply);
          return;
        }
        warn(
          adding
            ? 'Check the display before trying again.'
            : 'Couldn’t read the selection. Choose still photos and return here before setup expires.',
        );
      } catch {
        if (!ended) warn('Check the connection to your display and try again.');
      }
    }
    if (!problem) schedule(adding ? 0 : Math.max(selection.delay, 1000));
    return () => {
      ended = true;
      clearTimeout(timer);
    };
  }, [adding, opened, selection, problem]);
  return (
    <>
      <h1>Slideshow photos</h1>
      {selection.count > 0 ? (
        <>
          <p>
            {selection.count} {selection.count === 1 ? 'photo' : 'photos'} selected
            {selection.skipped ? ' · ' + selection.skipped + ' skipped' : ''}. Everyone at the display
            can see the pictures you add.
          </p>
          <p>The display keeps protected copies on Windows. They stay out of household backups.</p>
          {adding ? (
            <p role="status">{message || 'Adding your selection…'}</p>
          ) : (
            <button onClick={() => confirm(true)}>Add selected photos</button>
          )}
        </>
      ) : (
        <>
          <p>
            Select still photos, then return to this tab to review the count. Nothing is added until you
            confirm.
          </p>
          <a
            class="picker-link"
            href={selection.picker}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => open(true)}
          >
            Choose in Google Photos
          </a>
          {opened && <p role="status">Waiting for your selection…</p>}
        </>
      )}
      {problem && (
        <>
          <p role="alert">{problem}</p>
          <button onClick={() => warn('')}>Check again</button>
        </>
      )}
    </>
  );
}
