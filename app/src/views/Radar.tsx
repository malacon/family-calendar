import { useEffect, useRef, useState } from 'preact/hooks';
import { useApp } from '../context.ts';
import { Button, Modal } from '../ui.tsx';
import { placeName, type Place } from '../weather.ts';

const radar = 'https://nowcoast.noaa.gov/geoserver/observations/weather_radar/ows?service=WMS&';
const base = 'https://basemap.nationalmap.gov/arcgis/rest/services/USGSTopo/MapServer/export?';
const width = 900,
  height = 480;

// Both services accept Web Mercator bounds in meters. Request exactly the same
// extent and pixel ratio so radar echoes and roads stay aligned during pans.
function center({ latitude, longitude }: Place) {
  const radians = Math.PI / 180;
  return {
    x: 6378137 * longitude * radians,
    y: 6378137 * Math.asinh(Math.tan(latitude * radians)),
    zoom: 0,
  };
}
function region({ latitude, longitude }: Place) {
  if (latitude > 50 && longitude < -126) return 'alaska';
  if (longitude < -150) return 'hawaii';
  if (latitude < 24 && longitude > -90) return 'caribbean';
  return 'conus';
}
async function frameTimes(layer: string, signal: AbortSignal) {
  const response = await fetch(radar + 'request=GetCapabilities&version=1.3.0', {
    signal: AbortSignal.any([signal, AbortSignal.timeout(16000)]),
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
    cache: 'no-store',
  });
  if (!response.ok) throw Error();
  const xml = new DOMParser().parseFromString(await response.text(), 'application/xml');
  const name = Array.from(xml.querySelectorAll('Layer > Name')).find((el) => el.textContent === layer);
  const list = name?.parentElement?.querySelector('Dimension[name="time"]')?.textContent;
  const times = list
    ?.split(',')
    .map((t) => Date.parse(t))
    .filter(Number.isFinite)
    .slice(-12);
  if (!times?.length) throw Error();
  return times;
}

