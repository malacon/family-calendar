import { useState } from 'preact/hooks';
import { useApp } from '../context.ts';
import { Button, Check, Modal } from '../ui.tsx';

export function Updates() {
  const { updates, version, phones, busy, task } = useApp();
  const [message, report] = useState('');
  const checked =
    updates.check &&
    new Date(updates.check).toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    });
  const look = () =>
    task(async () => {
      report('');
      const next = await updates.run('check');
      if (!next.problem && !next.ready) report('This is the latest version.');
    });
  const install = () =>
    task(async () => {
      await updates.run('install');
      report('Installing. The calendar closes and opens again in about a minute.');
    });
  if (!updates.supported)
    return (
      <Modal title="Updates" subtitle={'Family Calendar ' + version}>
        <p>
          This copy can’t update itself because it wasn’t installed with the setup program. To get
          automatic updates, download the setup program from craigbaker.dev/familycalendar and run it.
          Your household stays on this PC.
        </p>
      </Modal>
    );
  return (
    <Modal
      title="Updates"
      subtitle={'Family Calendar ' + version}
      footer={
        <Button
          kind="primary"
          disabled={busy || updates.working}
          onClick={() => void (updates.ready ? install() : look())}
        >
          {updates.working || (busy && !updates.ready)
            ? 'Checking…'
            : updates.ready
              ? 'Update now'
              : 'Check for updates'}
        </Button>
      }
    >
      <Check
        checked={updates.automatic}
        disabled={busy}
        onChange={(on) =>
          task(async () => {
            await updates.run(on ? 'on' : 'off');
          })
        }
      >
        Update automatically
      </Check>
      <p>
        {updates.automatic
          ? 'The calendar checks once a day and installs updates overnight when the display is idle. If it misses two nights, it uses the next quiet moment.'
          : 'Automatic updates are off. You can still check for updates and install them here.'}
      </p>
      {updates.ready && (
        <p role="status">
          <strong>Version {updates.ready} is ready.</strong>
          {phones.address && ' Phone sharing pauses for a minute while it installs.'}
        </p>
      )}
      {updates.hold && (
        <p class="note">
          This version didn’t install after three tries. Choose Update now to try again.
        </p>
      )}
      {updates.problem && <p class="note">{updates.problem}</p>}
      {message && <p role="status">{message}</p>}
      {checked && <small>Last checked {checked}</small>}
      <p>
        <small>
          Updates come from the project’s GitHub page. GitHub sees this PC’s internet address, and no
          household information is sent.
        </small>
      </p>
    </Modal>
  );
}
