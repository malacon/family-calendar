import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { useApp } from '../context.ts';
import { dateKey } from '../domain/dates.ts';
import {
  confirmed,
  commitVoice,
  parseSpeech,
  planReply,
  propose,
  type VoicePlan,
} from '../domain/voice.ts';
import { host, voiceForeground } from '../host.ts';
import { Icon } from '../icons.tsx';
import { Button } from '../ui.tsx';
import '../styles/voice.css';

type Approval = Extract<VoicePlan, { kind: 'purchase' | 'chore' }>;
type Phase = 'idle' | 'waiting' | 'listening' | 'thinking' | 'speaking' | 'saving';
const statuses: Record<Phase, string> = {
  idle: 'Microphone off',
  waiting: 'Waiting for “Hey Calendar”',
  listening: 'Listening…',
  thinking: 'Microphone off · Checking the command…',
  speaking: 'Microphone off · Speaking…',
  saving: 'Microphone off · Saving…',
};

export function VoicePanel() {
  const app = useApp();
  const latest = useRef(app);
  latest.current = app;
  const { voice, workspace, today, page } = app;
  const [phase, stage] = useState<Phase>('idle');
  const [message, report] = useState('');
  const [pending, ask] = useState<Approval>();
  const [pause, setPause] = useState(document.hidden || !voiceForeground);
  const running = useRef('');
  const expires = useRef(0);
  const replyPage = useRef(page);
  function stop() {
    const key = running.current;
    running.current = '';
    if (key) void host('stopVoice', { key }).catch(() => {});
  }
  function clear(text = '') {
    stop();
    stage('idle');
    ask(undefined);
    expires.current = 0;
    report(text);
  }
  function start(next: Phase) {
    stop();
    const key = (running.current = crypto.randomUUID());
    stage(next);
    return key;
  }
  const available = (key: string) =>
    running.current === key &&
    voiceForeground &&
    !document.hidden &&
    !document.querySelector('dialog[open]') &&
    latest.current.today === dateKey() &&
    latest.current.workspace === workspace;

  useLayoutEffect(() => {
    const decode = (event: Event) => {
      if ((event as CustomEvent).detail === running.current) stage('thinking');
    };
    const visibility = () => {
      const paused = document.hidden || !voiceForeground;
      setPause(paused);
      if (paused) clear();
    };
    window.addEventListener('voice-foreground', visibility);
    window.addEventListener('voice-decoding', decode);
    document.addEventListener('visibilitychange', visibility);
    return () => {
      stop();
      window.removeEventListener('voice-decoding', decode);
      window.removeEventListener('voice-foreground', visibility);
      document.removeEventListener('visibilitychange', visibility);
    };
  }, []);
  useLayoutEffect(() => {
    if (replyPage.current !== page) clear();
    replyPage.current = page;
  }, [page]);
  useLayoutEffect(() => {
    clear();
  }, [today]);
  useLayoutEffect(() => {
    if (!pending) return;
    const alarm = window.setTimeout(
      () => clear('Canceled. Nothing changed.'),
      Math.max(0, expires.current - Date.now()),
    );
    return () => clearTimeout(alarm);
  }, [pending]);
  useEffect(() => {
    if (!message || pending || phase !== 'idle') return;
    const alarm = window.setTimeout(() => report(''), 12000);
    return () => clearTimeout(alarm);
  }, [message, pending, phase]);

  function stopWaiting() {
    voice.configure({ ...voice, wake: false });
    clear('Wake listening stopped.');
  }
  function off() {
    clear();
    voice.configure({ enabled: false, wake: false, spoken: false });
  }
  async function respond(text: string, proposal?: Approval) {
    const key = start(voice.spoken ? 'speaking' : 'idle');
    report(text);
    ask(proposal);
    if (proposal) expires.current = Date.now() + 20000;
    if (voice.spoken) {
      try {
        await host('speakVoice', { key, content: text });
      } catch {
        if (available(key)) report(text + ' Spoken replies are unavailable.');
      }
    }
    if (!available(key)) return;
    running.current = '';
    stage('idle');
    if (proposal && voice.wake) void listen(proposal);
  }
  async function settle(proposal: Approval, yes: boolean) {
    const current = latest.current;
    if (!expires.current) return;
    if (!yes || Date.now() >= expires.current || dateKey() !== proposal.day || current.busy) {
      clear('Canceled. Nothing changed.');
      return;
    }
    expires.current = 0;
    const key = start('saving');
    ask(undefined);
    const saved = await current.change((d) => commitVoice(d, dateKey(), proposal));
    if (!available(key)) return;
    if (!saved) {
      clear('Couldn’t save that change. Check the display.');
      return;
    }
    await respond(
      proposal.kind === 'purchase'
        ? 'Added ' + proposal.name + ' to ' + proposal.list + '.'
        : 'Completed ' + proposal.name + '.',
    );
  }
  async function listen(proposal?: Approval) {
    if (!voiceForeground || document.hidden || document.querySelector('dialog[open]')) return;
    if (latest.current.busy) return clear('The display is busy. Please try again.');
    const key = start('listening');
    if (!proposal) report('');
    try {
      const heard = await host('listenVoice', { key });
      if (!available(key)) return;
      if (proposal) return void settle(proposal, confirmed(heard));
      const current = latest.current;
      if (current.busy) return clear('The display is busy. Please try again.');
      const plan = propose(current.data, current.today, parseSpeech(heard));
      if (plan.kind === 'calendar') {
        replyPage.current = 'Calendar';
        current.go('Calendar', { day: plan.day, mode: plan.mode });
      }
      await respond(
        planReply(plan),
        plan.kind === 'purchase' || plan.kind === 'chore' ? plan : undefined,
      );
    } catch (error) {
      if (available(key)) clear(error instanceof Error ? error.message : 'Voice is unavailable.');
    }
  }
  useEffect(() => {
    if (!voice.wake || phase !== 'idle' || pending || message || pause || app.busy) return;
    const timer = window.setTimeout(() => {
      if (running.current) return;
      const key = start('waiting');
      void host('wakeVoice', { key })
        .then(() => {
          if (available(key)) void listen();
        })
        .catch((error) => {
          if (available(key)) {
            stopWaiting();
            report(error instanceof Error ? error.message : 'Wake listening stopped.');
          }
        });
    }, 500);
    return () => clearTimeout(timer);
  }, [voice.wake, phase, pending, message, pause, app.busy]);
  const waiting = phase === 'waiting';
  const recording = phase === 'listening';
  const active = phase !== 'idle' && !waiting;
  return (
    <>
      <button
        type="button"
        class={'voice-command ' + phase}
        aria-label={waiting ? 'Stop wake listening' : active ? 'Stop voice' : 'Speak'}
        title={waiting ? statuses.waiting : active ? statuses[phase] : 'Speak · Microphone off'}
        disabled={pause || phase === 'saving'}
        onClick={() => (waiting ? stopWaiting() : active ? clear() : void listen(pending))}
      >
        <Icon name="mic" />
        {waiting ? 'Stop wake listening' : active ? 'Stop' : 'Speak'}
      </button>
      {(active || message || pending) && (
        <section class="voice-reply" role="region" aria-label="Voice commands">
          <div class="voice-info">
            <strong>
              {workspace === 'demo' ? 'Demo · ' : ''}
              {statuses[phase]}
            </strong>
            <Button
              kind="text"
              label="Dismiss voice reply"
              icon="close"
              disabled={phase === 'saving'}
              onClick={() => clear()}
            />
          </div>
          {message && <p aria-live="polite">{message}</p>}
          <div class="voice-actions">
            {pending && (
              <>
                <Button kind="primary" onClick={() => void settle(pending, true)}>
                  Confirm
                </Button>
                <Button kind="quiet" onClick={() => void settle(pending, false)}>
                  Cancel
                </Button>
                {!recording && (
                  <Button kind="quiet" icon="mic" onClick={() => void listen(pending)}>
                    Answer by voice
                  </Button>
                )}
              </>
            )}
            <Button kind="text" disabled={phase === 'saving'} onClick={off}>
              Turn voice off
            </Button>
          </div>
        </section>
      )}
    </>
  );
}
