import { useLayoutEffect, useState } from 'preact/hooks';
import * as v from 'valibot';
import { activeAlerts, forecast, localDate } from './domain/weather.ts';

const placeSchema = v.object({
  name: v.string(),
  admin1: v.optional(v.string()),
  country_code: v.literal('US'),
  latitude: v.pipe(v.number(), v.minValue(-90), v.maxValue(90)),
  longitude: v.pipe(v.number(), v.minValue(-180), v.maxValue(180)),
});
export type Place = v.InferOutput<typeof placeSchema>;
export function placeName(p: Place) {
  return [p.name, p.admin1].filter(Boolean).join(', ');
}

async function request(url: string, signal?: AbortSignal) {
  const timeout = AbortSignal.timeout(15000);
  const response = await fetch(url, {
    signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    cache: 'no-store',
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
  });
  if (!response.ok) throw Error('Weather unavailable');
  return response.json() as Promise<unknown>;
}
export async function searchPlaces(query: string) {
  const params = new URLSearchParams({
    name: query.trim(),
    countryCode: 'US',
    count: '12',
    language: 'en',
  });
  const data = await request('https://geocoding-api.open-meteo.com/v1/search?' + params);
  return v.parse(v.object({ results: v.optional(v.array(placeSchema), []) }), data).results;
}

function forecastURL(point: string) {
  const fields = new URLSearchParams({
    timezone: 'auto',
    temperature_unit: 'fahrenheit',
    timeformat: 'unixtime',
    forecast_days: '7',
    current: 'temperature_2m,apparent_temperature,weather_code,is_day,uv_index',
    hourly: 'temperature_2m,weather_code,is_day,precipitation_probability',
    daily:
      'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,sunrise,sunset,uv_index_max',
  });
  return 'https://api.open-meteo.com/v1/forecast?' + point + '&' + fields;
}

const cacheKey = 'weather.v1';
function loadCache() {
  try {
    const { place, updated, source } = v.parse(
      v.object({ place: placeSchema, updated: v.optional(v.number()), source: v.optional(v.unknown()) }),
      JSON.parse(localStorage.getItem(cacheKey) ?? 'null'),
    );
    if (updated && updated <= Date.now()) {
      try {
        return { place, updated, report: forecast(source) };
      } catch {
        /* Keep the location even if the forecast was damaged. */
      }
    }
    return { place };
  } catch {
    return {};
  }
}
function useAlerts(place?: Place) {
  type Status = {
    place: Place;
    items: ReturnType<typeof activeAlerts>;
    checked?: number;
    failed: boolean;
  };
  const [status, setStatus] = useState<Status>();
  useLayoutEffect(() => {
    setStatus(undefined);
    if (!place) return;
    const point = place.latitude.toFixed(4) + ',' + place.longitude.toFixed(4);
    const controller = new AbortController();
    const { signal } = controller;
    const update = async () => {
      try {
        const raw = await request('https://api.weather.gov/alerts/active?point=' + point, signal);
        const checked = Date.now();
        const items = activeAlerts(raw, checked);
        if (!signal.aborted) setStatus({ place, items, checked, failed: false });
      } catch {
        if (!signal.aborted)
          setStatus((prev) => ({
            place,
            items: prev?.items ?? [],
            checked: prev?.checked,
            failed: true,
          }));
      }
    };
    void update();
    const timer = window.setInterval(update, 60000);
    return () => {
      controller.abort();
      clearInterval(timer);
    };
  }, [place]);
  const current = status?.place === place ? status : undefined;
  const alerts = current?.items.filter((a) => a.until > Date.now()) ?? [];
  return { alerts, alertsFailed: current?.failed, checked: current?.checked };
}

export function useWeather(enabled: boolean) {
  const [initial] = useState(() => (enabled ? loadCache() : {}));
  const [place, choose] = useState<Place | undefined>(initial.place);
  const alerts = useAlerts(place);
  const [report, setReport] = useState<ReturnType<typeof forecast> | undefined>(initial.report);
  const [air, setAir] = useState<number>();
  const [failed, setFailed] = useState(Boolean(initial.report));
  const [updated, setUpdated] = useState<number | undefined>(initial.updated);
  const [storageError, setStorageError] = useState(false);
  const [revision, refresh] = useState(0);
  useLayoutEffect(() => {
    if (!enabled || !place) return;
    const point = new URLSearchParams({
      latitude: String(place.latitude),
      longitude: String(place.longitude),
    }).toString();
    let controller: AbortController;
    const update = () => {
      controller?.abort();
      controller = new AbortController();
      const signal = controller.signal;
      void request(forecastURL(point), signal)
        .then((source) => {
          if (signal.aborted) return;
          const value = forecast(source);
          const updated = Date.now();
          setReport(value);
          setUpdated(updated);
          setFailed(false);
          try {
            localStorage.setItem(cacheKey, JSON.stringify({ place, updated, source }));
            setStorageError(false);
          } catch {
            setStorageError(true);
          }
        })
        .catch(() => {
          if (!signal.aborted) setFailed(true);
        });
      void request(
        'https://air-quality-api.open-meteo.com/v1/air-quality?' + point + '&current=us_aqi',
        signal,
      )
        .then((data) => {
          const result = v.parse(v.object({ current: v.object({ us_aqi: v.number() }) }), data);
          if (!signal.aborted) setAir(Math.round(result.current.us_aqi));
        })
        .catch(() => {
          if (!signal.aborted) setAir(undefined);
        });
    };
    update();
    const timer = window.setInterval(update, 900000);
    window.addEventListener('online', update);
    return () => {
      controller.abort();
      clearInterval(timer);
      window.removeEventListener('online', update);
    };
  }, [place, enabled, revision]);
  function select(value?: Place) {
    if (!enabled) return;
    try {
      if (value) localStorage.setItem(cacheKey, JSON.stringify({ place: value }));
      else localStorage.removeItem(cacheKey);
      setStorageError(false);
    } catch {
      setStorageError(true);
    }
    setFailed(false);
    setReport(undefined);
    setAir(undefined);
    setUpdated(undefined);
    choose(value);
  }
  const now = Date.now();
  const today = report && localDate(now, report.timezone);
  const days = report?.days.filter((d) => d.day >= today!) ?? [];
  return {
    place,
    select,
    report,
    updated,
    failed,
    storageError,
    air,
    days,
    today: days.find((d) => d.day === today),
    refresh: () => refresh((n) => n + 1),
    ...alerts,
  };
}
