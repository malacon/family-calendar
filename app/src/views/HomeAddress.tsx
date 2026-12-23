import { useState, useEffect, useRef } from 'preact/hooks';
import { host, type HomeStatus } from '../host.ts';
import { useApp } from '../context.ts';
import { Button, Check, Choice, Confirm, Modal } from '../ui.tsx';
import { QrCode } from './QrCode.tsx';

function AddressTerms() {
  const [reply, setReply] = useState<{ url: string; text: string }>();
  async function copy(url: string) {
    try {
      await navigator.clipboard.writeText(url);
      setReply({ url, text: 'Link copied.' });
    } catch {
      setReply({ url, text: 'Scan this code or copy the address above.' });
    }
  }
  return (
    <Modal title="Address terms" subtitle="Read on your phone" wide>
      {[
        ['Lancert terms', 'https://lancert.dev/terms'],
        ['Lancert privacy', 'https://lancert.dev/privacy'],
        [
          'Let’s Encrypt Subscriber Agreement',
          'https://letsencrypt.org/documents/LE-SA-v1.8-July-06-2026.pdf',
        ],
      ].map(([label, url]) => (
        <div class="pair-address" key={url}>
          <QrCode value={url} label={label} />
          <div>
            <h3>{label}</h3>
            <strong>{url}</strong>
            <Button kind="text" label={'Copy link for ' + label} onClick={() => void copy(url)}>
              Copy link
            </Button>
            {reply?.url === url && <small role="status">{reply.text}</small>}
          </div>
        </div>
      ))}
    </Modal>
  );
}

type Begin = () => Promise<void>;

