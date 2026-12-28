import { useEffect, useState } from 'preact/hooks';
import { useApp } from '../context.ts';
import { host } from '../host.ts';
import { Button, Modal } from '../ui.tsx';
import { useHomeAddress } from './HomeAddress.tsx';
import { QrCode } from './QrCode.tsx';

export function PhoneColorButton({ email, disabled }: { email: string; disabled: boolean }) {
  const { phones, open, task } = useApp();
  const begin = async () => {
    const temporary = !phones.address;
    if (temporary) await phones.startWithoutPairing();
    open(<PhoneColors email={email} temporary={temporary} />);
  };
  const prepare = useHomeAddress(begin);
  return (
    <Button
      kind="quiet"
      label={'Use phone for ' + (email || 'another account')}
      disabled={disabled}
      onClick={() => (phones.address ? void task(begin) : prepare())}
    >
      Use phone
    </Button>
  );
}

function PhoneColors({ email, temporary }: { email: string; temporary: boolean }) {
  const { phones, google, close, busy, task, notify } = useApp();
  const [key] = useState(() => crypto.randomUUID());
  const [code, setCode] = useState<{ redirect: string; url?: string }>();
  const [problem, warn] = useState('');
  const [copied, setCopied] = useState(false);
  const [attempt, retry] = useState(0);
  const [replace, choose] = useState(false);
  useEffect(
    () => () => {
      void host('endPhoneConsent', { key }).catch(() => {});
      if (temporary) void phones.stop().catch(() => {});
    },
    [],
  );
  useEffect(() => {
    let current = true;
    warn('');
    setCode(undefined);
    void host('beginPhoneColors', { google: { key, email, replace } })
      .then((result) => {
        if (current) setCode(result);
        // A calendar refresh can hold the native Google queue past dialog close.
        else void host('endPhoneConsent', { key }).catch(() => {});
      })
      .catch((error) => {
        if (current) warn(error.message);
      });
    return () => {
      current = false;
    };
  }, [attempt]);
  useEffect(() => {
    if (!code?.url || problem || busy || google.refreshing) return;
    let current = true;
    let timer: number;
    async function check() {
      try {
        const status = await host('phoneColorStatus', { key });
        if (!current) return;
        if (status === 'waiting') {
          timer = window.setTimeout(check, 1000);
          return;
        }
        if (status !== 'ready') {
          warn(status === 'expired' ? 'The code expired. Start again.' : 'Google sign-in was canceled.');
          return;
        }
        await task(async () => {
          try {
            await google.run({ action: 'finishPhoneColors', key, colors: google.colors });
            close();
            notify('Phone connected for calendar colors');
          } catch (error) {
            warn(error instanceof Error ? error.message : 'Check the phone sign-in and try again.');
          }
        });
      } catch {
        if (current) warn('Check that private sharing is still running.');
      }
    }
    timer = window.setTimeout(check, 800);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [code, problem, busy, google.refreshing]);
  function start(importFile: boolean) {
    choose(importFile);
    retry((n) => n + 1);
  }
  return (
    <Modal title="Use your phone" subtitle={email}>
      {problem ? (
        <>
          <p role="alert">{problem}</p>
          <Button kind="primary" disabled={busy} onClick={() => start(false)}>
            Start again
          </Button>
        </>
      ) : !code ? (
        <p role="status">Preparing phone sign-in…</p>
      ) : (
        <>
          {code.url && (
            <div class="pair-address">
              <QrCode value={code.url} label="Scan for calendar colors" />
              <div>
                <h3>Scan on home Wi-Fi</h3>
                <p>
                  Tap Continue to Google and choose the account above. Leave this window open. The code
                  works once for 10 minutes.
                </p>
                <small>Only calendar colors are connected. No pairing or event access is needed.</small>
              </div>
            </div>
          )}
          <details open={!code.url} class="profile-box color-preview">
            <summary>{code.url ? 'Change Google Web client' : 'One-time Google setup'}</summary>
            <p>
              In your Google Cloud project, enable the Calendar API. In Google Auth Platform → Clients,
              create a Web application. Add this exact authorized redirect URI.
            </p>
            <p class="copy-address">{code.redirect}</p>
            <Button
              kind="quiet"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(code.redirect);
                  setCopied(true);
                } catch {
                  notify('Select the address and copy it.');
                }
              }}
            >
              {copied ? 'Copied' : 'Copy redirect URI'}
            </Button>
            <Button
              kind="quiet"
              onClick={() =>
                void task(async () => {
                  await google.run({ action: 'setupPage', key: 'clients' });
                })
              }
            >
              Open Google clients
            </Button>
            <p>
              Download its JSON to this PC and choose it below. Keep the file private. After a successful
              sign-in, Windows can reuse the Web client for other phones.
            </p>
            <Button kind="primary" disabled={busy} onClick={() => start(true)}>
              Choose Web client file
            </Button>
          </details>
        </>
      )}
      {temporary && (
        <small>Private sharing started for this sign-in and will stop when this window closes.</small>
      )}
    </Modal>
  );
}
