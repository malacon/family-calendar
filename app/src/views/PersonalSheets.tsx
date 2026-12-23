import { useState } from 'preact/hooks';
import { useApp } from '../context.ts';
import { Button, Check, Choice, Confirm, Modal, FormActions } from '../ui.tsx';

function PersonalSetup() {
  const { data, google, task, close } = useApp();
  const choices = data.members.filter((p) => !google.personal?.some((s) => s.member === p.id));
  const [personId, select] = useState(choices[0]?.id);
  const [meals, include] = useState(false);
  const key = google.driveKey;
  if (!key || !choices.length) return null;
  return (
    <Modal
      title="Share a personal week"
      footer={<FormActions save="Create private sheet" />}
      onSave={async () => {
        if (
          await task(async () => {
            await google.run({ action: 'createPersonal', key, personId, meals });
          })
        )
          close();
      }}
    >
      <p>
        Keep seven days of one person’s assigned chores and checkmarks in a new Google Sheet in the
        owner’s Drive. The phone can use it while the display sleeps.
      </p>
      <Choice
        label="Family member"
        choices={choices.map((p) => ({ value: p.id, name: p.name }))}
        value={personId}
        onValue={select}
      />
      <Check checked={meals} onChange={include}>
        Include meal names and times
      </Check>
      <p>
        No events, recipe notes, pictures or shopping items go into this file. People with access can see
        its history and change checkmarks. You’ll choose who can open it in Drive.
      </p>
    </Modal>
  );
}

export function PersonalSheets() {
  const { data, google, drive, task, open, close, busy } = useApp();
  const key = google.driveKey;
  if (!key) return null;
  const shares = google.personal ?? [];
  return (
    <>
      <h3>My day on a phone</h3>
      <p>
        Give each person a separate sheet. Grocery access is independent. Open a sheet in Drive and
        invite only the selected person as an editor. Keep general access restricted.
      </p>
      {shares.map(({ sheet, member, code, meals }) => (
        <section class="profile-box" key={sheet}>
          <strong>
            {data.members.find((m) => m.id === member)?.name ?? 'Removed member'} · {code}
          </strong>
          <p>
            {meals ? 'Chores and meal titles' : 'Chores only'} ·{' '}
            {drive.personal.messages[sheet] ?? 'Connecting…'}
          </p>
          <div class="backup-actions">
            <Button
              kind="quiet"
              disabled={busy}
              onClick={() =>
                void task(async () => {
                  await google.run({ action: 'openPersonal', key, file: sheet });
                })
              }
            >
              Open personal sheet
            </Button>
            <Button
              kind="remove"
              disabled={busy}
              onClick={() =>
                open(
                  <Confirm
                    title="Stop sharing this week?"
                    action="Unlink"
                    onConfirm={async () => {
                      if (
                        await task(async () => {
                          await google.run({ action: 'unlinkPersonal', key, file: sheet });
                        })
                      )
                        close();
                    }}
                  >
                    This stops new updates in both directions. Remove access or delete the sheet in Drive
                    too. Existing offline copies can’t be erased from here.
                  </Confirm>,
                )
              }
            >
              Unlink personal sheet
            </Button>
          </div>
        </section>
      ))}
      {data.members.some((m) => !shares.some((s) => s.member === m.id)) && (
        <Button kind="quiet" disabled={busy} onClick={() => open(<PersonalSetup />)}>
          Share a personal week
        </Button>
      )}
    </>
  );
}
