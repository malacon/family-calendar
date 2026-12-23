import * as v from 'valibot';

const number = v.pipe(v.number(), v.finite());
const readings = v.array(v.nullable(number));
const prediction = v.object({
  timezone: v.string(),
  current: v.object({
    temperature_2m: number,
    apparent_temperature: v.nullable(number),
    weather_code: number,
    is_day: number,
    uv_index: v.nullable(number),
  }),
  hourly: v.object({
    time: v.array(number),
    temperature_2m: readings,
    weather_code: readings,
    is_day: readings,
    precipitation_probability: readings,
  }),
  daily: v.object({
    time: v.array(number),
    sunrise: readings,
    sunset: readings,
    temperature_2m_max: readings,
    temperature_2m_min: readings,
    weather_code: readings,
    precipitation_probability_max: readings,
    uv_index_max: readings,
  }),
});

export function localDate(time: number, timeZone: string) {
  return new Intl.DateTimeFormat('sv-SE', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(time);
}

export function forecast(input: unknown) {
  const { timezone, current, hourly: h, daily: d } = v.parse(prediction, input);
  const date = new Intl.DateTimeFormat('sv-SE', {
    timeZone: timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  // Open-Meteo uses a fixed offset for daily boundaries. Sample midday to
  // keep the calendar date stable on both sides of a daylight saving change.
  const days = d.time.slice(0, 7).map((seconds, i) => {
    const high = d.temperature_2m_max[i],
      low = d.temperature_2m_min[i],
      code = d.weather_code[i];
    if (high == null || low == null || code == null) throw Error('Incomplete daily forecast');
    return {
      day: localDate((seconds + 43200) * 1000, timezone),
      high: Math.round(high),
      low: Math.round(low),
      code,
      rain: d.precipitation_probability_max[i] ?? null,
      uv: d.uv_index_max[i] ?? null,
      sunrise: d.sunrise[i] ? d.sunrise[i] * 1000 : null,
      sunset: d.sunset[i] ? d.sunset[i] * 1000 : null,
    };
  });
  const hours = h.time.flatMap((seconds, i) => {
    const temperature = h.temperature_2m[i],
      code = h.weather_code[i];
    return temperature == null || code == null
      ? []
      : [
          {
            day: date.format(seconds * 1000),
            time: seconds * 1000,
            temperature: Math.round(temperature),
            code,
            night: h.is_day[i] === 0,
            rain: h.precipitation_probability[i] ?? null,
          },
        ];
  });
  if (!days.length || !hours.length) throw Error('Missing forecast');
  return {
    timezone,
    temperature: Math.round(current.temperature_2m),
    feels: current.apparent_temperature,
    code: current.weather_code,
    night: current.is_day === 0,
    uv: current.uv_index,
    days,
    hours,
  };
}

const optionalText = v.nullish(v.string());
const bulletins = v.object({
  features: v.array(
    v.object({
      properties: v.object({
        event: v.string(),
        status: v.string(),
        messageType: v.string(),
        severity: v.string(),
        expires: v.string(),
        ends: optionalText,
        headline: optionalText,
        description: optionalText,
        instruction: optionalText,
        areaDesc: optionalText,
      }),
    }),
  ),
});
export function activeAlerts(input: unknown, now: number) {
  const rank = ['Extreme', 'Severe', 'Moderate', 'Minor', 'Unknown'];
  return v
    .parse(bulletins, input)
    .features.flatMap(({ properties: a }) => {
      const until = Math.min(Date.parse(a.expires), a.ends ? Date.parse(a.ends) : Infinity);
      return a.status === 'Actual' && a.messageType !== 'Cancel' && now < until ? [{ ...a, until }] : [];
    })
    .sort((a, b) => rank.indexOf(a.severity) - rank.indexOf(b.severity));
}
