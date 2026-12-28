import { useState } from 'preact/hooks';
import { useApp } from '../context.ts';
import { Button, Confirm, Modal } from '../ui.tsx';
import { host } from '../host.ts';

export function DriveSettings() {
  const { google, drive, busy, task, open, close } = useApp();
  const [connecting, setConnecting] = useState(false);
  const connect = (reconnect: boolean) =>
    void task(async () => {
      setConnecting(true);
      try {
        const result = await google.run({ action: reconnect ? 'reconnectDrive' : 'connectDrive' });
        if (!result.driveKey) throw Error('Google did not confirm the connection.');
        if (reconnect) drive.sync();
        else drive.attach(result.driveKey);
      } finally {
        setConnecting(false);
      }
    });
  const disconnect = () =>
    open(
      <Confirm
        title="Disconnect Google Drive?"
        action="Disconnect"
        onConfirm={() =>
          void task(async () => {
            drive.detach();
            await google.run({ action: 'disconnectDrive' });
            close();
          })
        }
      >
        Stop syncing this display and forget its Drive access. Local groceries and files already in Drive
        will stay in place.
      </Confirm>,
    );
  return (
    <Modal title="Google Drive" subtitle="Optional · Grocery sync and archive">
      {google.driveKey ? (
        <div class="google-box">
          <h3 role="status">{drive.linked ? drive.status || 'Starting sync…' : 'Drive sync paused'}</h3>
          {drive.problem && (
            <p class="note">{drive.problem} Changes stay on this display. Family Calendar will retry.</p>
          )}
          {!drive.linked && (
            <p>
              This household has no connection to the previous folder. Disconnect Drive before starting a
              new one.
            </p>
          )}
          {drive.linked && (
            <>
              {drive.problem && google.driveFromPhone && (
                <p>
                  Allow Drive in phone setup again and use the owner’s original account to reconnect.
                </p>
              )}
              {drive.problem &&
                !google.driveFromPhone &&
                (connecting ? (
                  <Button kind="quiet" onClick={() => void host('cancelGoogle')}>
                    Cancel sign-in
                  </Button>
                ) : (
                  <Button kind="quiet" disabled={busy || drive.running} onClick={() => connect(true)}>
                    Reconnect Drive
                  </Button>
                ))}
              <p>
                The owner’s folder contains a readable Groceries.md and a history of grocery changes.
                Keep the history files intact and edit groceries in Family Calendar.
              </p>
              <div class="backup-actions">
                <Button kind="primary" onClick={drive.sync} disabled={busy || drive.running}>
                  Sync now
                </Button>
                <Button
                  kind="quiet"
                  disabled={busy}
                  onClick={() =>
                    void task(async () => {
                      await google.run({ action: 'openDrive' });
                    })
                  }
                >
                  Open Drive folder
                </Button>
              </div>
              <p>
                To shop or check chores while this display sleeps, open Settings → Phones → Family lists.
              </p>
            </>
          )}
          <Button kind="remove" onClick={disconnect} disabled={busy}>
            Disconnect Drive
          </Button>
        </div>
      ) : (
        <>
          <p>
            Create a folder in the household owner’s Google Drive. Share the current grocery list and its
            history with that account, including checked and removed items. Calendar events, pairings and
            photos stay out of this folder.
          </p>
          <small>
            The archive uses your Drive storage. For independent shopping, connect Drive and then link a
            shopping sheet under Phones → Family lists. Paired browsers can still use private sharing.
          </small>
          <div class="google-box">
            {(!google.included || google.ownClient) && (
              <Button
                kind="text"
                disabled={busy}
                onClick={() =>
                  void task(async () => {
                    await google.run({ action: 'setupPage', key: 'drive' });
                  })
                }
              >
                Enable Drive API in your Google project
              </Button>
            )}
            {!google.configured && (
              <>
                <p>
                  Choose the desktop client JSON from your Google project. The same client works for
                  calendars and Drive.
                </p>
                <Button
                  kind="quiet"
                  disabled={busy}
                  onClick={() =>
                    void task(async () => {
                      await google.run({ action: 'configure' });
                    })
                  }
                >
                  Choose client file
                </Button>
              </>
            )}
            {connecting ? (
              <Button kind="quiet" onClick={() => void host('cancelGoogle')}>
                Cancel sign-in
              </Button>
            ) : (
              <Button
                kind="primary"
                onClick={() => connect(false)}
                disabled={busy || !google.configured}
              >
                Connect Google Drive
              </Button>
            )}
          </div>
        </>
      )}
    </Modal>
  );
}
