import { useState } from 'preact/hooks';
import type { Workspace } from './host.ts';

type Preferences = { enabled: boolean; spoken: boolean; wake: boolean };

// Wake listening always needs a fresh choice, including after an app restart
// or switching calendars. Never store speech, responses or proposed changes.
export function useVoice(workspace: Workspace) {
  const key = 'family-calendar.voice.' + workspace;
  const [settings, set] = useState<Preferences>(() => {
    const saved = localStorage.getItem(key);
    return { enabled: saved === 'text' || saved === 'spoken', spoken: saved === 'spoken', wake: false };
  });
  function configure(value: Preferences) {
    set(value);
    if (value.enabled) localStorage.setItem(key, value.spoken ? 'spoken' : 'text');
    else localStorage.removeItem(key);
  }
  return { ...settings, configure };
}
