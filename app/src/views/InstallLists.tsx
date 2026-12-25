import { useEffect, useState } from 'preact/hooks';
import { host } from '../host.ts';
import { useHomeAddress } from './HomeAddress.tsx';
import { useApp } from '../context.ts';
import { Button, Modal, Check } from '../ui.tsx';
import { usesIncluded } from '../google.ts';
import {
  sharedLists,
  savedProject,
  rememberProject,
  forgetProject,
  projectNumber,
} from '../list-project.ts';
import { ListProjectFields } from '../ListProjectFields.tsx';
import { QrCode } from './QrCode.tsx';

export function InstallLists() {
  const { google } = useApp();
  const [own, choose] = useState(!usesIncluded(google));
  return own ? <HomeInstall /> : <SharedInstall useOwn={() => choose(true)} />;
}

// The usual path. The phone needs no display, home network or Google project.
function SharedInstall({ useOwn }: { useOwn: () => void }) {
  return (
    <Modal title="Install Family lists" subtitle="Groceries & My day">
      <p>
        Save the app on a phone to use shared lists even when this display sleeps. It connects directly
        to Google.
      </p>
      <div class="pair-address">
        <QrCode value={sharedLists} label="Install Family lists on your phone" />
        <div>
          <h3>Scan on your phone</h3>
          <p>It works from any network.</p>
          <strong aria-label="Family lists address">{sharedLists}</strong>
        </div>
      </div>
      <ol>
        <li>Add the app to your home screen, then open it from there.</li>
        <li>Continue with Google. Each person uses their own account.</li>
        <li>Create the shopping sheet or choose one shared with you. Wait for “Available offline”.</li>
      </ol>
      <p>
        <small>
          This address only hands out the app. Your lists stay in your household’s Google Drive and on
          your phones.
        </small>
      </p>
      <Button kind="text" onClick={useOwn}>
        Install from this display with your own Google project
      </Button>
    </Modal>
  );
}

function HomeInstall() {
  const { busy } = useApp();
  const [url, show] = useState('');
  const [project, setProject] = useState(savedProject);
  const [include, choose] = useState(false);
  const selected = project && include ? project : undefined;
  const [working, work] = useState(false);
  const [message, report] = useState('');
  useEffect(
    () => () => {
      void host('stopLists').catch(() => {});
    },
    [],
  );
  useEffect(() => {
    if (!url) return;
    const tick = setInterval(() => {
      void host('listsRunning')
        .then((ok) => {
          if (!ok) {
            choose(false);
            show('');
            report('Installation ended. You can show a new code.');
          }
        })
        .catch(() => {});
    }, 3000);
    return () => clearInterval(tick);
  }, [url]);
  async function toggle() {
    work(true);
    report('');
    try {
      if (url) {
        await host('stopLists');
        choose(false);
        show('');
      } else {
        show(
          await host('startLists', selected ? { key: selected.clientId, content: selected.apiKey } : {}),
        );
      }
    } catch (error) {
      report(error instanceof Error ? error.message : 'Could not change the installation site.');
    } finally {
      work(false);
    }
  }
  const install = useHomeAddress(toggle, true);
  return (
    <Modal title="Install Family lists" subtitle="Groceries & My day">
      <p>
        Save the app on a phone to use shared lists even when this display sleeps. It connects directly
        to Google.
      </p>
      {url ? (
        <>
          <div class="pair-address">
            <QrCode value={url} label="Install Family lists on your phone" />
            <div>
              <h3>Scan on your phone</h3>
              <p>Use home Wi-Fi for installation. Keep this window open for up to ten minutes.</p>
              <strong aria-label="Family lists address">{url}</strong>
            </div>
          </div>
          <ol>
            <li>Add the app to your home screen, then open it from there.</li>
            <li>
              {selected
                ? 'Check the phone shows project ' + projectNumber(selected.clientId) + '.'
                : 'Enter your Web client ID and Picker browser key.'}{' '}
              Register the address above without the final slash as a JavaScript origin in Google.
            </li>
            <li>Sign in and choose a sheet. Wait for “Available offline” before closing this window.</li>
          </ol>
          <p>Reopen this window to update the app or restore it if the browser clears its storage.</p>
        </>
      ) : (
        <>
          <p>
            Use the same home network for the phone and this display. The code opens just the app files
            for ten minutes, with no access to your household or accounts.
          </p>
          {project ? (
            <>
              <Check checked={include} disabled={working} onChange={choose}>
                Include public settings for project {projectNumber(project.clientId)}
              </Check>
              <p>
                Anyone on this private installation site can see the Web client ID and restricted Picker
                key when included. Check the project number first.
              </p>
              <Button
                kind="quiet"
                disabled={working}
                onClick={() => {
                  try {
                    forgetProject();
                    setProject(undefined);
                    choose(false);
                    report('Removed from this display. Existing phones keep their settings.');
                  } catch {
                    report('Could not remove the project settings.');
                  }
                }}
              >
                Forget project settings
              </Button>
            </>
          ) : (
            <ListProjectFields
              save={async (next) => {
                rememberProject(next);
                setProject(next);
                choose(false);
                report('Settings saved on this display.');
              }}
            />
          )}
          <p>See the guide for the Google setup and an alternative using your own HTTPS site.</p>
        </>
      )}
      {message && (
        <p role="alert" class="note">
          {message}
        </p>
      )}
      <Button
        kind={url ? 'quiet' : 'primary'}
        disabled={working || busy}
        onClick={url ? () => void toggle() : install}
      >
        {working ? 'Please wait…' : url ? 'End installation' : 'Show installation code'}
      </Button>
    </Modal>
  );
}