export function ManageHomeAddress() {
  const { task, open, busy } = useApp();
  const [registered, show] = useState(false);
  useEffect(() => {
    if (busy) return;
    let mounted = true;
    void host('hasHome')
      .then((saved) => {
        if (mounted) show(saved);
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, [busy]);
  if (!registered) return null;
  const manage = () =>
    void task(async () => {
      const status = await host('homeStatus');
      open(<HomeAddress status={status} />);
    });
  return (
    <Button kind="quiet" disabled={busy} onClick={manage}>
      Home address
    </Button>
  );
}

function RemoveAddress({ name }: { name: string }) {
  const { task, close, phones, open } = useApp();
  const remove = () =>
    void task(async () => {
      await host('removeHome', { key: name });
      phones.forget();
      close(2);
    });
  return (
    <Button
      kind="remove"
      onClick={() =>
        open(
          <Confirm title="Remove this home address?" action="Disable address" onConfirm={remove}>
            <p>
              Sync pending changes first. This permanently disables {name} in DNS and forgets this
              display’s phone pairings. You’ll need to pair again and update Google’s approved addresses.
            </p>
            <p>
              This leaves your household, Google files and downloaded phone copies in place. Public
              certificate logs and provider records remain.
            </p>
          </Confirm>,
        )
      }
    >
      Remove address
    </Button>
  );
}

export function useHomeAddress(begin: Begin, install = false) {
  const { open, task } = useApp();
  return () =>
    void task(async () => {
      const status = await host('homeStatus');
      if (status.ready) await begin();
      else open(<HomeAddress status={status} begin={begin} install={install} />);
    });
}

function HomeAddress({
  status: initial,
  begin,
  install,
}: {
  status: HomeStatus;
  begin?: Begin;
  install?: boolean;
}) {
  const { busy, close, open, task } = useApp();
  const [status, update] = useState(initial);
  const checkAgain = () =>
    void task(async () => {
      const next = await host('homeStatus');
      accept(false);
      select(next.networks.length === 1 ? next.networks[0].key : '');
      update(next);
      if (next.ready && begin) {
        close();
        await begin();
      }
    });
  const [agree, accept] = useState(false);
  const [key, select] = useState(status.networks.length === 1 ? status.networks[0].key : '');
  const network = status.networks.find((n) => n.key === key);
  const cancel = (
    <Button kind="quiet" disabled={busy} onClick={() => close()}>
      Cancel
    </Button>
  );
  const saved = status.address;
  const [progress, showProgress] = useState<string>();
  const stopRequested = useRef(false);
  const [stopped, setStopped] = useState(false);
  const stop = () => {
    stopRequested.current = true;
    setStopped(true);
    void host('stopHomeSetup').catch(() => {});
  };
  const start = () =>
    void task(async () => {
      const chosen = saved?.key ?? network?.key;
      if (!chosen || (!saved && (!agree || !begin))) return;
      stopRequested.current = false;
      setStopped(false);
      const options = { key: chosen, value: saved ? true : agree };
      try {
        showProgress(saved?.host || '');
        const name = saved?.host ?? (await host('reserveHome', options));
        if (!stopRequested.current) {
          showProgress(name);
          await host('prepareHome', options);
        }
      } catch (error) {
        if (!stopRequested.current) throw error;
      } finally {
        // Reservation can succeed before certificate issuance. Retrying must
        // continue that reservation, even after the app has been closed.
        const next = await host('homeStatus').catch(() => undefined);
        if (next) {
          update(next);
          select(next.networks.length === 1 ? next.networks[0].key : '');
          accept(false);
        }
        showProgress(undefined);
      }
      if (stopRequested.current || !begin) return;
      close();
      await begin();
    });
  if (progress !== undefined)
    return (
      <Modal
        title="Preparing your home address"
        subtitle="One-time setup on this display"
        footer={
          <Button kind="quiet" onClick={stop} disabled={stopped}>
            {stopped ? 'Stopping…' : 'Stop setup'}
          </Button>
        }
      >
        <p role="status">
          {progress
            ? 'Requesting a trusted certificate for ' + progress + '.'
            : 'Reserving your home address.'}
        </p>
        <p>This can take a couple of minutes. Keep the display connected to the internet.</p>
        <small>
          Stopping keeps any reserved name so you can retry or remove it later. Sharing stays off.
        </small>
      </Modal>
    );
  if (saved) {
    return (
      <Modal
        title="Home address"
        subtitle="This display"
        footer={
          <>
            {cancel}
            {!saved.connected && (
              <Button disabled={busy} onClick={checkAgain} kind="primary">
                Check again
              </Button>
            )}
            {saved.connected && (!status.ready || saved.due) && (
              <Button disabled={busy} onClick={start} kind="primary">
                {busy ? 'Preparing address…' : 'Retry certificate'}
              </Button>
            )}
          </>
        }
      >
        <h3>{saved.host}</h3>
        {stopped && <p role="status">Setup stopped. Sharing is off. Your address is saved.</p>}
        <p>Local address · {saved.ip}</p>
        {saved.expires && <p>Certificate expires {new Date(saved.expires).toLocaleDateString()}.</p>}
        {!saved.connected ? (
          <>
            <p>
              The home connection changed. Return to the original private network or restore this PC’s
              address in your router. For a permanent move, remove this address before setting up
              another.
            </p>
            <Button
              onClick={() =>
                void task(async () => {
                  await host('networkSettings');
                })
              }
              disabled={busy}
            >
              Open network settings
            </Button>
          </>
        ) : !status.ready ? (
          <p>The name is reserved. Retry to finish the secure connection using the same address.</p>
        ) : (
          <p>
            Start sharing when you want to connect. Stopping closes access and keeps your address and
            paired phones.
          </p>
        )}
        {saved.due && status.ready && (
          <p>
            Renewal is due. You can keep sharing until the expiry date and retry with an internet
            connection.
          </p>
        )}
        {saved.due && status.ready && saved.retry && (
          <small>
            The next automatic renewal attempt can run while sharing after{' '}
            {new Date(saved.retry).toLocaleString()}.
          </small>
        )}
        <small>
          Keep this display on the same local address. A DHCP reservation in your router can help.
        </small>
        <RemoveAddress name={saved.host} />
      </Modal>
    );
  }
  if (!begin && status.networks.length)
    return (
      <Modal title="Home address" subtitle="This display">
        <p>
          No address is registered. Choose Start sharing to review setup before any connection opens.
        </p>
      </Modal>
    );
  if (!status.networks.length)
    return (
      <Modal
        title="Connect to your home network"
        subtitle="Sharing is off"
        footer={
          <>
            {cancel}
            <Button kind="primary" onClick={checkAgain} disabled={busy}>
              Check again
            </Button>
          </>
        }
      >
        <p>
          Connect this display to your home Wi-Fi or Ethernet. Check that Windows shows a Private network
          and start sharing again.
        </p>
        <p>
          Open the connection’s Properties and check Network profile type. Use Private only on a network
          you trust. Leave shared or public Wi-Fi set to Public.
        </p>
        <Button
          onClick={() =>
            void task(async () => {
              await host('networkSettings');
            })
          }
          disabled={busy}
        >
          Open network settings
        </Button>
      </Modal>
    );
  return (
    <Modal
      protectDraft={false}
      title="Set up a home address"
      subtitle="One-time setup on this display"
      wide
      footer={
        <>
          {cancel}
          <Button kind="primary" disabled={busy || !network || !agree} onClick={start}>
            {busy
              ? 'Preparing address…'
              : install
                ? 'Create address and install'
                : 'Create address and share'}
          </Button>
        </>
      }
    >
      {status.networks.length > 1 && !busy ? (
        <Choice
          label="Home network"
          value={key}
          choices={[
            { value: '', name: 'Choose your home connection' },
            ...status.networks.map((n) => ({ value: n.key, name: n.label + ' · ' + n.ip })),
          ]}
          onValue={(value) => {
            select(value);
            accept(false);
          }}
        />
      ) : (
        <h3>
          {network?.label} · {network?.ip}
        </h3>
      )}
      <p>
        Your phone will open this display in a browser over home Wi-Fi. If Windows asks, allow access on
        private networks only.
      </p>
      {install && (
        <small>
          This opens only the installation site for ten minutes. Pairing and setup stay separate.
        </small>
      )}
      <p>
        Lancert puts a random name and this PC’s local address in public DNS. The name appears in public
        certificate logs. No calendar or photos go to the address service.
      </p>
      <small>
        Setup needs internet and can take two minutes. The free certificate renews automatically while
        sharing. Keep this PC on the same local address.
      </small>
      <Button kind="text" icon="book" onClick={() => open(<AddressTerms />)} disabled={busy}>
        Read terms and privacy
      </Button>
      <Check checked={agree} onChange={accept} disabled={busy || !network}>
        I agree to the Lancert terms and the Let’s Encrypt Subscriber Agreement for this address.
      </Check>
    </Modal>
  );
}
