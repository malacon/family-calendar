import { useEffect, useState } from 'preact/hooks';
import { GoogleAddresses, googleRedirectAddress } from '../GoogleAddresses.tsx';
import { Picker } from './Picker.tsx';
import { exchange } from './client.ts';
import type { PhoneResponse, GoogleOptions } from './protocol.ts';

type Reservation = Extract<PhoneResponse, { status: 'googleReserved' }>;
type Step = 'calendars' | 'drive' | 'photos' | 'returned';

export function PhoneConsent({
  token,
  step,
  close,
  finish,
}: {
  token: string;
  step: Step;
  close: (message?: string) => void;
  finish: () => void;
}) {
  const [reservation, reserve] = useState<Reservation>();
  const [client, choose] = useState<File>();
  const [options, review] = useState<GoogleOptions>();
  const [sheet, link] = useState('');
  const [keys, select] = useState<string[]>([]);
  const [busy, wait] = useState(true);
  const [problem, warn] = useState('');
  const redirect = googleRedirectAddress();
  async function begin() {
    wait(true);
    warn('');
    try {
      const result = await exchange(
        step === 'returned'
          ? { action: 'reviewGoogle', token }
          : { action: 'beginGoogle', token, purpose: step },
      );
      if (result.status === 'forbidden') return finish();
      if (result.status === 'googleReserved') reserve(result);
      else if (result.status === 'googleOptions') review(result);
      else if (result.status === 'full')
        warn('The photo album is full. Make room on the display first.');
      else warn('Sign-in was canceled or Google could not confirm access. Go back and try again.');
    } catch {
      warn('Check that the display is awake and sharing. Then try again.');
    } finally {
      wait(false);
    }
  }
  useEffect(() => {
    void begin();
  }, []);
  async function start() {
    if (!reservation) return;
    wait(true);
    warn('');
    try {
      let web: unknown;
      if (reservation.needsClient) {
        if (!client || client.size > 65536) throw Error();
        const data = JSON.parse(await client.text()).web;
        if (
          !data?.client_id ||
          !data.client_secret ||
          !Array.isArray(data.redirect_uris) ||
          !data.redirect_uris.includes(redirect)
        )
          throw Error();
        web = {
          client_id: data.client_id,
          client_secret: data.client_secret,
          redirect_uris: data.redirect_uris,
        };
      }
      // The protected native endpoint consumes the single-use ticket. Do not put
      // this file into the WebView message channel, cached trip or browser URL.
      const reply = await fetch('/google/start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ticket: reservation.ticket, web }),
        cache: 'no-store',
        redirect: 'error',
        signal: AbortSignal.timeout(12000),
      });
      if (!reply.ok) throw Error();
      const url = new URL((await reply.json()).url);
      if (
        url.origin !== 'https://accounts.google.com' ||
        url.pathname !== '/o/oauth2/v2/auth' ||
        url.searchParams.get('redirect_uri') !== redirect
      )
        throw Error();
      choose(undefined);
      location.assign(url.href);
    } catch {
      warn(
        reservation.needsClient
          ? 'Use the Web application JSON with this exact redirect address. Check that setup is still active.'
          : 'Start sign-in again while setup is active.',
      );
      wait(false);
    }
  }
  async function save() {
    wait(true);
    warn('');
    try {
      const id =
        /^https:\/\/docs\.google\.com\/spreadsheets\/d\/([a-zA-Z0-9_-]{1,256})(?:[/?#].*)?$/.exec(
          sheet.trim(),
        )?.[1];
      if (sheet.trim() && !id) {
        warn('Use the link from Sharing & account in the shopping app.');
        return;
      }
      const reply = await exchange(
        options?.purpose === 'drive'
          ? { token, action: 'shareDrive', sheet: id }
          : { token, action: 'shareGoogle', keys },
      );
      if (reply.status === 'forbidden') return finish();
      if (reply.status === 'saved')
        return close(options?.purpose === 'drive' ? 'Drive access saved' : 'Calendar selection saved');
      warn(
        reply.status === 'retry'
          ? 'The display is busy. Try again.'
          : options?.purpose === 'drive'
            ? 'Check the owner’s account and any shopping sheet link. Try connecting again.'
            : 'Check for calendars already connected on the display or try signing in again.',
      );
    } catch {
      warn('Check the connection and the calendar list on the display before trying again.');
    } finally {
      wait(false);
    }
  }
  return (
    <section class="checklist">
      <div class="eyebrow">Household setup · Google</div>
      {options?.purpose === 'photos' ? (
        <Picker initial={options} token={token} close={close} finish={finish} />
      ) : options?.purpose === 'drive' ? (
        <>
          <h1>Connect your Drive?</h1>
          <p>
            Only continue as the household owner. The display will save the grocery list and its history,
            including checked and removed items, in your Drive. Windows will keep the sign-in for
            updates.
          </p>
          {!options.hasSheet && (
            <label>
              Shopping sheet link (optional)
              <input
                type="url"
                value={sheet}
                maxLength={500}
                onInput={(e) => link(e.currentTarget.value)}
              />
            </label>
          )}
          {(options.hasSheet || sheet.trim()) && (
            <p>
              Everyone with access to the sheet will see that history and their edits will merge into the
              display. Use a sheet shared only with trusted editors.
            </p>
          )}
          <button disabled={busy} onClick={() => void save()}>
            Connect owner’s Drive
          </button>
        </>
      ) : options ? (
        <>
          <h1>Choose calendars</h1>
          <p>
            Only checked calendars will appear on the display. Everyone there can read their events.
            Phones allowed to see the schedule can see today’s titles and times.
          </p>
          {options.choices.map((c) => (
            <label key={c.key} class="row purchase">
              <input
                type="checkbox"
                disabled={busy}
                checked={keys.includes(c.key)}
                onChange={(e) =>
                  select(e.currentTarget.checked ? [...keys, c.key] : keys.filter((k) => k !== c.key))
                }
              />
              <span>{c.name}</span>
            </label>
          ))}
          <small>
            This replaces an earlier phone selection for the same account. The display keeps your account
            address, sign-in and an offline copy of selected calendars. Editing stays off.
          </small>
          <button onClick={() => void save()} disabled={busy || !keys.length}>
            Share selected calendars
          </button>
        </>
      ) : reservation ? (
        <>
          {step === 'photos' ? (
            <>
              <h1>Google Photos</h1>
              <p>
                Sign in for one selection. The display can only import pictures you choose. It won’t keep
                your Google Photos sign-in.
              </p>
            </>
          ) : step === 'drive' ? (
            <>
              <h1>Owner’s Drive</h1>
              <p>
                Choose the household owner’s Google account. Review grocery sharing before sending any
                changes.
              </p>
            </>
          ) : (
            <>
              <h1>Connect calendars</h1>
              <p>
                Sign in here, then choose which calendars to show. Google grants read access to your
                calendar list and events. Windows will protect the sign-in for automatic updates.
              </p>
            </>
          )}
          {reservation.needsClient && (
            <>
              <h2>One-time setup</h2>
              <p>
                Create a Web application client in your Google Cloud project. Register the redirect URI
                below and download the client’s JSON.
              </p>
              <GoogleAddresses forApp="display" />
              <label>
                Web client file
                <input
                  type="file"
                  accept=".json,application/json"
                  disabled={busy}
                  onChange={(e) => choose(e.currentTarget.files?.[0])}
                />
              </label>
              <small>
                Choose your own file on a trusted phone. It goes directly to this display over the
                private connection. Keep your original file private.
              </small>
            </>
          )}
          <button disabled={busy || (reservation.needsClient && !client)} onClick={() => void start()}>
            Continue to Google
          </button>
        </>
      ) : (
        <h1>Google access</h1>
      )}
      {problem && <p role="alert">{problem}</p>}
      {busy && <p role="status">Connecting…</p>}
      {!options && !reservation && !busy && <button onClick={() => void begin()}>Try again</button>}
      <button
        class="minimal"
        disabled={busy}
        onClick={() => {
          void exchange({ action: 'cancelGoogle', token }).catch(() => {});
          close();
        }}
      >
        Back to setup
      </button>
    </section>
  );
}
