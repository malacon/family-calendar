import { useState } from 'preact/hooks';
import { GoogleAddresses } from './GoogleAddresses.tsx';
import { validClient, validPickerKey, type ListProject } from './list-project.ts';

export function ListProjectFields({ save }: { save: (p: ListProject) => Promise<void> }) {
  const [clientId, client] = useState('');
  const [apiKey, key] = useState('');
  const [busy, wait] = useState(false);
  const [error, warn] = useState('');
  async function submit() {
    wait(true);
    warn('');
    try {
      await save({ clientId, apiKey });
      client('');
      key('');
    } catch {
      warn('Could not save these settings. Check display access and try again.');
    } finally {
      wait(false);
    }
  }
  return (
    <details class="project-settings">
      <summary>Prepare Family lists</summary>
      <p>
        Save public settings on this display for future installations. Each person still signs in. Never
        enter a client secret, token or private key here.
      </p>
      {location.protocol === 'https:' && location.port === '8748' && (
        <GoogleAddresses forApp="prepare" />
      )}
      <label class="field">
        <span>Lists Web client ID</span>
        <input
          autoCapitalize="none"
          spellcheck={false}
          autoComplete="off"
          value={clientId}
          onInput={(e) => client(e.currentTarget.value.trim())}
          disabled={busy}
        />
      </label>
      <label class="field">
        <span>Restricted Picker browser key</span>
        <input
          autoCapitalize="none"
          spellcheck={false}
          autoComplete="off"
          value={apiKey}
          onInput={(e) => key(e.currentTarget.value.trim())}
          disabled={busy}
        />
      </label>
      <p>
        Restrict this key to Google Picker and the Family lists address on port 8749. It will be visible
        to anyone who can open the installation site when included.
      </p>
      {clientId && !validClient(clientId) && (
        <p role="alert">Use a Web client ID ending in .apps.googleusercontent.com.</p>
      )}
      {apiKey && !validPickerKey(apiKey) && (
        <p role="alert">Use only a 39-character browser key beginning with AIza.</p>
      )}
      {error && <p role="alert">{error}</p>}
      <button
        type="button"
        class="btn primary"
        disabled={busy || !validClient(clientId) || !validPickerKey(apiKey)}
        onClick={() => void submit()}
      >
        Save on display
      </button>
    </details>
  );
}
