import { useState } from 'preact/hooks';
import { ListProjectFields } from '../ListProjectFields.tsx';
import { projectNumber } from '../list-project.ts';
import { PhoneConsent } from './PhoneConsent.tsx';
import { Setup } from './Setup.tsx';
import { exchange } from './client.ts';
import type { PhoneRequest, PhoneResponse, SetupProgress, SetupDetails } from './protocol.ts';

type Step = Extract<PhoneRequest, { action: 'onDisplay' }>['step'];
function WeatherStep({ token, city }: { token: string; city?: string }) {
  const [query, setQuery] = useState('');
  const [places, results] = useState<{ id: string; name: string }[]>([]);
  const [busy, wait] = useState(false);
  const [message, report] = useState('');
  async function search(choice?: string | null) {
    wait(true);
    report('');
    try {
      const reply = await exchange(
        choice === undefined
          ? { action: 'findCity', token, query }
          : { action: 'chooseCity', token, choice },
      );
      if (reply.status === 'cities') {
        results(reply.places);
        report(reply.places.length ? 'Choose a location' : 'No matches. Try another city or ZIP code.');
      } else if (reply.status === 'saved') {
        setQuery('');
        results([]);
        report(choice ? 'Weather location saved' : 'Weather turned off');
      } else
        report(
          reply.status === 'retry'
            ? 'Close any settings on the display and try again.'
            : 'Check setup access and search again.',
        );
    } catch {
      report('Couldn’t reach the display. Try again.');
    } finally {
      wait(false);
    }
  }
  return (
    <details>
      <summary>Weather location</summary>
      {city && <p>{city}</p>}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void search();
        }}
      >
        <label>
          City or ZIP code
          <input
            maxLength={100}
            required
            value={query}
            disabled={busy}
            onInput={(e) => {
              setQuery(e.currentTarget.value);
              results([]);
              report('');
            }}
          />
        </label>
        <small>
          Search U.S. locations through Open-Meteo. The display uses city coordinates for forecasts and
          National Weather Service alerts.
        </small>
        <button disabled={busy || query.trim().length < 2}>Search for city</button>
      </form>
      {message && <p role="status">{message}</p>}
      {places.map((p) => (
        <button key={p.id} disabled={busy} onClick={() => void search(p.id)}>
          {p.name}
        </button>
      ))}
      {city && (
        <button class="minimal" disabled={busy} onClick={() => void search(null)}>
          Turn off weather
        </button>
      )}
    </details>
  );
}

function LinkStep({ token }: { token: string }) {
  const [link, setLink] = useState('');
  const [name, setName] = useState('');
  const [busy, wait] = useState(false);
  const [message, report] = useState('');
  async function add() {
    wait(true);
    report('');
    try {
      const reply = await exchange({ action: 'addCalendarLink', token, link, name });
      if (reply.status === 'saved') {
        setLink('');
        setName('');
        report('Calendar added to the display');
      } else if (reply.status === 'linkProblem') report(reply.message);
      else
        report(
          reply.status === 'retry'
            ? 'Close any settings on the display and try again.'
            : 'Check setup access and the link, then try again.',
        );
    } catch {
      report('Couldn’t reach the display. Look for the calendar there before trying again.');
    } finally {
      wait(false);
    }
  }
  return (
    <details>
      <summary>Calendar link</summary>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void add();
        }}
      >
        <p>
          Paste a private iCal link from Google, iCloud or Outlook. Nobody has to sign in, and the
          display can only read that calendar.
        </p>
        <label>
          Private iCal link
          <input
            inputMode="url"
            autoComplete="off"
            autoCapitalize="none"
            spellcheck={false}
            maxLength={2000}
            required
            value={link}
            disabled={busy}
            onInput={(e) => setLink(e.currentTarget.value)}
          />
        </label>
        <label>
          Calendar name (optional)
          <input
            maxLength={80}
            value={name}
            disabled={busy}
            onInput={(e) => setName(e.currentTarget.value)}
          />
        </label>
        <small>
          Anyone with this link can read the calendar. The display keeps it protected and doesn’t save it
          on this phone.
        </small>
        <button disabled={busy || !link.trim()}>{busy ? 'Checking…' : 'Add calendar'}</button>
      </form>
      {message && <p role="status">{message}</p>}
    </details>
  );
}

