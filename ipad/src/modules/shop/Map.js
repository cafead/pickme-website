// The delivery spot on a map: move the map until the pin stands on the door. Drawn here from OpenStreetMap's pictures,
// so it needs no map account. Search asks the cafe's server, which knows the places near the cafe first.
import React, { useMemo, useRef, useState } from 'react';
import { Image, Linking, PanResponder, View } from 'react-native';
import { Btn, IconBtn, Icons as I, Press, SearchBox, Txt, act } from '../../ui';
import { R, S, useC } from '../../core/theme';
import { rs } from '../../core/format';
import { from } from '../orders/TileMap';
import { ask } from './client';
import { areaOf, feeFor, kmApart } from './sums';
import { set } from './store';
import { Notice, Page } from './Stage';

const T = 256;
const toX = (lng, z) => ((lng + 180) / 360) * T * 2 ** z;
const toY = (lat, z) => { const s = Math.sin((lat * Math.PI) / 180); return (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * T * 2 ** z; };
const toLng = (x, z) => (x / (T * 2 ** z)) * 360 - 180;
const toLat = (y, z) => (Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / (T * 2 ** z)))) * 180) / Math.PI;

function Tiles({ at, zoom, onMove, cafe, children }) {
  const C = useC();
  const [box, setBox] = useState({ w: 0, h: 0 });
  const [drag, setDrag] = useState({ x: 0, y: 0 });
  const latest = useRef({}); latest.current = { at, zoom, onMove };
  const pan = useMemo(() => PanResponder.create({
    onStartShouldSetPanResponder: () => false,
    onMoveShouldSetPanResponder: (e, g) => Math.abs(g.dx) + Math.abs(g.dy) > 4,
    onPanResponderMove: (e, g) => setDrag({ x: g.dx, y: g.dy }),
    onPanResponderTerminationRequest: () => false,
    onPanResponderRelease: (e, g) => { const { at: a, zoom: z, onMove: move } = latest.current; setDrag({ x: 0, y: 0 }); move({ lat: toLat(toY(a.lat, z) - g.dy, z), lng: toLng(toX(a.lng, z) - g.dx, z) }); },
  }), []);
  const left = toX(at.lng, zoom) - box.w / 2 - drag.x; const top = toY(at.lat, zoom) - box.h / 2 - drag.y;
  const pictures = [];
  if (box.w) for (let x = Math.floor(left / T); x * T < left + box.w; x += 1) for (let y = Math.floor(top / T); y * T < top + box.h; y += 1) pictures.push({ x, y });
  return (
    <View {...pan.panHandlers} onLayout={(e) => setBox({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })} accessibilityLabel="Map. Move it until the pin stands on the door." style={{ flex: 1, backgroundColor: C.sunk, borderRadius: R.lg, overflow: 'hidden' }}>
      {pictures.map((p) => <Image key={`${zoom}/${p.x}/${p.y}`} source={from(`https://tile.openstreetmap.org/${zoom}/${p.x}/${p.y}.png`)} style={{ position: 'absolute', width: T, height: T, left: p.x * T - left, top: p.y * T - top }} />)}
      {cafe ? <View pointerEvents="none" style={{ position: 'absolute', left: toX(cafe.lng, zoom) - left - 16, top: toY(cafe.lat, zoom) - top - 16, width: 32, height: 32, borderRadius: 16, backgroundColor: C.card, borderWidth: 2, borderColor: C.gold, alignItems: 'center', justifyContent: 'center' }}><I.Coffee size={16} color={C.goldText} /></View> : null}
      <View pointerEvents="none" style={{ position: 'absolute', left: box.w / 2 - 20, top: box.h / 2 - 38 }}><I.MapPin size={40} color={C.bad} fill={C.card} strokeWidth={2.4} /></View>
      {children}
    </View>
  );
}

