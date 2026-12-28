import { useApp } from '../context.ts';
import { placeName } from '../weather.ts';
import { Button, Modal } from '../ui.tsx';
import { CalendarLinks } from './CalendarLinks.tsx';
import { GoogleCalendars } from './Google.tsx';
import { PhoneSettings } from './PhoneSettings.tsx';
import { AwakeHours, Setting, awakeLabel } from './Settings.tsx';
import { WeatherLocation } from './Weather.tsx';

// The household exists by now. Every step is optional, saves on its own and
// stays available in Settings, so leaving early never loses anything.
export function FinishSetup() {
  const { data, google, weather, phones, open, busy, finishSetup } = useApp();
  const signedIn = google.sources.length - google.links.length;
  return (
    <Modal
      title="Finish setting up"
      subtitle={data.household}
      onClose={finishSetup}
      footer={
        <Button kind="primary" disabled={busy} onClick={finishSetup}>
          Open the calendar
        </Button>
      }
    >
      <p>Choose what you need now. Everything here is also in Settings.</p>
      <div>
        <Setting
          title="Google calendars"
          detail="Sign in and choose which calendars to show"
          value={signedIn ? signedIn + ' shown' : 'Not connected'}
          onClick={() => open(<GoogleCalendars />)}
        />
        <Setting
          title="Calendar links"
          detail="Show an iCloud, Outlook or Google calendar without signing in"
          value={google.links.length ? google.links.length + ' shown' : 'Optional'}
          onClick={() => open(<CalendarLinks />)}
        />
        <Setting
          title="Awake hours"
          detail="Keep the screen on while plugged in"
          value={awakeLabel(data.preferences)}
          onClick={() => open(<AwakeHours />)}
        />
        <Setting
          title="Weather location"
          detail="Local forecasts and NWS alerts"
          value={weather.place ? placeName(weather.place) : 'Not set'}
          onClick={() => open(<WeatherLocation />)}
        />
        <Setting
          title="Phone companion"
          detail="Pair a phone on your home Wi-Fi"
          value={phones.devices.length ? phones.devices.length + ' paired' : 'Optional'}
          onClick={() => open(<PhoneSettings />)}
        />
      </div>
    </Modal>
  );
}