export function Checklist({
  photos,
  progress,
  token,
  finish,
}: {
  photos: boolean;
  progress: SetupProgress;
  token: string;
  finish: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [message, report] = useState('');
  const [consent, connect] = useState<'calendars' | 'drive' | 'photos' | 'returned' | undefined>(() =>
    location.hash === '#google' ? 'returned' : undefined,
  );
  const [draft, edit] = useState<Extract<PhoneResponse, { status: 'settings' }>>();
  const [problem, warn] = useState('');
  async function settings(details?: SetupDetails) {
    setBusy(true);
    warn('');
    report('');
    try {
      const reply = await exchange(
        details && draft
          ? { action: 'saveSetup', token, revision: draft.revision, ...details }
          : { action: 'setupDetails', token },
      );
      if (reply.status === 'settings') edit(reply);
      else if (reply.status === 'saved') {
        edit(undefined);
        report('Household settings saved');
      } else if (reply.status === 'changed')
        warn('The household changed on the display. Reload settings before saving.');
      else if (reply.status === 'forbidden') finish();
      else warn('Close open settings on the display and try again.');
    } catch {
      warn('Check your connection to the display.');
    } finally {
      setBusy(false);
    }
  }
  async function request(step?: Step) {
    setBusy(true);
    try {
      const reply = await exchange(
        step ? { action: 'onDisplay', token, step } : { action: 'finishSetup', token },
      );
      if (reply.status === 'opened')
        report('Continue on the display. Close that panel when you finish.');
      else if (reply.status === 'saved' || reply.status === 'forbidden') finish();
      else report('Close any open settings on the display and try again.');
    } catch {
      report('Check your connection to the display.');
    } finally {
      setBusy(false);
    }
  }
  if (consent)
    return (
      <PhoneConsent
        step={consent}
        token={token}
        finish={finish}
        close={(message) => {
          connect(undefined);
          report(message ?? '');
        }}
      />
    );
  if (draft)
    return (
      <>
        <Setup
          key={draft.revision}
          initial={draft.details}
          save={(details) => void settings(details)}
          busy={busy}
          cancel={() => {
            edit(undefined);
            warn('');
          }}
        />
        {problem && (
          <>
            <p role="alert">{problem}</p>
            <button disabled={busy} onClick={() => void settings()}>
              Reload settings
            </button>
          </>
        )}
      </>
    );
  return (
    <section class="checklist">
      <div class="eyebrow">
        Setup ·{' '}
        {Math.ceil(progress.remainingMs / 60000) === 1
          ? '1 minute left'
          : Math.ceil(progress.remainingMs / 60000) + ' minutes left'}
      </div>
      <h1>Household setup</h1>
      <p>
        Skip any step.{' '}
        {progress.phoneSignIn
          ? 'Choose where to sign in to Google.'
          : 'Sign in to Google on the display.'}
      </p>
      <button disabled={busy} onClick={() => void settings()}>
        People and display
      </button>
      {problem && <p role="alert">{problem}</p>}
      <WeatherStep token={token} city={progress.city} />
      <details open>
        <summary>{progress.calendars ? 'Calendar connected' : 'Google calendars'}</summary>
        <p>
          {progress.phoneSignIn
            ? 'Sign in here to share specific calendars in view-only mode, or use the display for editing access.'
            : 'Google asks you to sign in on the display itself.'}
        </p>
        {progress.phoneSignIn && (
          <button disabled={busy} onClick={() => connect('calendars')}>
            Connect calendars on this phone
          </button>
        )}
        <button disabled={busy} onClick={() => void request('calendars')}>
          Open calendars on display
        </button>
      </details>
      <LinkStep token={token} />
      <details>
        <summary>{progress.album ? 'Album ready' : 'Slideshow photos'}</summary>
        <p>Choose photos on the display or use the Photos tab if this device can send pictures.</p>
        {photos && progress.phoneSignIn && (
          <button disabled={busy} onClick={() => connect('photos')}>
            Connect Google Photos on this phone
          </button>
        )}
        <button disabled={busy} onClick={() => void request('photos')}>
          Open album on display
        </button>
      </details>
      <details>
        <summary>{progress.drive ? 'Drive connected' : 'Google Drive'}</summary>
        <p>Optional. The household owner can save grocery changes in their own Drive folder.</p>
        {progress.allowDrive && progress.phoneSignIn && (
          <button disabled={busy} onClick={() => connect('drive')}>
            {progress.drive ? 'Reconnect Drive on this phone' : 'Connect Drive on this phone'}
          </button>
        )}
        <button disabled={busy} onClick={() => void request('drive')}>
          Open Drive on display
        </button>
      </details>
      {progress.allowDrive && progress.phoneSignIn && (
        <ListProjectFields
          key={progress.session}
          save={async (project) => {
            const reply = await exchange({ action: 'prepareLists', token, ...project });
            if (reply.status !== 'saved') throw Error();
            report(
              'Project ' +
                projectNumber(project.clientId) +
                ' is ready. On the display, open Install Family lists and choose whether to include it.',
            );
          }}
        />
      )}
      {message && <p role="status">{message}</p>}
      <button disabled={busy} onClick={() => void request()}>
        Finish setup
      </button>
      <small>Finishing ends setup access. Your grocery list stays paired.</small>
    </section>
  );
}
