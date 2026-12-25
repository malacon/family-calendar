import { useState } from 'preact/hooks';
import { useApp } from '../context.ts';
import { Button, Confirm, Modal, TextField, FormActions } from '../ui.tsx';
import { usesIncluded } from '../google.ts';
import { DriveSettings } from './DriveSettings.tsx';
import { InstallLists } from './InstallLists.tsx';
import { PersonalSheets } from './PersonalSheets.tsx';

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
      {!usesIncluded(google) && (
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
      )}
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

// Everything a phone uses while this display sleeps. The owner's Drive holds
// the sheets, but installing the app needs no connection here.
export function FamilyLists() {
  const { google, drive, busy, open } = useApp();
  return (
    <Modal title="Family lists" subtitle="Groceries & My day while the display sleeps">
      <Button onClick={() => open(<InstallLists />)}>Install Family lists</Button>
      <div class="google-box">
        {google.driveKey && drive.linked ? (
          <>
            <SharedShopping />
            <PersonalSheets />
            {(google.shoppingSheet || !!google.personal?.length) && (
              <Button kind="primary" onClick={drive.sync} disabled={busy || drive.running}>
                Sync now
              </Button>
            )}
          </>
        ) : (
          <>
            <p>
              Connect the household owner’s Google Drive to link a shopping sheet or share a personal
              week with this display.
            </p>
            <Button kind="quiet" onClick={() => open(<DriveSettings />)}>
              Set up Google Drive
            </Button>
          </>
        )}
      </div>
    </Modal>
  );
}
