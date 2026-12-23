import { Admin } from './Admin.tsx';
import { useState } from 'preact/hooks';
import { Radar } from './Radar.tsx';
import { useApp } from '../context.ts';
import { fmt } from '../domain/dates.ts';
import { Button, Modal, TextField } from '../ui.tsx';
import { placeName, searchPlaces, type Place } from '../weather.ts';

function condition(code: number, night = false) {
  if (code === 0) return night ? 'Clear' : 'Sunny';
  if (code === 1) return night ? 'Mostly clear' : 'Mostly sunny';
  if (code === 2) return 'Partly cloudy';
  if (code === 3) return 'Overcast';
  if (code <= 48) return 'Fog';
  if (code <= 55) return 'Drizzle';
  if ([56, 57, 66, 67].includes(code)) return 'Freezing rain';
  if (code <= 65) return 'Rain';
  if (code <= 77 || code === 85 || code === 86) return 'Snow';
  if (code <= 82) return 'Showers';
  return 'Thunderstorms';
}

function Sky({ code, night = false }: { code: number; night?: boolean }) {
  const label = condition(code, night);
  const clear = code <= 1;
  return (
    <svg class="sky-symbol" viewBox="0 0 48 48" role="img" aria-label={label}>
      {code <= 2 && (
        <g transform={clear ? 'translate(0 0)' : 'translate(13 1) scale(.68)'}>
          {night ? (
            <path d="M28 4a20 20 0 1 0 16 29A18 18 0 0 1 28 4" fill="#ffd887" />
          ) : (
            <g fill="#ffbc36" stroke="#e7941b" stroke-width="2.6" stroke-linecap="round">
              <circle cx="24" cy="24" r="13" />
              <path d="M24 2v4m0 36v4M2 24h4m36 0h4M8 8l3 3m26 26 3 3M8 40l3-3m26-26 3-3" />
            </g>
          )}
        </g>
      )}
      {!clear && (
        <path
          transform={code <= 3 ? 'translate(0 6)' : ''}
          fill={code <= 3 ? '#f8fcff' : '#bccedc'}
          stroke="#7290ab"
          stroke-width="2"
          d="M12 30a9 9 0 1 1 1-18 12 12 0 0 1 23 2 8 8 0 1 1 0 16Z"
        />
      )}
      {label === 'Fog' ? (
        <path stroke="#7896a9" stroke-width="3" d="M5 36h31m-24 6h31" />
      ) : label === 'Thunderstorms' ? (
        <path fill="#ffb727" d="M23 24h10l-7 9h6L16 47l5-11h-6Z" />
      ) : label === 'Snow' ? (
        <g fill="#579bd7">
          {[12, 24, 36].map((x) => (
            <circle cx={x} cy={x === 24 ? 42 : 37} r="3.4" />
          ))}
        </g>
      ) : (
        code >= 51 && (
          <path
            stroke="#419ae2"
            stroke-linecap="round"
            stroke-width="4"
            d="M16 35l-4 7m14-7-4 7m14-7-4 7"
          />
        )
      )}
    </svg>
  );
}
const degrees = (n: number | null) => (n == null ? '—' : Math.round(n) + '°');
const percent = (n: number | null) => (n == null ? '—' : Math.round(n) + '%');
export function ForecastIcon({ day }: { day: string }) {
  const { weather } = useApp();
  const d = weather.days.find((d) => d.day === day);
  if (!d) return null;
  const label = condition(d.code) + ', high ' + degrees(d.high) + ', low ' + degrees(d.low);
  return (
    <span class="forecast-icon" title={label} aria-label={label} role="img">
      <Sky code={d.code} />
    </span>
  );
}

