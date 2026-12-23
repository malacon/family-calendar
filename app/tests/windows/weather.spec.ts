import { test, expect, household, action, field, button, top, nav, freeze, tap } from './fixtures.ts';
import type { Page } from '@playwright/test';
import { connectedTest } from '../google.ts';
import { AxeBuilder } from '@axe-core/playwright';

async function setUp(p: Page, connected = false) {
  await freeze(p, '2026-12-22T10:15:00-06:00');
  await p.clock.resume();
  if (!connected) await household(p);
  const midnight = Date.parse('2026-12-22T06:00Z') / 1000;
  const days = Array.from({ length: 7 }, (_, i) => midnight + i * 86400);
  const hours = Array.from({ length: 168 }, (_, i) => midnight + i * 3600);
  const forecast = {
    timezone: 'America/Chicago',
    current: { temperature_2m: 58, apparent_temperature: 54, weather_code: 2, is_day: 1, uv_index: 2 },
    hourly: {
      time: hours,
      temperature_2m: hours.map(() => 58),
      weather_code: hours.map(() => 2),
      is_day: hours.map(() => 1),
      precipitation_probability: hours.map(() => 15),
    },
    daily: {
      time: days,
      sunrise: days.map((t) => t + 25200),
      sunset: days.map((t) => t + 61200),
      temperature_2m_max: days.map((_, i) => 65 + i),
      temperature_2m_min: days.map(() => 47),
      weather_code: days.map(() => 61),
      precipitation_probability_max: days.map(() => 60),
      uv_index_max: days.map(() => 5),
    },
  };
  await p.route('https://geocoding-api.open-meteo.com/**', (route) =>
    route.fulfill({
      json: {
        results: [
          {
            name: 'Chicago',
            admin1: 'Illinois',
            latitude: 41.85,
            longitude: -87.65,
            country_code: 'US',
          },
        ],
      },
    }),
  );
  await p.route('https://api.open-meteo.com/**', (route) => route.fulfill({ json: forecast }));
  await p.route('https://air-quality-api.open-meteo.com/**', (route) =>
    route.fulfill({ json: { current: { us_aqi: 38 } } }),
  );
  await p.route('https://api.weather.gov/**', (route) => route.fulfill({ json: { features: [] } }));
  await button(p, 'Set up weather').click();
  await field(p, 'City or ZIP code').fill('60601');
  await action(p, 'Search').click();
  await action(p, 'Chicago, Illinois').click();
  await expect(p.locator('.home-heading')).toContainText('58°');
}

test('weather opens by touch with local hours, daily ranges and air quality, then follows calendar dates', async ({
  calendar,
}) => {
  const p = calendar.page;
  await setUp(p);
  await expect(p.locator('.home-heading')).toContainText('Feels 54°');
  await expect(p.locator('.home-heading')).toContainText('60%');
  const rect = (await p.getByTitle('Open weather').boundingBox())!;
  await tap(p, rect.x + rect.width / 2, rect.y + rect.height / 2);
  await expect(top(p)).toContainText('Chicago, Illinois');
  await expect(top(p)).toContainText('38');
  await expect(top(p)).toContainText('7:00 AM');
  await expect(top(p)).toContainText('5:00 PM');
  await expect(top(p)).toContainText('UV index');
  await expect(p.locator('.weather-hours > *')).toHaveCount(24);
  await expect(p.locator('.weather-days > *')).toHaveCount(7);
  await top(p).getByTitle('Wednesday, December 23').click();
  await expect(top(p)).toContainText('Wednesday, December 23');
  await expect(top(p)).toContainText('66°');
  await expect(top(p).locator('.weather-hours > *')).toHaveCount(24);
  await action(p, 'Close').click();
  await action(p, 'Close').click();
  await nav(p, 'Calendar');
  await expect(p.locator('[data-day="2026-12-22"] [title*="65°"]')).toHaveCount(1);
  await expect(p.locator('[data-day="2026-12-29"] .forecast-icon')).toHaveCount(0);
  await button(p, 'Week').click();
  await expect(p.locator('.week-day .forecast-icon').first()).toBeVisible();
  await button(p, 'Agenda').click();
  await expect(p.locator('.agenda-details .forecast-icon')).toBeVisible();
});

test('the 15-minute refresh keeps the last successful forecast offline across reload, until turned off', async ({
  calendar,
}) => {
  const p = calendar.page;
  await setUp(p);
  await p.route('https://api.open-meteo.com/**', (route) => route.fulfill({ json: { error: true } }));
  await p.clock.fastForward(901000);
  if (await button(p, 'Return to dashboard').isVisible()) await button(p, 'Return to dashboard').click();
  await expect(p.getByTitle('Open weather')).toContainText('Saved ·');
  await p.reload();
  await expect(p.getByTitle('Open weather')).toContainText('58°');
  await p.getByTitle('Open weather').click();
  await expect(top(p)).toContainText('Saved forecast');
  await action(p, 'Change location').click();
  await action(p, 'Turn off weather').click();
  await p.reload();
  await expect(button(p, 'Set up weather')).toBeVisible();
});