export function Radar({ place }: { place: Place }) {
  const { weather, data } = useApp();
  const layer = region(place) + '_base_reflectivity_mosaic';
  const home = center(place);
  const [view, setView] = useState(home);
  const [revision, retry] = useState(0);
  const [times, setTimes] = useState<number[]>([]);
  const [index, setIndex] = useState(0);
  const [playing, play] = useState(false);
  const [problem, setProblem] = useState(false);
  const [loaded, setLoaded] = useState<{ frame: string; map: string; time: number }>();
  const [mapLoaded, setMapLoaded] = useState('');
  const drag = useRef<{ x: number; y: number }>();
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    async function update() {
      try {
        const frames = await frameTimes(layer, signal);
        if (signal.aborted) return;
        setTimes(frames);
        setIndex(frames.length - 1);
        setProblem(false);
      } catch {
        if (!signal.aborted) setProblem(true);
      }
    }
    void update();
    const timer = window.setInterval(update, 300000);
    return () => {
      controller.abort();
      clearInterval(timer);
    };
  }, [layer, revision]);

  const scale = 360 / 2 ** view.zoom;
  const { x, y } = view;
  const bbox = [
    x - (width * scale) / 2,
    y - (height * scale) / 2,
    x + (width * scale) / 2,
    y + (height * scale) / 2,
  ]
    .map(Math.round)
    .join(',');
  const map =
    base +
    'bbox=' +
    bbox +
    '&bboxSR=3857&imageSR=3857&size=' +
    width +
    ',' +
    height +
    '&format=jpg&f=image';
  const time = times[index];
  const frame = time
    ? radar +
      'request=GetMap&version=1.1.1&layers=' +
      layer +
      '&styles=&srs=EPSG:3857&bbox=' +
      bbox +
      '&width=' +
      width +
      '&height=' +
      height +
      '&format=image/png&transparent=true&time=' +
      new Date(time).toISOString()
    : '';
  const ready = !!frame && loaded?.frame === frame && mapLoaded === map && !problem;
  const visible = loaded?.map === map && mapLoaded === map ? loaded : undefined;
  useEffect(() => {
    if (!playing || !ready) return;
    const timer = window.setTimeout(() => setIndex((index + 1) % times.length), 800);
    return () => clearTimeout(timer);
  }, [playing, ready, index, times]);
  const jump = (delta: number) => {
    play(false);
    setView({ ...view, zoom: view.zoom + delta });
  };
  const fail = () => {
    play(false);
    setProblem(true);
  };
  const zone = weather.report?.timezone ?? Intl.DateTimeFormat().resolvedOptions().timeZone;
  const label = visible
    ? new Date(visible.time).toLocaleString('en-US', {
        month: 'short',
        day: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
        hour12: !data.preferences.use24h,
        timeZone: zone,
      })
    : '';
  return (
    <Modal
      title="Precipitation radar"
      className="radar-dialog"
      wide
      subtitle={placeName(place) + ' · ' + zone}
      footer={
        <>
          <Button
            icon={playing ? 'pause' : 'play'}
            label={playing ? 'Pause radar' : 'Play radar'}
            disabled={!playing && (!ready || times.length < 2)}
            onClick={() => play(!playing)}
          />
          <input
            type="range"
            aria-label="Radar time"
            aria-valuetext={label}
            min="0"
            max={Math.max(0, times.length - 1)}
            value={index}
            disabled={!time || problem}
            onInput={(e) => {
              play(false);
              setIndex(+e.currentTarget.value);
            }}
          />
          <Button label="Zoom out" disabled={view.zoom <= -2} onClick={() => jump(-1)}>
            −
          </Button>
          <Button label="Zoom in" disabled={view.zoom >= 3} onClick={() => jump(1)}>
            +
          </Button>
          <Button
            onClick={() => {
              play(false);
              setView(home);
            }}
          >
            Recenter
          </Button>
        </>
      }
    >
      <div
        class="radar-map"
        onPointerDown={(e) => {
          if (problem) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          drag.current = { x: e.clientX, y: e.clientY };
        }}
        onPointerCancel={() => {
          drag.current = undefined;
        }}
        onPointerUp={(e) => {
          const from = drag.current;
          drag.current = undefined;
          if (!from) return;
          const k = (scale * width) / e.currentTarget.clientWidth;
          const dx = (e.clientX - from.x) * k,
            dy = (e.clientY - from.y) * k;
          if (Math.hypot(dx, dy) > 5 * k) {
            play(false);
            setView({ ...view, x: x - dx, y: y + dy });
          }
        }}
      >
        {!problem && (
          <>
            <img
              key={map + revision}
              alt="USGS map"
              src={map}
              referrerPolicy="no-referrer"
              onLoad={() => setMapLoaded(map)}
              onError={fail}
            />
            {visible && visible.frame !== frame && (
              <img alt="NOAA radar reflectivity" src={visible.frame} referrerPolicy="no-referrer" />
            )}
            {frame && (
              <img
                key={frame}
                hidden={!ready}
                alt="NOAA radar reflectivity"
                src={frame}
                referrerPolicy="no-referrer"
                onLoad={() => setLoaded({ frame, map, time })}
                onError={fail}
              />
            )}
            <i
              style={{
                left: (0.5 + (home.x - x) / (scale * width)) * 100 + '%',
                top: (0.5 + (y - home.y) / (scale * height)) * 100 + '%',
              }}
            />
          </>
        )}
        {problem ? (
          <div role="status">
            Radar unavailable.{' '}
            <Button
              onClick={() => {
                setProblem(false);
                setTimes([]);
                setLoaded(undefined);
                setMapLoaded('');
                retry((n) => n + 1);
              }}
            >
              Retry
            </Button>
          </div>
        ) : (
          <span>
            {visible ? label : 'Loading radar…'}
            {visible && Date.now() - visible.time > 3600000 ? ' · Over an hour old' : ''}
          </span>
        )}
      </div>
      <small>Drag to pan · NOAA nowCOAST radar observations · USGS The National Map</small>
    </Modal>
  );
}