export function WeatherLocation() {
  const { weather, close } = useApp();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Place[]>([]);
  const [status, setStatus] = useState('');
  const [loading, setLoading] = useState(false);
  async function search() {
    if (loading || query.trim().length < 2) return;
    setLoading(true);
    setResults([]);
    setStatus('Searching…');
    try {
      const matches = await searchPlaces(query);
      setResults(matches);
      setStatus(matches.length ? 'Choose a location' : 'No matches. Try a nearby city or ZIP code.');
    } catch {
      setStatus('Location search unavailable. Check your connection and try again.');
    } finally {
      setLoading(false);
    }
  }
  return (
    <Modal
      title="Weather location"
      protectDraft={false}
      onSave={search}
      footer={
        <>
          {weather.place && (
            <Button
              kind="remove"
              onClick={() => {
                weather.select();
                close();
              }}
            >
              Turn off weather
            </Button>
          )}
          <span class="push" />
          <Button submit kind="primary" disabled={loading || query.trim().length < 2}>
            Search
          </Button>
        </>
      }
    >
      {weather.place && <b>{placeName(weather.place)}</b>}
      <TextField
        label="City or ZIP code"
        value={query}
        disabled={loading}
        maxLength={100}
        onValue={(v) => {
          setQuery(v);
          setResults([]);
          setStatus('');
        }}
        placeholder="U.S. city or ZIP code"
      />
      <small>
        Open-Meteo looks up your search. Forecasts and National Weather Service alerts use the selected
        city’s coordinates. Alerts can differ at your address.
      </small>
      <div role="status">{status}</div>
      {results.map((p, i) => (
        <Button
          key={i}
          onClick={() => {
            weather.select(p);
            close();
          }}
        >
          {placeName(p)}
        </Button>
      ))}
      <small>Location data from GeoNames via Open-Meteo.</small>
    </Modal>
  );
}

function stamp(time: number, timeZone: string, use24h: boolean, date = false) {
  return new Intl.DateTimeFormat('en-US', {
    timeZone,
    hour: 'numeric',
    minute: '2-digit',
    hour12: !use24h,
    ...(date ? { month: 'short', day: 'numeric' } : {}),
  }).format(time);
}

export function HomeWeather() {
  const { weather: w, open, data } = useApp();
  const r = w.report,
    d = w.today;
  if (!w.place)
    return (
      <Button
        icon="weather"
        label="Set up weather"
        className="weather-setup"
        onClick={() =>
          open(
            <Admin>
              <WeatherLocation />
            </Admin>,
          )
        }
      >
        <span>Set up weather</span>
      </Button>
    );
  return (
    <button
      type="button"
      title="Open weather"
      class="live-weather"
      onClick={() => open(<WeatherDetails />)}
    >
      {r ? (
        <>
          <Sky code={r.code} night={r.night} />
          <strong>
            {degrees(r.temperature)}
            {w.failed && <small class="saved-mini">Saved</small>}
          </strong>
          <span>
            {w.failed && w.updated
              ? 'Saved · ' + stamp(w.updated, r.timezone, data.preferences.use24h, true)
              : condition(r.code, r.night) + ' · Feels ' + degrees(r.feels)}
            {d && (
              <small>
                H {degrees(d.high)}　L {degrees(d.low)}　{condition(d.code) === 'Snow' ? 'Snow' : 'Rain'}{' '}
                {percent(d.rain)}
              </small>
            )}
          </span>
        </>
      ) : w.failed ? (
        'Weather unavailable'
      ) : (
        'Loading weather…'
      )}
    </button>
  );
}

function airLabel(aqi: number) {
  return aqi <= 50
    ? 'Good'
    : aqi <= 100
      ? 'Moderate'
      : aqi <= 150
        ? 'Unhealthy for sensitive groups'
        : aqi <= 200
          ? 'Unhealthy'
          : aqi <= 300
            ? 'Very unhealthy'
            : 'Hazardous';
}

export function WeatherBanner({ photo = false }: { photo?: boolean }) {
  const { weather: w, open } = useApp();
  const [first] = w.alerts;
  if (!first) return null;
  const label = (
    <>
      {w.alertsFailed ? 'Last known · ' : ''}NWS · {first.event}
      {w.alerts.length > 1 ? ' +' + (w.alerts.length - 1) : ''}
    </>
  );
  if (photo)
    return (
      <div role="alert" class="weather-banner">
        {label}
      </div>
    );
  return (
    <div class="weather-banner" role="alert">
      <button type="button" onClick={() => open(<WarningDetails />)}>
        {label}　›
      </button>
    </div>
  );
}

