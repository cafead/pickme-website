// Where a delivery goes: search a place, or move the map so the pin sits on the house. The map is drawn here from
// OpenStreetMap's free pictures (the same ones the website uses), so no map account and no web page is needed.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { R, S, useC } from '../../core/theme';
import { get } from '../../core/api';
import { Btn, IconBtn, Icons as I, Row, SearchBox, Sheet, Txt, toast } from '../../ui';
import { from } from '../orders/TileMap';
import { cash, fees } from './rules';

const T = 256; const LOW = 11; const HIGH = 18;
const world = (z) => T * 2 ** z;
const toXY = (p, z) => { const s = Math.sin((p.lat * Math.PI) / 180); return { x: ((p.lng + 180) / 360) * world(z), y: (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * world(z) }; };
const toPlace = (x, y, z) => ({ lng: (x / world(z)) * 360 - 180, lat: (Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / world(z)))) * 180) / Math.PI });
const flatKm = (a, b) => { const r = (d) => (d * Math.PI) / 180; const h = Math.sin(r(b.lat - a.lat) / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(r(b.lng - a.lng) / 2) ** 2; return 12742 * Math.asin(Math.sqrt(h)); };

function Tiles({ mid, zoom, size }) {
  const C = useC();
  const c = toXY(mid, zoom);
  const left = c.x - size.w / 2; const top = c.y - size.h / 2;
  const out = [];
  for (let x = Math.floor(left / T); x * T < left + size.w; x += 1) for (let y = Math.floor(top / T); y * T < top + size.h; y += 1) out.push({ x, y });
  return out.map(({ x, y }) => <Image key={`${zoom}/${x}/${y}`} source={from(`https://tile.openstreetmap.org/${zoom}/${x}/${y}.png`)} style={{ position: 'absolute', left: Math.round(x * T - left), top: Math.round(y * T - top), width: T, height: T, backgroundColor: C.sunk }} accessibilityIgnoresInvertColors />);
}
function Mark({ p, mid, zoom, size, children }) {
  const c = toXY(mid, zoom); const m = toXY(p, zoom);
  return <View pointerEvents="none" style={{ position: 'absolute', left: m.x - c.x + size.w / 2 - 40, top: m.y - c.y + size.h / 2 - 15, width: 80, alignItems: 'center' }}>{children}</View>;
}

export default function MapPin({ open, shop, start, onClose, onPick }) {
  return <Sheet open={open} onClose={onClose} title="Where is the delivery?" wide scroll={false}>{open ? <Inside shop={shop} start={start} onPick={onPick} /> : null}</Sheet>;
}
function Inside({ shop, start, onPick }) {
  const C = useC();
  const area = useMemo(() => ({ lat: 27.415735, lng: 84.985909, radiusKm: 9, ...((shop.content && shop.content.delivery) || {}) }), [shop.content]);
  const cafe = useMemo(() => ({ lat: Number(area.lat), lng: Number(area.lng) }), [area]);
  const [mid, setMid] = useState(start || cafe);
  const [zoom, setZoom] = useState(start ? 17 : 14);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [q, setQ] = useState(''); const [found, setFound] = useState(null);
  const [road, setRoad] = useState(null);
  const from = useRef(mid); const wide = useRef(1);
  const F = fees(shop.content);

  useEffect(() => { // the distance by road, asked when the map rests
    setRoad(null);
    const t = setTimeout(() => get(`/api/delivery/quote?lat=${mid.lat.toFixed(6)}&lng=${mid.lng.toFixed(6)}`).then((r) => setRoad({ ...r, of: mid })).catch(() => {}), 500);
    return () => clearTimeout(t);
  }, [mid]);
  useEffect(() => {
    if (q.trim().length < 3) { setFound(null); return undefined; }
    let on = true;
    const t = setTimeout(() => get(`/api/geo/search?q=${encodeURIComponent(q.trim())}`).then((r) => on && setFound(r.results || [])).catch((e) => { if (on) { setFound([]); toast(e.message, 'bad'); } }), 600);
    return () => { on = false; clearTimeout(t); };
  }, [q]);

  const km = road && road.of === mid ? road.km : Math.round(flatKm(cafe, mid) * 10) / 10;
  const byRoad = Boolean(road && road.of === mid && road.road);
  const out = road && road.of === mid ? road.out : km > Number(area.radiusKm);
  const fee = byRoad && Number.isFinite(Number(road.fee)) ? Number(road.fee) : km > F.km ? F.far : F.near;

  const move = Gesture.Pan().runOnJS(true).onBegin(() => { from.current = toXY(mid, zoom); }).onUpdate((e) => setMid(toPlace(from.current.x - e.translationX, from.current.y - e.translationY, zoom)));
  const pinch = Gesture.Pinch().runOnJS(true).onBegin(() => { wide.current = zoom; }).onEnd((e) => setZoom(Math.max(LOW, Math.min(HIGH, Math.round(wide.current + Math.log2(e.scale))))));

  return (
    <View style={{ flex: 1 }}>
      <View style={{ padding: S.lg, gap: S.sm }}>
        <SearchBox value={q} onChange={setQ} placeholder="Search a place, tole or landmark" />
        {found ? <View style={{ backgroundColor: C.card, borderRadius: R.md, paddingHorizontal: S.md }}>{found.length ? found.slice(0, 5).map((r, i, a) => <Row key={`${r.lat}${r.lng}`} lines={1} icon={I.MapPin} title={r.name} sub={r.full} value={r.km !== undefined ? `${r.km} km` : undefined} last={i === a.length - 1} onPress={() => { setMid({ lat: Number(r.lat), lng: Number(r.lng) }); setZoom(17); setQ(''); }} />) : <Txt t="small" c="soft" style={{ paddingVertical: S.md }}>Nothing found near Hetauda. Move the map instead.</Txt>}</View> : null}
      </View>
      <GestureDetector gesture={Gesture.Simultaneous(move, pinch)}>
        <View testID="map" onLayout={(e) => setSize({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })} style={{ flex: 1, overflow: 'hidden', backgroundColor: C.sunk }} accessibilityLabel="Map. Move it so the pin sits on the house.">
          {size.w ? <><Tiles mid={mid} zoom={zoom} size={size} /><Mark p={cafe} mid={mid} zoom={zoom} size={size}><View style={{ backgroundColor: C.goldFill, borderRadius: 15, width: 30, height: 30, alignItems: 'center', justifyContent: 'center' }}><I.Coffee size={16} color={C.onGold} /></View></Mark></> : null}
          <View pointerEvents="none" style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center' }]}><I.MapPin size={44} color={C.dark ? '#7A2418' : C.bad} fill="#FFFFFF" strokeWidth={2.2} style={{ marginBottom: 40 }} /></View>
          <View style={{ position: 'absolute', right: S.md, top: S.md, gap: S.sm }}>
            {[[I.Plus, 'Closer', 1], [I.Minus, 'Further away', -1]].map(([Icon, label, n]) => <IconBtn key={label} icon={Icon} label={label} color={C.ink} disabled={n > 0 ? zoom >= HIGH : zoom <= LOW} onPress={() => setZoom((z) => z + n)} style={{ backgroundColor: C.card }} />)}
            <IconBtn icon={I.Coffee} label="Back to the cafe" color={C.ink} onPress={() => { setMid(cafe); setZoom(14); }} style={{ backgroundColor: C.card }} />
          </View>
          <View style={{ position: 'absolute', left: 6, bottom: 4, backgroundColor: C.card, borderRadius: R.xs, paddingHorizontal: S.xs }}><Txt t="tiny" c="soft">© OpenStreetMap contributors</Txt></View>
        </View>
      </GestureDetector>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.md, padding: S.lg, backgroundColor: C.card }}>
        <View style={{ flex: 1 }}><Txt t="strong" c={out ? 'bad' : 'ink'}>{km} km {byRoad ? 'by road' : 'from the cafe'}{out ? ', outside the delivery area' : ''}</Txt><Txt t="small" c="soft">Delivery fee {cash(fee)}</Txt></View>
        <Btn kind="main" title="Use this spot" onPress={() => onPick({ loc: { lat: Number(mid.lat.toFixed(6)), lng: Number(mid.lng.toFixed(6)) }, km, fee })} testID="pin-ok" />
      </View>
    </View>
  );
}
