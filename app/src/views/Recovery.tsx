import { useEffect, useState } from 'preact/hooks';
import { host, type Snapshot, type Workspace } from '../host.ts';
import { parseCalendar, pictureKeys, type Dashboard } from '../domain/model.ts';
import { demoCalendar } from '../domain/seed.ts';
import { Button } from '../ui.tsx';

export function backupLabel(item: Snapshot) {
  const date = new Date(item.updated).toLocaleString('en-US', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
  return (item.key === 'previous' ? 'Previous save' : 'Daily copy') + ' · ' + date;
}

export function describeCalendar(d: Dashboard) {
  const count = (n: number, item: string) => n + ' ' + item + (n === 1 ? '' : 's');
  return [
    d.household,
    count(d.members.length, 'family member'),
    count(d.events.length, 'event'),
    count(d.chores.length, 'chore'),
    count(d.lists.length, 'list'),
    count(d.meals.length, 'meal'),
    count(d.recipes.length, 'recipe'),
    count(d.photos.length, 'photo'),
  ].join(' · ');
}

// A backup from another profile must never silently mix examples with personal data.
export async function previewCopy(workspace: Workspace, key?: string) {
  if (key) {
    const raw = await host('open', { workspace, key });
    if (raw === null) throw new Error('This recovery copy is no longer available.');
    return parseCalendar(raw);
  }
  const archive = await host('import');
  if (!archive) return null;
  try {
    if (archive.workspace !== workspace) {
      throw new Error(
        archive.workspace === 'family'
          ? 'This is a household backup. Choose “Use my household” to restore it.'
          : 'This is a demo backup. Switch to Demo to restore it.',
      );
    }
    return parseCalendar(archive.content);
  } catch (reason) {
    await host('cancelImport');
    throw reason;
  }
}

export function Recovery({
  message,
  workspace,
  retry,
  beforeRestore,
  back,
  openProfile,
}: {
  message: string;
  workspace?: Workspace;
  retry: () => Promise<void>;
  beforeRestore: () => void;
  back?: () => void;
  openProfile: (target: Workspace) => Promise<void>;
}) {
  const [snapshots, setSnapshots] = useState<Snapshot[]>([]);
  const [preview, setPreview] = useState<{ data: Dashboard; external: boolean; freshDemo?: boolean }>();
  const [familyExists, setFamilyExists] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const fail = (e: unknown) => setError(e instanceof Error ? e.message : String(e));
  useEffect(() => {
    if (workspace) void host('history', { workspace }).then(setSnapshots).catch(fail);
    if (workspace === 'demo' && !back)
      void host('exists', { workspace: 'family' }).then(setFamilyExists).catch(fail);
  }, [workspace]);
  const review = async (key?: string) => {
    if (!workspace) return;
    setBusy(true);
    setError('');
    try {
      const data = await previewCopy(workspace, key);
      if (data) setPreview({ data, external: !key });
    } catch (reason) {
      fail(reason);
    } finally {
      setBusy(false);
    }
  };
  const restore = async () => {
    if (!preview || !workspace) return;
    setBusy(true);
    setError('');
    try {
      if (preview.external) await host('restorePictures', { keys: pictureKeys(preview.data) });
      beforeRestore();
      await host('save', { workspace, content: JSON.stringify(preview.data) });
      setPreview(undefined);
      await retry();
    } catch (reason) {
      if (preview.external) setPreview(undefined);
      fail(reason);
    } finally {
      setBusy(false);
    }
  };
  const switchProfile = () => {
    setBusy(true);
    void openProfile(workspace === 'demo' ? 'family' : 'demo').finally(() => setBusy(false));
  };
  return (
    <main class="center-screen recovery-screen">
      <section class="panel recovery">
        <h1>Family Calendar</h1>
        <p>{message}</p>
        {workspace && (
          <p>
            The {workspace === 'demo' ? 'demo' : 'household'} file hasn’t been replaced. You can review a
            backup before restoring it.
          </p>
        )}
        {error && <p role="alert">{error}</p>}
        {preview ? (
          <>
            {preview.freshDemo && (
              <p>
                This replaces the damaged Demo calendar with fresh sample plans. Your household stays
                separate.
              </p>
            )}
            <p>{describeCalendar(preview.data)}</p>
            {workspace === 'family' && <p>Restoring clears paired devices and pauses Drive sync.</p>}
            <Button kind="primary" disabled={busy} onClick={restore}>
              Replace with this copy
            </Button>
            <Button
              kind="quiet"
              disabled={busy}
              onClick={() => {
                if (preview.external) void host('cancelImport');
                setPreview(undefined);
              }}
            >
              Cancel
            </Button>
          </>
        ) : (
          <>
            <Button
              kind="primary"
              onClick={() => {
                setBusy(true);
                void retry().finally(() => setBusy(false));
              }}
              disabled={busy}
            >
              Try again
            </Button>
            {back && (
              <Button kind="quiet" disabled={busy} onClick={back}>
                Go back
              </Button>
            )}
            {workspace && (
              <Button kind="quiet" disabled={busy} onClick={() => void review()}>
                Open backup file
              </Button>
            )}
            {!back && (workspace === 'family' || familyExists) && (
              <Button kind="quiet" disabled={busy} onClick={switchProfile}>
                {workspace === 'family' ? 'Open Demo instead' : 'Open my household'}
              </Button>
            )}
            {workspace === 'demo' && (
              <Button
                kind="quiet"
                disabled={busy}
                onClick={() => {
                  setError('');
                  setPreview({ data: demoCalendar(), external: false, freshDemo: true });
                }}
              >
                Review a fresh Demo
              </Button>
            )}
            {!!snapshots.length && (
              <section class="recovery-history">
                <h2>Recovery copies</h2>
                {snapshots.map((item) => (
                  <Button
                    key={item.key}
                    disabled={busy}
                    kind="quiet"
                    onClick={() => void review(item.key)}
                  >
                    {backupLabel(item)}
                  </Button>
                ))}
              </section>
            )}
          </>
        )}
      </section>
    </main>
  );
}