function WarningDetails() {
  const { weather: w, data } = useApp();
  const zone = w.report?.timezone ?? Intl.DateTimeFormat().resolvedOptions().timeZone;
  return (
    <Modal title="National Weather Service" wide subtitle={w.place && placeName(w.place)}>
      {w.alertsFailed && <p role="alert">Update failed. These alerts may have changed.</p>}
      {!w.alerts.length && <p>No remaining bulletins.</p>}
      {w.alerts.map((a) => (
        <article class="warning-detail">
          <h3>{a.event}</h3>
          <small>
            Until {stamp(a.until, zone, data.preferences.use24h, true)} · {zone}
          </small>
          <p>{a.headline}</p>
          <p>{a.areaDesc}</p>
          {a.instruction && (
            <p>
              <strong>{a.instruction}</strong>
            </p>
          )}
          <p>{a.description}</p>
        </article>
      ))}
    </Modal>
  );
}

function Hourly({ day }: { day?: string }) {
  const {
    weather: { report },
    data,
  } = useApp();
  if (!report) return null;
  const hours = day
    ? report.hours.filter((h) => h.day === day)
    : report.hours.filter((h) => h.time + 3600000 > Date.now()).slice(0, 24);
  if (!hours.length) return null;
  const format = new Intl.DateTimeFormat('en-US', {
    timeZone: report.timezone,
    hour: 'numeric',
    hour12: !data.preferences.use24h,
  });
  return (
    <section class="forecast-card">
      <h3>Hourly forecast</h3>
      <div class="weather-hours" tabIndex={0} aria-label="Hourly forecast" role="region">
        {hours.map((h) => (
          <div key={h.time}>
            <small>
              {format.format(h.time)}
              {data.preferences.use24h ? ':00' : ''}
            </small>
            <Sky code={h.code} night={h.night} />
            <b>{degrees(h.temperature)}</b>
            <small>{percent(h.rain)}</small>
          </div>
        ))}
      </div>
    </section>
  );
}

function DayForecast({ day }: { day: string }) {
  const { weather: w, data } = useApp();
  const d = w.days.find((item) => item.day === day);
  const time = (ms: number | null) =>
    ms && w.report ? stamp(ms, w.report.timezone, data.preferences.use24h) : '—';
  return (
    <Modal wide className="weather-detail" title={fmt(day)} subtitle={w.place && placeName(w.place)}>
      {d ? (
        <>
          <section class="weather-hero">
            <Sky code={d.code} />
            <div>
              <h3>{condition(d.code)}</h3>High {degrees(d.high)} · Low {degrees(d.low)}
            </div>
            <div class="precip">
              {percent(d.rain)}
              <small>Chance of precipitation</small>
            </div>
          </section>
          <Hourly day={day} />
          <p>
            Sunrise {time(d.sunrise)} · Sunset {time(d.sunset)} · Peak UV{' '}
            {d.uv == null ? '—' : Math.round(d.uv)}
          </p>
        </>
      ) : (
        <p>Forecast no longer available.</p>
      )}
    </Modal>
  );
}

