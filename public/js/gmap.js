/* Version 2.0.1 (owner, 2 Dec 2026: "embed Google map instead of the current map"): the delivery-spot map as a Google
 * map, with Map / Satellite, a place search (Nepal only, nearest Hetauda first), the cafe and its delivery circle, and a
 * pin that stays in the middle while the map moves under it.
 *
 * Used by the website's checkout (public/js/app.js openMapPicker) and by /m/pick (the customers' app shows that page).
 * It works only when the server has a Google Maps key (Railway variable GOOGLE_MAPS_KEY, read from /api/maps) and the
 * "Google map" switch is on; otherwise, or when Google does not load (no key, billing not set up, wrong key, no
 * internet to Google within 10 seconds), the callers keep the free OpenStreetMap map they had before.
 *
 * PMGoogleMap.open(el, { cafe: {lat, lng}, radiusKm, start: {lat, lng}, zoom, onMove(center) }) resolves to an object
 * shaped like the Leaflet parts the callers use: { map: { setView([lat, lng], zoom), getCenter(), remove() },
 * pin: { getLatLng(), setLatLng() } }. */
(function () {
  let ready = null;
  let keyAsk = null;
  // The key, asked once per page. '' = no Google map.
  function key() {
    if (!keyAsk) keyAsk = fetch('/api/maps', { credentials: 'same-origin' }).then((r) => (r.ok ? r.json() : {})).then((j) => (j && j.key) || '').catch(() => '');
    return keyAsk;
  }
  function load(k) {
    if (window.google && window.google.maps && window.google.maps.Map) return Promise.resolve(window.google.maps);
    if (ready) return ready;
    ready = new Promise((resolve, reject) => {
      const fail = (why) => { ready = null; reject(new Error(why)); };
      // Google calls this when the key is refused (wrong key, the site not allowed, billing not set up).
      window.gm_authFailure = () => fail('Google refused the map key.');
      window.__pmGmReady = () => resolve(window.google.maps);
      const s = document.createElement('script');
      s.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(k)}&v=weekly&libraries=places&region=NP&language=en&loading=async&callback=__pmGmReady`;
      s.async = true;
      s.onerror = () => fail('The Google map could not load.');
      document.head.appendChild(s);
      setTimeout(() => fail('The Google map took too long.'), 10000);
    });
    return ready;
  }
  const latLng = (v) => (Array.isArray(v) ? { lat: Number(v[0]), lng: Number(v[1]) } : { lat: Number(v.lat), lng: Number(v.lng) });

  async function open(el, o) {
    const k = await key();
    if (!k) throw new Error('No Google map key.');
    const gm = await load(k);
    let authBad = false;
    window.gm_authFailure = () => { authBad = true; if (o.onFail) o.onFail(); };
    const cafe = latLng(o.cafe);
    const start = latLng(o.start || o.cafe);
    el.innerHTML = '';
    el.style.position = 'relative';
    const holder = document.createElement('div');
    holder.style.cssText = 'position:absolute;inset:0';
    el.appendChild(holder);
    const map = new gm.Map(holder, {
      center: start, zoom: o.zoom || 15, gestureHandling: 'greedy', clickableIcons: false, streetViewControl: false, fullscreenControl: false, rotateControl: false,
      mapTypeControl: true, mapTypeControlOptions: { mapTypeIds: ['roadmap', 'hybrid'], style: gm.MapTypeControlStyle.HORIZONTAL_BAR, position: gm.ControlPosition.TOP_RIGHT },
      zoomControl: true, zoomControlOptions: { position: gm.ControlPosition.RIGHT_CENTER },
    });
    // The delivery area and the cafe.
    const ring = Number(o.radiusKm) > 0 && new gm.Circle({ map, center: cafe, radius: Number(o.radiusKm) * 1000, strokeColor: '#A8843A', strokeWeight: 1.5, fillColor: '#A8843A', fillOpacity: 0.04, clickable: false });
    // No spot chosen yet: the whole delivery area is in view (29 Dec 2026).
    if (o.wide && ring) map.fitBounds(ring.getBounds(), 0);
    new gm.Marker({ map, position: cafe, clickable: false, title: 'Pick Me Cafe', label: { text: '☕', fontSize: '15px' }, icon: { path: gm.SymbolPath.CIRCLE, scale: 15, fillColor: '#fff', fillOpacity: 1, strokeColor: '#A8843A', strokeWeight: 2 } });
    // The pin stays in the middle; the map moves under it (a tap on the map moves the map there).
    const pin = document.createElement('div');
    pin.setAttribute('aria-hidden', 'true');
    pin.style.cssText = 'position:absolute;left:50%;top:50%;z-index:5;width:34px;height:34px;margin:-34px 0 0 -17px;pointer-events:none';
    pin.innerHTML = '<span style="display:block;width:34px;height:34px;border-radius:50% 50% 50% 0;transform:rotate(-45deg);background:#A8843A;box-shadow:0 6px 14px -6px rgba(0,0,0,.55);position:relative"></span><span style="position:absolute;left:11px;top:11px;width:12px;height:12px;border-radius:50%;background:#fff"></span>';
    el.appendChild(pin);
    const center = () => { const c = map.getCenter(); return { lat: c.lat(), lng: c.lng() }; };
    map.addListener('idle', () => { if (o.onMove) o.onMove(center()); });
    map.addListener('click', (e) => {
      if (!e.latLng) return;
      if (map.getZoom() < 15) { map.setCenter(e.latLng); map.setZoom(16); } else map.panTo(e.latLng); // from the wide view a tap also goes closer
    });
    // The place search: Nepal only, places near the cafe first. Needs "Places API (New)"; without it the map still works.
    try {
      const places = await gm.importLibrary('places');
      if (places && places.PlaceAutocompleteElement) {
        const ac = new places.PlaceAutocompleteElement({ includedRegionCodes: ['np'], locationBias: { center: cafe, radius: Math.max(3000, (Number(o.radiusKm) || 9) * 1500) } });
        ac.setAttribute('placeholder', 'Search a place, tole or landmark');
        const box = document.createElement('div');
        box.style.cssText = 'position:absolute;left:10px;right:58px;top:10px;z-index:6;color-scheme:light';
        box.appendChild(ac);
        el.appendChild(box);
        const go = async (place) => {
          if (!place) return;
          if (!place.location && place.fetchFields) await place.fetchFields({ fields: ['location'] });
          if (place.location) { map.setCenter(place.location); map.setZoom(17); }
        };
        ac.addEventListener('gmp-select', (e) => { try { go(e.placePrediction && e.placePrediction.toPlace()); } catch (err) { /* nothing chosen */ } });
        ac.addEventListener('gmp-placeselect', (e) => go(e.place)); // older versions of the element
      }
    } catch (e) { /* no search, the map is enough */ }
    if (authBad) throw new Error('Google refused the map key.');
    return {
      google: true,
      map: { setView: (v, z) => { map.setCenter(latLng(v)); if (z) map.setZoom(z); }, getCenter: center, remove: () => { el.innerHTML = ''; }, invalidateSize: () => {}, _g: map, _gm: gm },
      pin: { getLatLng: center, setLatLng: (v) => map.setCenter(latLng(v)) },
    };
  }
  // An encoded polyline (Google Routes and OSRM use the same format) -> [{ lat, lng }].
  function decode(str) {
    const out = []; let i = 0; let lat = 0; let lng = 0;
    const next = () => { let b; let shift = 0; let r = 0; do { b = str.charCodeAt(i++) - 63; r |= (b & 0x1f) << shift; shift += 5; } while (b >= 0x20 && i <= str.length); return r & 1 ? ~(r >> 1) : r >> 1; };
    while (i < str.length) { lat += next(); lng += next(); out.push({ lat: lat / 1e5, lng: lng / 1e5 }); }
    return out;
  }
  // 4 Dec 2026: the road route from the cafe to the pin, drawn under the pin (one line at a time).
  function route(handle, poly) {
    const map = handle && handle._g; const gm = handle && handle._gm;
    if (!map || !gm) return;
    if (map._pmRoute) map._pmRoute.setMap(null);
    if (!poly) return;
    map._pmRoute = new gm.Polyline({ map, path: decode(poly), strokeColor: '#1F6FEB', strokeOpacity: 0.85, strokeWeight: 5, clickable: false });
  }
  window.PMGoogleMap = { open, key, route, decode };
})();
