import { useLayoutEffect, useState } from 'preact/hooks';
import { useApp } from '../context.ts';
import { host } from '../host.ts';
import { Button, Check, FormActions, Modal } from '../ui.tsx';

export function VoiceSettings() {
  const { voice, workspace, close } = useApp();
  const [enabled, enable] = useState(voice.enabled);
  const [spoken, speak] = useState(voice.spoken);
  const [wake, listen] = useState(voice.wake);
  const [ready, setReady] = useState<boolean>();
  const check = () =>
    void host('voiceReady')
      .then(setReady)
      .catch(() => setReady(false));
  useLayoutEffect(check, []);
  return (
    <Modal
      title="Voice commands"
      subtitle={workspace === 'demo' ? 'Practice with Demo · English' : 'On this display · English'}
      footer={<FormActions save="Save" disabled={enabled && !ready} />}
      onSave={() => {
        if (enabled && !ready) return;
        voice.configure({ enabled, spoken: enabled && spoken, wake: enabled && wake });
        close();
      }}
    >
      <div class="profile-box">
        <strong>Microphone off</strong>
        {ready === false && (
          <>
            <p>
              Set up the offline Voice pack first. In the Windows download, run the offline setup script
              and choose Voice.
            </p>
            <Button kind="quiet" onClick={check}>
              Check again
            </Button>
          </>
        )}
        <Check checked={enabled} disabled={!ready && !enabled} onChange={enable}>
          Enable voice commands
        </Check>
        {enabled && (
          <>
            <Check checked={spoken} onChange={speak}>
              Read replies aloud
            </Check>
            <Check checked={wake} onChange={listen}>
              Listen for “Hey Calendar” until I close the app
            </Check>
            {wake && (
              <p>
                Experimental. Say “Hey Calendar”, pause until Listening appears, then speak. Listening
                pauses in editors, during slideshows and when you switch apps. Tap the microphone to stop
                waiting.
              </p>
            )}
          </>
        )}
      </div>
      <p>
        Tap Speak to use the microphone for up to eight seconds. Whisper runs on this PC. Recordings and
        transcripts are discarded.
      </p>
      <p>Try “Show tomorrow”, “Show this week”, “What’s for dinner?” or “What chores are left today?”</p>
      <p>
        “Add milk to Groceries” and “Mark feed the fish complete” require confirmation. Anyone nearby can
        answer. Confirmed changes follow your usual sharing settings.
      </p>
      <small>
        Demo and your household have separate voice settings. The wake phrase needs Windows offline
        English speech recognition. Switching calendars turns wake listening off.
      </small>
    </Modal>
  );
}