// params.for = who asked ('checkout' or 'address'); the answer waits for them in the store as `picked`.
export default function MapPage({ params, push, back }) {
  return <Page title="Where is the door?" back={back} push={push} scroll={false} wide>{(c) => <Choose c={c} start={params.lat ? { lat: params.lat, lng: params.lng } : null} onPick={(pin) => { set({ picked: { for: params.for, pin } }); back(); }} />}</Page>;
}
function Choose({ c, start, onPick }) {
  const area = areaOf(c);
  const [at, setAt] = useState(start || { lat: area.lat, lng: area.lng });
  const [zoom, setZoom] = useState(start ? 17 : 15);
  const [text, setText] = useState('');
  const [found, setFound] = useState(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const km = kmApart(at, area);
  const out = Number(area.radiusKm) > 0 && km > Number(area.radiusKm);
  const search = async () => { if (text.trim().length < 2) return; setErr(''); try { setFound((await ask(`/api/geo/search?q=${encodeURIComponent(text.trim())}`)).results || []); } catch (e) { setErr(e.message); } };
  const choose = async () => {
    setBusy(true); setErr('');
    let q = null;
    try { q = await ask(`/api/delivery/quote?lat=${at.lat}&lng=${at.lng}`); } catch (e) { /* the straight line is used */ }
    setBusy(false);
    if (q && q.out) { setErr(`This spot is outside the ${area.radiusKm} km the cafe delivers to.`); return; }
    onPick({ lat: Math.round(at.lat * 1e6) / 1e6, lng: Math.round(at.lng * 1e6) / 1e6, km: q ? q.km : Math.round(km * 10) / 10, road: Boolean(q && q.road), min: q ? q.min : null, ...(q ? { fee: q.fee } : {}) });
  };
  return (
    <View style={{ gap: S.md, flex: 1, paddingBottom: S.lg }}>
      <View style={{ flexDirection: 'row', gap: S.sm }}>
        <SearchBox value={text} onChange={(v) => { setText(v); if (!v) setFound(null); }} placeholder="A place, tole or school" style={{ flex: 1 }} />
        <Btn title="Find" onPress={search} disabled={text.trim().length < 2} testID="map-find" />
      </View>
      {found ? (
        <View style={{ gap: S.xs }}>
          {found.slice(0, 4).map((r) => <Press key={`${r.lat},${r.lng}`} onPress={() => { setAt({ lat: r.lat, lng: r.lng }); setZoom(17); setFound(null); }} label={`${r.name}, ${r.full || ''}`} style={{ minHeight: 44, justifyContent: 'center' }}><Txt t="strong" numberOfLines={1}>{r.name}</Txt><Txt t="small" c="soft" numberOfLines={1}>{r.full}</Txt></Press>)}
          {!found.length ? <Txt t="small" c="soft">Nothing found with these words. Try a bigger place near it, or move the map.</Txt> : null}
        </View>
      ) : null}
      <Tiles at={at} zoom={zoom} onMove={setAt} cafe={area}>
        <View style={{ position: 'absolute', right: S.sm, top: S.sm, gap: S.sm }}>
          <MapBtn icon={I.Plus} label="Closer" onPress={() => setZoom((z) => Math.min(19, z + 1))} />
          <MapBtn icon={I.Minus} label="Further away" onPress={() => setZoom((z) => Math.max(11, z - 1))} />
          <MapBtn icon={I.Coffee} label="Back to the cafe" onPress={() => { setAt({ lat: area.lat, lng: area.lng }); setZoom(15); }} />
        </View>
        <Credit />
      </Tiles>
      {err ? <Notice tone="bad" text={err} /> : null}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: S.md }}>
        <Txt t="small" c={out ? 'bad' : 'soft'} style={{ flexGrow: 1, flexShrink: 1, flexBasis: 200 }}>{out ? `${km.toFixed(1)} km from the cafe. It delivers up to ${area.radiusKm} km.` : `${km.toFixed(1)} km from the cafe in a straight line, delivery ${rs(feeFor(c, at))}.`}</Txt>
        <Btn kind="main" title="Put the pin here" icon={I.MapPin} busy={busy} disabled={out} onPress={choose} testID="map-pick" />
      </View>
    </View>
  );
}
function MapBtn({ icon, label, onPress }) { const C = useC(); return <View style={{ backgroundColor: C.card, borderRadius: R.md }}><IconBtn icon={icon} label={label} onPress={onPress} /></View>; }
// OpenStreetMap asks for its name on every map.
function Credit() { const C = useC(); return <Press still onPress={() => act(() => Linking.openURL('https://www.openstreetmap.org/copyright'))} label="Map by OpenStreetMap contributors" style={{ position: 'absolute', left: 0, bottom: 0, backgroundColor: C.card, paddingHorizontal: S.sm, paddingVertical: S.xs, borderTopRightRadius: R.sm }}><Txt t="tiny" c="soft">{'\u00A9'} OpenStreetMap contributors</Txt></Press>; }
