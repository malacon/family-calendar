import { useEffect, useState } from 'preact/hooks';
import { ManageHomeAddress, useHomeAddress } from './HomeAddress.tsx';
import { QrCode } from './QrCode.tsx';
import { deviceKeys, type Device } from '../companion/access.ts';
import { useApp } from '../context.ts';
import { writerId } from '../domain/model.ts';
import { host } from '../host.ts';
import { readers } from '../readers.ts';
import { Button, Check, Choice, Confirm, FormActions, Modal } from '../ui.tsx';
import { useReader } from './ReaderSettings.tsx';

function Address({ url }: { url: string }) {
  return (
    <div class="pair-address">
      <QrCode value={url} label="Scan to open the companion" />
      <div>
        <h3>Scan with your phone</h3>
        <p>
          Or open this address on a computer on the same home network. Stop if you see a certificate
          warning.
        </p>
        <strong aria-label="Companion address">{url}</strong>
      </div>
    </div>
  );
}

function ConnectionHelp() {
  return (
    <Modal title="How to connect" subtitle="Home Wi-Fi · One-time setup" wide>
      <div>
        <h3>1. Join your home Wi-Fi</h3>
        <p>
          Connect the phone and display to the same home network. A wired display works too. In Windows
          use a Private network profile for your trusted home network. Guest Wi-Fi may block the display.
        </p>
      </div>
      <div>
        <h3>2. Give this display a secure address</h3>
        <p>
          Start sharing to review the address setup. A random name and this PC’s local address appear in
          public DNS. The name appears in public certificate logs. Your household stays on the display.
          If Windows asks, allow access on private networks only. Never forward a router port.
        </p>
      </div>
      <div>
        <h3>3. Scan and compare</h3>
        <p>
          Scan the code in your phone’s camera. Open it in your usual browser, name the phone and request
          pairing. Only approve if the six digits match. Stop if you see a certificate warning.
        </p>
      </div>
      <div>
        <h3>4. Add an icon if you like</h3>
        <p>
          Wait for Synced in the paired browser. In Chrome on iPhone, tap Share → Add to Home Screen →
          Add. Open the new icon while sharing is on. Keep your existing pairing on the display.
        </p>
      </div>
      <small>
        Keep the display awake for direct access. For trips, install Family lists or take a copy from the
        phone icon in Groceries.
      </small>
    </Modal>
  );
}

export function GroceryActivity() {
  const { data, phones } = useApp();
  const titles = new Map<string, string>();
  const names = new Map(
    phones.devices.flatMap((d) => deviceKeys(d).map((key) => [writerId(key), d.name] as const)),
  );
  const history = (data.groceryJournal ?? []).flatMap((entry) => {
    if (entry.kind !== 'remove' && entry.item.title) titles.set(entry.item.id, entry.item.title);
    if (entry.device === 'initial') return [];
    const verb =
      entry.kind === 'add'
        ? 'Added'
        : entry.kind === 'remove'
          ? 'Removed'
          : entry.item.done === undefined
            ? 'Edited'
            : entry.item.done
              ? 'Checked off'
              : 'Reopened';
    return [
      {
        id: entry.device + '-' + entry.n,
        action: verb + ' ' + (titles.get(entry.item.id) ?? 'an item'),
        name: entry.device === 'wall' ? 'Display' : (names.get(entry.device) ?? 'Former device'),
        time: entry.at
          ? new Date(entry.at).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })
          : '',
      },
    ];
  });
  return (
    <Modal
      title="Grocery activity"
      subtitle="Last 50 changes in sync order. Times come from each device."
    >
      <ol class="grocery-activity" tabIndex={0} aria-label="Recent grocery changes">
        {history
          .slice(-50)
          .reverse()
          .map((row) => (
            <li key={row.id}>
              {row.action}
              <small>{[row.name, row.time].filter(Boolean).join(' · ')}</small>
            </li>
          ))}
      </ol>
    </Modal>
  );
}

