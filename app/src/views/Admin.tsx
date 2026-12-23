import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import { useApp } from '../context.ts';
import { host } from '../host.ts';
import { Button, FormActions, Modal, TextField } from '../ui.tsx';

function Pin({ label, value, set }: { label: string; value: string; set: (value: string) => void }) {
  return (
    <TextField
      label={label}
      value={value}
      required
      type="password"
      inputMode="numeric"
      pattern="[0-9]{4,8}"
      maxLength={8}
      autoComplete="off"
      onValue={set}
    />
  );
}

// A new entry from the dashboard requires a fresh unlock. Nested dialogs
// share the already open settings panel until it closes.
export function Admin({ children }: { children: ComponentChildren }) {
  const { adminPin, task } = useApp();
  const [unlocked, unlock] = useState(false);
  const [pin, set] = useState('');
  if (!adminPin || unlocked) return <>{children}</>;
  const submit = () =>
    void task(async () => {
      await host('checkPin', { key: pin });
      set('');
      unlock(true);
    });
  return (
    <Modal
      title="Unlock settings"
      protectDraft={false}
      onSave={submit}
      footer={<FormActions save="Unlock" />}
    >
      <Pin label="Administrator PIN" value={pin} set={set} />
    </Modal>
  );
}

export function PinEditor() {
  const { adminPin, setAdminPin, setError, task, closeAll, notify, busy } = useApp();
  const [current, previous] = useState('');
  const [pin, set] = useState('');
  const [confirm, repeat] = useState('');
  const save = async (remove = false) => {
    if (!remove && pin !== confirm) return setError('Enter the same PIN twice.');
    if (
      await task(async () => {
        await host('setPin', { key: current, content: remove ? '' : pin });
        setAdminPin(!remove);
      })
    ) {
      closeAll();
      notify(remove ? 'Administrator PIN removed' : 'Administrator PIN saved');
    }
  };
  return (
    <Modal
      title="Administrator PIN"
      subtitle="This Windows display only"
      onSave={() => void save()}
      footer={
        <FormActions save="Save PIN">
          {adminPin && (
            <Button kind="remove" disabled={busy || !current} onClick={() => void save(true)}>
              Remove PIN
            </Button>
          )}
        </FormActions>
      }
    >
      <p>
        Use 4 to 8 digits for Settings, device pairing, family members, weather location, Google
        connections and album management. Anyone can still use the dashboard and edit shared plans.
      </p>
      {adminPin && <Pin label="Current PIN" value={current} set={previous} />}
      <Pin label="New PIN" value={pin} set={set} />
      <Pin label="Confirm PIN" value={confirm} set={repeat} />
      <small>This helps prevent accidental changes. Protect the PC with your Windows sign-in.</small>
    </Modal>
  );
}
