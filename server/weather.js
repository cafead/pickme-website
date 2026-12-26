'use strict';
/*
 * The weather and the sun at the cafe, for the private 3D cafe (owner, 26 Dec 2026: "match the lighting and weather by
 * current weather and time of cafe"). GET /api/admin/walk/weather, owner logins only.
 *
 * - Source: MET Norway's Locationforecast (api.met.no): free, no key, CC BY 4.0, so the page must show the credit.
 *   (Open-Meteo's free plan is for non-commercial use only.) Their rules: say who asks (User-Agent with the website),
 *   at most 4 decimals, never before the Expires time, and If-Modified-Since. Outside the Nordic countries the forecast is
 *   new every 6 hours and they ask for at least 3 hours between requests.
 * - It is the weather model's value for the hour, not a reading at the cafe. One answer holds the coming days hour by hour,
 *   so it stays right between requests and also when the source does not answer for some hours.
 * - Sunrise and sunset are worked out here (the usual NOAA formula, good to about a minute).
 */
const URL_BASE = process.env.WEATHER_URL || 'https://api.met.no/weatherapi/locationforecast/2.0/complete';
const HOUR = 3600e3;
const GAP = 3 * HOUR; // between two requests
const PAUSE = 10 * 60e3; // after a request that failed
const NEPAL = 5.75 * HOUR;
const CREDIT = { text: 'Weather: MET Norway', url: 'https://www.met.no/en' };

const iso = (ms) => `${new Date(ms + NEPAL).toISOString().slice(0, 19)}+05:45`;
const num = (v, d = 1) => (typeof v === 'number' && Number.isFinite(v) ? Math.round(v * 10 ** d) / 10 ** d : null);

// Sunrise and sunset of the Nepali calendar day that `ms` is in.
function sunTimes(ms, lat, lng) {
  const rad = Math.PI / 180;
  const noon = Math.floor((ms + NEPAL) / 864e5) * 864e5 - NEPAL + 12 * HOUR;
  const t = (noon / 864e5 + 2440587.5 - 2451545) / 36525;
  const L = (280.46646 + t * (36000.76983 + t * 0.0003032)) % 360;
  const M = 357.52911 + t * (35999.05029 - 0.0001537 * t);
  const e = 0.016708634 - t * 0.000042037;
  const C = Math.sin(M * rad) * (1.914602 - t * 0.004817) + Math.sin(2 * M * rad) * (0.019993 - 0.000101 * t) + Math.sin(3 * M * rad) * 0.000289;
  const om = 125.04 - 1934.136 * t;
  const lam = L + C - 0.00569 - 0.00478 * Math.sin(om * rad);
  const eps = 23.439291 - 0.0130042 * t + 0.00256 * Math.cos(om * rad);
  const dec = Math.asin(Math.sin(eps * rad) * Math.sin(lam * rad));
  const y = Math.tan((eps / 2) * rad) ** 2;
  const eq = 4 / rad * (y * Math.sin(2 * L * rad) - 2 * e * Math.sin(M * rad) + 4 * e * y * Math.sin(M * rad) * Math.cos(2 * L * rad)
    - 0.5 * y * y * Math.sin(4 * L * rad) - 1.25 * e * e * Math.sin(2 * M * rad)); // minutes
  const half = Math.acos(Math.cos(90.833 * rad) / (Math.cos(lat * rad) * Math.cos(dec)) - Math.tan(lat * rad) * Math.tan(dec)) / rad * 4; // minutes
  const midday = Math.floor((ms + NEPAL) / 864e5) * 864e5 + (720 - 4 * lng - eq) * 60e3; // UTC of the same date
  return { sunrise: midday - half * 60e3, sunset: midday + half * 60e3 };
}

function kindOf(symbol, cloud, fog, rain) {
  if (/thunder/.test(symbol)) return 'storm';
  if (/rain|sleet|snow/.test(symbol) || rain >= 0.1) return 'rain';
  if (/^fog/.test(symbol) || fog >= 50) return 'fog';
  if (cloud === null) return /^cloudy/.test(symbol) ? 'cloudy' : /^(partly|fair)/.test(symbol) ? 'partly' : 'clear';
  return cloud < 20 ? 'clear' : cloud < 70 ? 'partly' : 'cloudy';
}

// The hour that `ms` is in; null when the forecast does not cover it hour by hour.
function atTime(data, ms) {
  const rows = (data && data.properties && data.properties.timeseries) || [];
  let row = null, at = 0;
  for (const r of rows) {
    const t = Date.parse(r && r.time);
    if (t <= ms && t > at) { row = r; at = t; }
  }
  if (!row || ms - at >= HOUR || !row.data || !row.data.instant) return null;
  const d = row.data.instant.details || {};
  const next = row.data.next_1_hours || {};
  const symbol = String((next.summary && next.summary.symbol_code) || '');
  const cloud = num(d.cloud_area_fraction, 0), fog = num(d.fog_area_fraction, 0);
  const rain = num(next.details && next.details.precipitation_amount);
  if (cloud === null && !symbol) return null;
  return {
    kind: kindOf(symbol, cloud, fog, rain), cloud, fog, rain, humidity: num(d.relative_humidity, 0), temp: num(d.air_temperature),
    wind: num(d.wind_speed), gust: num(d.wind_speed_of_gust), windFrom: num(d.wind_from_direction, 0), at: iso(at),
  };
}

module.exports = function weather({ app, admin, place }) {
  let kept = null; // { spot, data, modified, updated }
  let again = 0; // not before this time
  let asked = ''; // the spot the last request was for
  let asking = null;

  async function ask(spot, url) {
    asked = spot;
    try {
      const same = kept && kept.spot === spot;
      const headers = { 'User-Agent': 'PickMeCafe/2.0 (+https://pickmecafe.com.np)' };
      if (same && kept.modified) headers['If-Modified-Since'] = kept.modified;
      const r = await fetch(url, { headers, signal: AbortSignal.timeout(8000) });
      if (r.status !== 304 || !same) {
        if (!r.ok) throw new Error(`answer ${r.status}`);
        const data = await r.json();
        if (!atTime(data, Date.now())) throw new Error('no values for this hour');
        const updated = Date.parse(data.properties.meta && data.properties.meta.updated_at);
        kept = { spot, data, modified: r.headers.get('last-modified') || '', updated: updated ? iso(updated) : null };
      }
      again = Math.max(Date.now() + GAP, Date.parse(r.headers.get('expires')) || 0);
      again = Math.min(again, Date.now() + 12 * HOUR);
    } catch (e) {
      again = Date.now() + PAUSE;
      console.error('Weather for the 3D cafe:', e && e.message);
    }
  }

  app.get('/api/admin/walk/weather', admin, async (req, res) => {
    const { lat, lng } = place();
    const spot = `${lat.toFixed(4)},${lng.toFixed(4)}`;
    if (Date.now() >= again || asked !== spot) {
      asking = asking || ask(spot, `${URL_BASE}?lat=${lat.toFixed(4)}&lon=${lng.toFixed(4)}`).finally(() => { asking = null; });
      await asking;
    }
    res.set('Cache-Control', 'private, no-store');
    const now = Date.now();
    const w = kept && kept.spot === spot ? atTime(kept.data, now) : null;
    if (!w) return res.status(503).json({ ok: false });
    const sun = sunTimes(now, lat, lng);
    res.json({ ok: true, ...w, updated: kept.updated, now: iso(now), sunrise: iso(sun.sunrise), sunset: iso(sun.sunset), lat, lng, credit: CREDIT });
  });
};
Object.assign(module.exports, { sunTimes, atTime, iso });