function Permissions({
  photos,
  events,
  allowPhotos,
  allowEvents,
}: {
  photos: boolean;
  events: boolean;
  allowPhotos: (value: boolean) => void;
  allowEvents: (value: boolean) => void;
}) {
  const [reader] = useReader();
  return (
    <>
      <Check checked={photos} onChange={allowPhotos}>
        Allow recipe and album photos
      </Check>
      {photos && reader !== 'off' && (
        <small>
          Includes reading recipe pages with the {readers[reader].name} subscription on this PC. The
          person using the device confirms each page before it goes to {readers[reader].company}.
        </small>
      )}
      <Check checked={events} onChange={allowEvents}>
        Show today’s event titles and times
      </Check>
      {events && (
        <small>
          Includes shared events and those shown for this person on the display. Only approve when
          calendar owners agree.
        </small>
      )}
    </>
  );
}

function EditPermissions({ device }: { device: Device }) {
  const { phones, close, task } = useApp();
  const [photos, allowPhotos] = useState(device.photos === true);
  const [events, allowEvents] = useState(device.events === true);
  function save() {
    void task(async () => {
      phones.permissions(device.key, photos, events);
      close();
    });
  }
  return (
    <Modal
      title="Device permissions"
      subtitle={device.name}
      onSave={save}
      footer={<FormActions save="Save permissions" />}
    >
      <Permissions photos={photos} events={events} allowPhotos={allowPhotos} allowEvents={allowEvents} />
      <small>
        Allow photos only on a trusted device. Turning permission off discards any unsent photo draft
        when this device reconnects.
      </small>
    </Modal>
  );
}

function SetupPermission({ device }: { device: Device }) {
  const { phones, close, google } = useApp();
  const [drive, allow] = useState(false);
  return (
    <Confirm
      title={'Allow setup on ' + device.name + '?'}
      action="Allow for 10 minutes"
      destructive={false}
      onConfirm={() => {
        phones.setup.allow(device.key, drive);
        close();
      }}
    >
      This trusted device can edit people and display preferences, set the weather location and connect
      view-only calendars. This ends setup on any other device.
      {(!google.driveKey || google.driveFromPhone) && (
        <>
          <Check checked={drive} onChange={allow}>
            Allow connecting the owner’s Drive
          </Check>
          <small>
            Only allow the household owner. Their Drive can receive the entire grocery history, including
            removed items. They can also prepare public Google settings for Family lists.
          </small>
        </>
      )}
    </Confirm>
  );
}

function DeviceList() {
  const { data, phones, open } = useApp();
  return (
    <>
      {phones.devices.map((device) => (
        <div class="paired-device" key={device.key}>
          <span>
            {device.name}
            <small>
              {data.members.find((m) => m.id === device.member)?.name ?? 'Member removed'}
              {!!device.icons?.length && ' · Home Screen linked'}
              {device.photos && ' · Can send photos'}
              {device.events && ' · Sees today’s events'}
            </small>
          </span>
          <Button
            kind="quiet"
            label={'Permissions for ' + device.name}
            onClick={() => open(<EditPermissions device={device} />)}
          >
            Permissions
          </Button>
          {phones.address &&
            data.members.some((m) => m.id === device.member) &&
            (phones.setup.editor === device.key ? (
              <Button kind="quiet" onClick={() => phones.setup.end(device.key)}>
                End setup
              </Button>
            ) : (
              <Button
                kind="quiet"
                label={'Allow setup on ' + device.name}
                onClick={() => open(<SetupPermission device={device} />)}
              >
                Allow setup
              </Button>
            ))}
          <Button
            kind="remove"
            label={'Revoke ' + device.name}
            onClick={() => phones.revoke(device.key)}
          >
            Revoke
          </Button>
        </div>
      ))}
      <small>
        Revoking blocks the browser and its linked icons immediately. Each clears its offline copy and
        unsent edits when it reconnects.
      </small>
    </>
  );
}

export function PairedDevices() {
  const { data, phones } = useApp();
  return (
    <Modal title="Paired devices" subtitle={'Private access to ' + data.household} wide>
      {phones.devices.length ? <DeviceList /> : <p>No devices are paired with this display.</p>}
    </Modal>
  );
}

