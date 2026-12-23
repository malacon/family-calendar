import { useState } from 'preact/hooks';
import { useApp } from '../context.ts';
import { Button, Confirm, Modal, TextField, FormActions } from '../ui.tsx';
import { InstallLists } from './InstallLists.tsx';
import { PersonalSheets } from './PersonalSheets.tsx';
import { host } from '../host.ts';

function ShoppingLink() {
  const { google, task, close } = useApp();
  const [link, setLink] = useState('');
  return (
    <Modal
      title="Link shopping sheet"
      onSave={async () => {
        const ok = await task(async () => {
          const match =
            /^https:\/\/docs\.google\.com\/spreadsheets\/d\/([a-zA-Z0-9_-]{1,256})(?:[/?#].*)?$/.exec(
              link.trim(),
            );
          if (!match || !google.driveKey)
            throw Error('Paste the shopping sheet link from the groceries app.');
          await google.run({ action: 'linkShopping', key: google.driveKey, file: match[1] });
        });
        if (ok) close();
      }}
      footer={<FormActions save="Merge groceries" />}
    >
      <p>
        Open the independent shopping app with the household owner’s Google account. Create or open a
        sheet, then copy the link under Sharing &amp; account.
      </p>
      <TextField required label="Shopping sheet link" value={link} maxLength={500} onValue={setLink} />
      <p>
        Merging sends this display’s grocery history, including removed items, to everyone with access to
        the sheet. Their purchases will appear here too. Only use a sheet shared with trusted editors.
      </p>
      <Button
        kind="text"
        onClick={() =>
          void task(async () => {
            await google.run({ action: 'setupPage', key: 'sheets' });
          })
        }
      >
        Enable the Sheets API
      </Button>
    </Modal>
  );
}

function SharedShopping() {
  const { google, drive, busy, task, open, close } = useApp();
  const key = google.driveKey;
  if (!key) return null;
  return (
    <>
      <h3>Shop while the display sleeps</h3>
      {google.shoppingSheet ? (
        <>
          <strong>{drive.shopping.status || 'Connecting shopping sheet…'}</strong>
          {drive.shopping.problem && <p class="note">{drive.shopping.problem}</p>}
          <p>Phones with access sync through the shopping sheet. This display catches up when awake.</p>
          <Button
            kind="quiet"
            disabled={busy || drive.shopping.running}
            onClick={() =>
              open(
                <Confirm
                  title="Unlink shopping sheet?"
                  action="Unlink"
                  onConfirm={async () => {
                    if (
                      await task(async () => {
                        await google.run({ action: 'unlinkShopping', key });
                      })
                    )
                      close();
                  }}
                >
                  Keep both lists. Phones can still use the sheet and this display keeps its Drive
                  archive. Manage access separately in Drive.
                </Confirm>,
              )
            }
          >
            Unlink shopping sheet
          </Button>
        </>
      ) : (
        <>
          <p>
            Use one Google Sheet for shopping from separate accounts, even when private sharing is off.
          </p>
          <Button kind="quiet" disabled={busy} onClick={() => open(<ShoppingLink />)}>
            Link shopping sheet
          </Button>
        </>
      )}
    </>
  );
}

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
    <Modal title="Google Drive" subtitle="Optional · Household sharing">
      <Button onClick={() => open(<InstallLists />)}>Install Family lists</Button>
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
              <SharedShopping />
              <PersonalSheets />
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
            shopping sheet created on a phone. Paired browsers can still use private sharing.
          </small>
          <div class="google-box">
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
