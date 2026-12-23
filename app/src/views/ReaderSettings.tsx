import { useEffect, useState } from 'preact/hooks';
import { host, type OnlineReader, type ReaderChoice, type ReaderStatus } from '../host.ts';
import { Button, Choice, FormActions, Modal } from '../ui.tsx';
import { useApp } from '../context.ts';
import { readers } from '../readers.ts';

export function useReader() {
  const { workspace } = useApp();
  const state = useState<ReaderChoice>('off');
  useEffect(() => {
    let current = true;
    if (workspace === 'family')
      void host('cookbookReader')
        .then((choice) => current && state[1](choice))
        .catch(() => {});
    return () => {
      current = false;
    };
  }, [workspace]);
  return state;
}

type Check = ReaderStatus | 'waiting';

function guidance(provider: OnlineReader, status?: Check) {
  const { name, client } = readers[provider];
  switch (status) {
    case 'ready':
      return name + ' sign-in found in ' + client + '.';
    case 'missing':
      return 'Install ' + client + ' for this Windows account, then check again.';
    case 'signIn':
      return (
        'Sign in with ' +
        name +
        ' in ' +
        client +
        '. Changing its sign-in also affects other uses of this app on this PC.'
      );
    case 'unavailable':
      return 'Couldn’t verify the sign-in. Update ' + client + ' and try again.';
    case 'waiting':
      return 'Complete sign-in with ' + client + ', then choose Check again.';
    default:
      return 'Checking ' + client + '…';
  }
}

export function ReaderSettings({ saved }: { saved?: (choice: ReaderChoice) => void }) {
  const { close, task, setError, notify, busy } = useApp();
  const [choice, choose] = useState<ReaderChoice>();
  const [status, setStatus] = useState<Check>();
  const [attempt, retry] = useState(0);
  useEffect(() => {
    let current = true;
    void host('cookbookReader')
      .then((value) => current && choose(value))
      .catch(() => current && setError('Couldn’t open the reader settings.'));
    return () => {
      current = false;
    };
  }, []);
  useEffect(() => {
    if (!choice || choice === 'off') return;
    let current = true;
    void host('checkReader', { key: choice })
      .then((value) => current && setStatus(value))
      .catch(() => current && setStatus('unavailable'));
    return () => {
      current = false;
    };
  }, [choice, attempt]);
  const provider = choice === 'off' ? undefined : choice;
  const enabled = choice === 'off' || status === 'ready';
  const save = async () => {
    if (!enabled || !choice) return;
    if (
      await task(async () => {
        await host('setCookbookReader', { key: choice });
      })
    ) {
      saved?.(choice);
      close();
      notify(provider ? readers[provider].name + ' is available in Cookbooks' : 'Online reader off');
    }
  };
  const setup = (action: 'readerGuide' | 'readerSignIn') => {
    if (provider)
      void task(async () => {
        await host(action, { key: provider });
        if (action === 'readerSignIn') setStatus('waiting');
      });
  };
  return (
    <Modal
      title="Cookbook reader"
      subtitle="On this Windows display"
      onSave={() => void save()}
      footer={<FormActions save="Save reader" disabled={!enabled} />}
    >
      {choice && (
        <Choice<ReaderChoice>
          label="Online reader"
          value={choice}
          onValue={(value) => {
            if (busy) return;
            setStatus(undefined);
            choose(value);
          }}
          choices={[
            { value: 'off', name: 'Off · Read on this PC' },
            { value: 'openai', name: 'ChatGPT by OpenAI' },
            { value: 'claude', name: 'Claude by Anthropic' },
          ]}
        />
      )}
      {provider && (
        <div class="profile-box">
          <p role="status">{guidance(provider, status)}</p>
          {(status === 'missing' || status === 'unavailable') && (
            <Button kind="primary" disabled={busy} onClick={() => setup('readerGuide')}>
              Open {readers[provider].client} guide
            </Button>
          )}
          {status === 'signIn' && (
            <Button kind="primary" disabled={busy} onClick={() => setup('readerSignIn')}>
              Open {readers[provider].client} sign-in
            </Button>
          )}
          <Button
            kind="quiet"
            disabled={busy || !status}
            onClick={() => {
              setStatus(undefined);
              retry(attempt + 1);
            }}
          >
            Check again
          </Button>
        </div>
      )}
      <p>
        Each reading uses the subscription signed in on this PC, including its limits and any extra usage
        charges. Paired devices that can add recipe photos can use it too. Every page is confirmed before
        it’s sent.
      </p>
      <small>
        Family Calendar doesn’t need an API key. Turning the reader off keeps the client signed in.
        Printed text and local AI stay available.
      </small>
    </Modal>
  );
}