export function PhoneSettings() {
  const { workspace, data, phones, task, busy, setError, open } = useApp();
  const { address, invite, devices } = phones;
  const start = useHomeAddress(phones.start);
  const setup = workspace === 'demo';
  const [existing, setExisting] = useState<boolean | undefined>(setup ? undefined : false);
  const [allowDrive, setDrive] = useState(false);
  const [member, setMember] = useState(data.members[0].id);
  const [photos, allowPhotos] = useState(false);
  const [events, allowEvents] = useState(false);
  useEffect(() => {
    setDrive(false);
    allowPhotos(false);
    allowEvents(false);
  }, [invite?.request?.key]);
  useEffect(() => {
    if (setup) void host('exists', { workspace: 'family' }).then(setExisting).catch(setError);
    return phones.cancel;
  }, []);
  useEffect(() => {
    if (!invite) return;
    const timer = window.setTimeout(phones.cancel, Math.max(0, invite.expires - Date.now()));
    return () => clearTimeout(timer);
  }, [invite]);
  const request = invite?.request;
  return (
    <Modal
      title="Phone companion"
      wide
      subtitle={setup ? 'Set up your household' : 'Private access to ' + data.household}
      footer={
        address ? (
          <Button kind="remove" disabled={busy} onClick={() => void task(phones.stop)}>
            Stop sharing
          </Button>
        ) : undefined
      }
    >
      {phones.interrupted && (
        <p class="note" role="status">
          Sharing stopped. Check your home network and start sharing again.
        </p>
      )}
      {existing ? (
        <p>Switch from Demo to your household in Settings before pairing a device.</p>
      ) : !address ? (
        <>
          <p>
            Use a phone or computer to{' '}
            {setup ? 'create your household' : 'share groceries and assigned chores'}. Connect both
            devices to the same home Wi-Fi. All you need on the phone is a browser.
          </p>
          <small>
            Approve only devices you trust. Sharing ends when you stop it, the PC sleeps, you switch to
            Demo or you close Family Calendar.
          </small>
          <Button kind="primary" icon="phone" disabled={busy || existing === undefined} onClick={start}>
            {busy ? 'Starting…' : 'Start sharing'}
          </Button>
          <ManageHomeAddress />
          <Button kind="text" icon="book" onClick={() => open(<ConnectionHelp />)}>
            How to connect
          </Button>
        </>
      ) : request ? (
        invite.approved ? (
          <p role="status">
            Finish setup on {request.name}. Keep this screen open. Setup expires in ten minutes.
          </p>
        ) : (
          <>
            <h3>Check the code on {request.name}</h3>
            <strong class="pair-code" aria-label="Pairing code">
              {request.code}
            </strong>
            {setup ? (
              <>
                <p>
                  This device can create your household and connect view-only calendars for ten minutes.
                  Demo stays private.
                </p>
                <Check checked={allowDrive} onChange={setDrive}>
                  Allow connecting the owner’s Drive
                </Check>
                <small>
                  Only allow the household owner. This grants permission to send grocery history to their
                  Drive and prepare public Google settings for Family lists.
                </small>
              </>
            ) : (
              <Choice
                label="Pair with"
                value={member}
                onValue={setMember}
                choices={data.members.map((m) => ({ name: m.name, value: m.id }))}
              />
            )}
            <Permissions
              photos={photos}
              events={events}
              allowPhotos={allowPhotos}
              allowEvents={allowEvents}
            />
            <p>
              Approve only if the codes match. This browser can view and add chores for anyone in the
              family.
            </p>
            <div class="backup-actions">
              <Button
                kind="primary"
                onClick={() => phones.approve(setup ? '' : member, photos, events, allowDrive)}
              >
                Approve device
              </Button>
              <Button kind="quiet" onClick={phones.cancel}>
                Deny
              </Button>
            </div>
          </>
        )
      ) : (
        <>
          <Address url={address} />
          {invite ? (
            <small role="status">Accepting a request for two minutes. Keep this screen open.</small>
          ) : (
            <Button kind="quiet" icon="plus" onClick={phones.inviteDevice}>
              Pair another device
            </Button>
          )}
        </>
      )}
      {!setup && devices.length > 0 && (
        <div>
          <h3>Remembered devices</h3>
          <DeviceList />
        </div>
      )}
    </Modal>
  );
}