test('NWS warning shows between forecasts on all views, opens instructions and expires', async ({
  calendar,
}) => {
  const p = calendar.page;
  await setUp(p);
  const properties = {
    event: 'Tornado Warning',
    expires: '2026-12-22T16:17Z',
    severity: 'Extreme',
    status: 'Actual',
    messageType: 'Alert',
    instruction: 'Test instructions for this warning.',
  };
  await p.route('https://api.weather.gov/**', (route) =>
    route.fulfill({ json: { features: [{ properties }] } }),
  );
  await p.clock.fastForward(61000);
  const banner = p.getByRole('button', { name: /Tornado Warning/ });
  await expect(banner).toBeVisible();
  await nav(p, 'Calendar');
  await banner.click();
  await expect(top(p)).toContainText(properties.instruction);
  await action(p, 'Close').click();
  await nav(p, 'Photos');
  await expect(top(p)).toContainText('Tornado Warning');
  const photoAlert = top(p).getByRole('alert');
  const menu = button(p, 'Manage album');
  for (const [width, height] of [
    [1366, 768],
    [800, 450],
  ]) {
    await p.setViewportSize({ width, height });
    const bar = (await photoAlert.boundingBox())!;
    expect(bar.y).toBe(0);
    expect(bar.width).toBe(width);
    expect((await menu.boundingBox())!.y).toBeGreaterThanOrEqual(bar.height + 8);
  }
  const withAlert = (await menu.boundingBox())!.y;
  await p.clock.fastForward(61000);
  await expect(photoAlert).toHaveCount(0);
  expect((await menu.boundingBox())!.y).toBeLessThan(withAlert);
  await button(p, 'Return to dashboard').click();
  await expect(banner).toHaveCount(0);
});

test('radar shows NOAA times over a map with playback and zoom', async ({ calendar }) => {
  const p = calendar.page;
  await setUp(p);
  const image = {
    contentType: 'image/svg+xml',
    body: '<svg xmlns="http://www.w3.org/2000/svg" width="900" height="480"/>',
  };
  await p.route('https://basemap.nationalmap.gov/**', (r) => r.fulfill(image));
  await p.route('https://nowcoast.noaa.gov/**', (r) =>
    r.request().url().includes('GetCapabilities')
      ? r.fulfill({
          contentType: 'application/xml',
          body: '<WMS_Capabilities><Layer><Name>conus_base_reflectivity_mosaic</Name><Dimension name="time">2026-12-22T16:04:00Z,2026-12-22T16:08:00Z,2026-12-22T16:12:00Z</Dimension></Layer></WMS_Capabilities>',
        })
      : r.fulfill(image),
  );
  await p.getByTitle('Open weather').click();
  await action(p, 'Radar').click();
  await expect(top(p)).toContainText('10:12 AM');
  await action(p, 'Play radar').click();
  await expect(top(p)).toContainText('10:04 AM');
  await action(p, 'Pause radar').click();
  const map = top(p).getByAltText('USGS map');
  const original = await map.getAttribute('src');
  await action(p, 'Zoom in').click();
  await expect(map).not.toHaveAttribute('src', original!);
  await action(p, 'Recenter').click();
  await expect(map).toHaveAttribute('src', original!);
});

connectedTest(
  'weather and Google controls fit the wall and the forecast is accessible',
  async ({ calendar }) => {
    const p = calendar.page;
    await setUp(p, true);
    for (const width of [1366, 1210, 1093, 911, 800]) {
      await p.setViewportSize({ width, height: Math.round(width * 0.56) });
      const overlaps = await p.locator('.home-heading').evaluate((el) => {
        const title = el.querySelector('h1')!;
        const first = el.querySelector('.toolbar')!.getBoundingClientRect();
        return (
          title.getBoundingClientRect().left + title.scrollWidth > first.left || first.right > innerWidth
        );
      });
      expect.soft(overlaps, 'Home at ' + width).toBe(false);
    }
    await p.getByTitle('Open weather').click();
    const result = await new AxeBuilder({ page: p }).setLegacyMode().analyze();
    expect(result.violations.map((v) => [v.id, v.nodes[0].failureSummary])).toEqual([]);
    expect(
      await top(p)
        .locator('.modal-body')
        .evaluate((el) => el.scrollWidth <= el.clientWidth),
    ).toBe(true);
  },
);
