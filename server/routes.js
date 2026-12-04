// Road distance and route from the cafe to a delivery spot (owner, 4 Dec 2026): "after order, map should show closest
// possible route for delivery driver, calculate its distance and add delivery charge accordingly".
//
// Google Routes API (computeRoutes), motorbike first (TWO_WHEELER: the riders ride bikes), car roads if Google has no
// motorbike route there. Needs GOOGLE_ROUTES_KEY on Railway: a server key limited to the Routes API. Without the key,
// or when Google does not answer in time, the free OSRM service; when neither answers, null: the caller falls back to
// the straight line, as before.
const URL = 'https://routes.googleapis.com/directions/v2:computeRoutes';
const FIELDS = 'routes.distanceMeters,routes.duration,routes.polyline.encodedPolyline';
const cache = new Map(); // "lat,lng" (about 10 m) -> { at, value }
const DAY = 864e5;

const keyOf = (to) => `${Number(to.lat).toFixed(4)},${Number(to.lng).toFixed(4)}`;

async function ask(key, from, to, mode, ms) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), ms);
  try {
    const r = await fetch(URL, {
      method: 'POST',
      signal: ctl.signal,
      headers: { 'Content-Type': 'application/json', 'X-Goog-Api-Key': key, 'X-Goog-FieldMask': FIELDS },
      body: JSON.stringify({
        origin: { location: { latLng: { latitude: Number(from.lat), longitude: Number(from.lng) } } },
        destination: { location: { latLng: { latitude: Number(to.lat), longitude: Number(to.lng) } } },
        travelMode: mode,
        ...(mode === 'DRIVE' ? { routingPreference: 'TRAFFIC_UNAWARE' } : {}),
        computeAlternativeRoutes: true,
        languageCode: 'en',
        units: 'METRIC',
      }),
    });
    if (!r.ok) { noteFail(`${mode} HTTP ${r.status} ${(await r.text().catch(() => '')).slice(0, 160).replace(/\s+/g, ' ')}`); return null; }
    const j = await r.json();
    const routes = (j && j.routes) || [];
    if (!routes.length) noteFail(`${mode} no route`);
    if (!routes.length) return null;
    // The closest route: the shortest of Google's suggestions.
    const best = routes.filter((x) => Number(x.distanceMeters) > 0).sort((a, b) => a.distanceMeters - b.distanceMeters)[0];
    if (!best) return null;
    return {
      km: Math.round(best.distanceMeters / 100) / 10,
      min: Math.max(1, Math.round(parseInt(String(best.duration || '0').replace('s', ''), 10) / 60) || 0),
      poly: (best.polyline && best.polyline.encodedPolyline) || '',
      mode: mode === 'TWO_WHEELER' ? 'bike' : 'car',
      src: 'google',
    };
  } catch (e) {
    noteFail(`${mode} ${e.name === 'AbortError' ? 'timeout' : e.message}`);
    return null;
  } finally {
    clearTimeout(t);
  }
}
// One log line per kind of Google failure (never the key), so a wrong key or a missing API shows in Railway's logs.
const failsSeen = new Set();
function noteFail(why) { const k = why.slice(0, 40); if (failsSeen.has(k) || failsSeen.size > 20) return; failsSeen.add(k); console.warn('Google Routes:', why); }

// The free OSRM service (car roads), used when Google has no key or does not answer. Same polyline format.
async function osrm(from, to, ms) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), ms);
  try {
    const base = process.env.OSRM_URL || 'https://router.project-osrm.org';
    const r = await fetch(`${base}/route/v1/driving/${from.lng},${from.lat};${to.lng},${to.lat}?overview=full&alternatives=true`, { signal: ctl.signal, headers: { 'User-Agent': 'pickmecafe.com.np delivery fee' } });
    if (!r.ok) return null;
    const j = await r.json();
    const best = ((j && j.routes) || []).filter((x) => Number(x.distance) > 0).sort((a, b) => a.distance - b.distance)[0];
    if (!best) return null;
    return { km: Math.round(best.distance / 100) / 10, min: Math.max(1, Math.round((best.duration * 1.25) / 60)), poly: best.geometry || '', mode: 'car', src: 'osrm' };
  } catch (e) {
    return null;
  } finally {
    clearTimeout(t);
  }
}

// from: the cafe { lat, lng }; to: the customer's pin. Resolves to { km, min, poly, mode } or null (then the caller
// uses the straight line). ROUTES=off (tests) asks nobody.
async function roadRoute(from, to, ms = 4500) {
  if (process.env.ROUTES === 'off' || !from || !to || !Number(from.lat) || !Number(to.lat)) return null;
  const key = String(process.env.GOOGLE_ROUTES_KEY || '').trim();
  const k = keyOf(to);
  const hit = cache.get(k);
  if (hit && Date.now() - hit.at < DAY) return hit.value;
  const value = (key && ((await ask(key, from, to, 'TWO_WHEELER', ms)) || (await ask(key, from, to, 'DRIVE', ms)))) || (await osrm(from, to, Math.min(ms, 3000)));
  if (value) {
    if (cache.size > 2000) cache.delete(cache.keys().next().value);
    cache.set(k, { at: Date.now(), value });
  }
  return value;
}

module.exports = { roadRoute };