function WeatherDetails() {
  const { weather: w, data, replace, open } = useApp();
  const r = w.report,
    d = w.today;
  const zone = r?.timezone;
  const format = (ms: number | null, date = false) =>
    ms && zone ? stamp(ms, zone, data.preferences.use24h, date) : '—';
  const low = Math.min(...w.days.map((d) => d.low)),
    high = Math.max(...w.days.map((d) => d.high));
  const scale = (v: number) => ((v - low) / Math.max(1, high - low)) * 100 + '%';
  return (
    <Modal
      title={w.place ? placeName(w.place) : 'Weather'}
      className="weather-detail"
      wide
      subtitle={
        w.updated
          ? (w.failed ? 'Saved forecast · ' : 'Updated ') + format(w.updated, true) + ' · ' + zone
          : w.failed
            ? 'Forecast unavailable. Try refreshing.'
            : 'Loading forecast…'
      }
      footer={
        <>
          <Button
            kind="quiet"
            onClick={() =>
              replace(
                <Admin>
                  <WeatherLocation />
                </Admin>,
              )
            }
          >
            Change location
          </Button>
          <span class="push" />
          <Button icon="repeat" onClick={w.refresh}>
            Refresh
          </Button>
          <Button kind="primary" onClick={() => w.place && open(<Radar place={w.place} />)}>
            Radar
          </Button>
        </>
      }
    >
      <WeatherBanner />
      {w.storageError && (
        <p role="alert">This PC couldn’t save weather changes. They may be lost on restart.</p>
      )}
      {r && (
        <>
          <section class={'weather-hero ' + (r.night ? 'night' : r.code >= 3 ? 'cloudy' : '')}>
            <Sky code={r.code} night={r.night} />
            <strong>{degrees(r.temperature)}</strong>
            <div>
              <h3>{condition(r.code, r.night)}</h3>Feels like {degrees(r.feels)}
              {d && (
                <>
                  {' '}
                  · H {degrees(d.high)}　L {degrees(d.low)}
                </>
              )}
            </div>
            {d && (
              <div class="precip">
                {percent(d.rain)}
                <small>Chance of precipitation</small>
              </div>
            )}
          </section>
          <Hourly />
          <div class="weather-grid">
            <section class="forecast-card">
              <h3>7-day forecast</h3>
              <div class="weather-days">
                {w.days.map((day) => (
                  <button
                    type="button"
                    key={day.day}
                    title={fmt(day.day)}
                    aria-description={
                      fmt(day.day) +
                      ', ' +
                      condition(day.code) +
                      ', high ' +
                      degrees(day.high) +
                      ', low ' +
                      degrees(day.low) +
                      ', precipitation ' +
                      percent(day.rain)
                    }
                    onClick={() => open(<DayForecast day={day.day} />)}
                  >
                    <b>{day === d ? 'Today' : fmt(day.day, 'dow')}</b>
                    <Sky code={day.code} />
                    <small>{percent(day.rain)}</small>
                    <span>{degrees(day.low)}</span>
                    <div class="day-range">
                      <i
                        style={{ left: scale(day.low), right: 'calc(100% - ' + scale(day.high) + ')' }}
                      />
                    </div>
                    <b>{degrees(day.high)}</b>
                    <span aria-hidden="true">›</span>
                  </button>
                ))}
              </div>
            </section>
            <div class="weather-facts">
              <section class="forecast-card">
                <h3>UV index</h3>
                <strong>{r.uv == null ? '—' : Math.round(r.uv)}</strong>
                <small>Peak today {d?.uv == null ? '—' : Math.round(d.uv)}</small>
              </section>
              <section class="forecast-card">
                <h3>Air quality</h3>
                <strong>{w.air ?? '—'}</strong>
                <small>{w.air == null ? 'Unavailable' : 'US AQI · ' + airLabel(w.air)}</small>
              </section>
              <section class="forecast-card">
                <h3>Sunrise</h3>
                <b>{format(d?.sunrise ?? null)}</b>
              </section>
              <section class="forecast-card">
                <h3>Sunset</h3>
                <b>{format(d?.sunset ?? null)}</b>
              </section>
            </div>
          </div>
        </>
      )}
      <small>
        {w.alertsFailed
          ? 'NWS alerts unavailable.'
          : w.checked
            ? 'NWS alerts checked ' +
              stamp(
                w.checked,
                zone ?? Intl.DateTimeFormat().resolvedOptions().timeZone,
                data.preferences.use24h,
              )
            : 'Checking NWS alerts…'}{' '}
        Keep official emergency notifications enabled.
      </small>
      <small>
        Weather data by Open-Meteo.com (CC BY 4.0) · Air quality from Copernicus CAMS ENSEMBLE via
        Open-Meteo.
      </small>
    </Modal>
  );
}
