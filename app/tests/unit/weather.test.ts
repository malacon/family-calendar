import { test } from 'node:test';
import assert from 'node:assert/strict';
import { forecast } from '../../src/domain/weather.ts';

const sample = {
  timezone: 'America/Chicago',
  current: { temperature_2m: 66.8, apparent_temperature: 65, weather_code: 2, is_day: 1, uv_index: 2.2 },
  hourly: {
    time: [1798002000, 1798005600],
    temperature_2m: [52.4, 51],
    weather_code: [1, 3],
    is_day: [0, 0],
    precipitation_probability: [0, null],
  },
  daily: {
    time: [1797919200, 1798005600],
    sunrise: [1797945325, 1798031752],
    sunset: [1797978196, 1798064628],
    temperature_2m_max: [69, 71],
    temperature_2m_min: [50, 54],
    weather_code: [3, 51],
    precipitation_probability_max: [30, null],
    uv_index_max: [4, 5],
  },
};
test('a late evening forecast keeps local calendar dates, rounded readings and unknown precipitation', () => {
  const report = forecast(sample);
  assert.equal(report.temperature, 67);
  assert.equal(report.days[0].day, '2026-12-22');
  assert.equal(report.days[1].rain, null);
  assert.equal(report.hours[0].time, Date.parse('2026-12-23T05:00Z'));
  assert.equal(report.hours[0].rain, 0);
  assert.throws(() => forecast({ ...sample, current: { ...sample.current, temperature_2m: null } }));
});

import { activeAlerts } from '../../src/domain/weather.ts';
test('only current, actual NWS bulletins survive refresh failures and warnings come first', () => {
  const now = Date.parse('2026-12-22T21:00Z');
  const properties = {
    status: 'Actual',
    messageType: 'Alert',
    event: 'Flood Watch',
    severity: 'Moderate',
    expires: '2026-12-22T23:00Z',
  };
  const data = {
    features: [
      { properties },
      { properties: { ...properties, status: 'Test' } },
      { properties: { ...properties, messageType: 'Cancel' } },
      { properties: { ...properties, ends: '2026-12-22T20:59Z' } },
      { properties: { ...properties, event: 'Tornado Warning', severity: 'Extreme' } },
    ],
  };
  assert.deepEqual(
    activeAlerts(data, now).map((a) => a.event),
    ['Tornado Warning', 'Flood Watch'],
  );
  assert.deepEqual(activeAlerts(data, now + 7200000), []);
});
