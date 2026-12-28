// Where the customer lives: found by a name, or by moving the map under the pin. The way and the fee are asked from the server.
import React, { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { S } from '../../core/theme';
import { get } from '../../core/api';
import { rs } from '../../core/format';
import { Btn, Field, Row, Sheet, Txt, Icons as I } from '../../ui';
import { TileMap } from './TileMap';

export const quote = (at) => get(`/api/delivery/quote?lat=${at.lat}&lng=${at.lng}`);
export const wayText = (w) => (w ? `${w.km} km ${w.road ? 'by road' : 'in a straight line'}${w.min ? `, about ${w.min} min` : ''}` : '');
export function PinSheet({ open, onClose, start, cafe, onSave }) {
  const [at, setAt] = useState(start || cafe); const [spot, setSpot] = useState(start || cafe);
  const [q, setQ] = useState(''); const [found, setFound] = useState(null); const [bad, setBad] = useState(''); const [busy, setBusy] = useState(false);
  const [way, setWay] = useState(null); const [saving, setSaving] = useState(false); const asked = useRef(0);
  useEffect(() => { if (open) { setAt(start || cafe); setSpot(start || cafe); setQ(''); setFound(null); setBad(''); setWay(null); } }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  // The way is worked out half a second after the map stands still.
  useEffect(() => {
    if (!open || !spot || (cafe && spot.lat === cafe.lat && spot.lng === cafe.lng)) return undefined;
    asked.current += 1; const mine = asked.current; setWay(null);
    const t = setTimeout(() => quote(spot).then((w) => { if (mine === asked.current) setWay(w); }).catch(() => {}), 500);
    return () => clearTimeout(t);
  }, [open, spot && spot.lat, spot && spot.lng]); // eslint-disable-line react-hooks/exhaustive-deps
  const search = async () => {
    if (q.trim().length < 3) { setBad('Write at least three letters.'); setFound(null); return; }
    setBusy(true); setBad('');
    try { const r = await get(`/api/geo/search?q=${encodeURIComponent(q.trim())}`); setFound(r.results); if (!r.results.length) setBad('No place with this name was found. Try a school, temple or road nearby, or move the map.'); } catch (e) { setFound(null); setBad(e.message); }
    setBusy(false);
  };
  const choose = (p) => { setAt({ lat: p.lat, lng: p.lng, z: 17 }); setSpot({ lat: p.lat, lng: p.lng }); setFound(null); };
  const save = async () => { setSaving(true); let w = way; if (!w) w = await quote(spot).catch(() => null); setSaving(false); onSave({ lat: spot.lat, lng: spot.lng }, w); };
  const moved = spot && !(cafe && spot.lat === cafe.lat && spot.lng === cafe.lng);
  return (
    <Sheet open={open} onClose={onClose} title="Pin the house" action="Use this spot" actionOff={!moved} busy={saving} onAction={save} wide scroll={false}>
      {/* No scrolling around the map: one finger moves the map only. */}
      <View style={{ flex: 1, padding: S.xl, gap: S.md }}>
      <Field label="Find a place" value={q} onChangeText={(t) => { setQ(t); setBad(''); }} placeholder="Road, school, temple or area" returnKeyType="search" onSubmitEditing={search} error={bad} testID="geo-q" right={<Btn title="Search" busy={busy} onPress={search} testID="geo-search" />} />
      {found && found.length ? <View>{found.slice(0, 4).map((p, i) => <Row key={`${p.lat}${p.lng}`} icon={I.MapPin} title={p.name} sub={`${p.km} km from the cafe`} last={i === Math.min(found.length, 4) - 1} onPress={() => choose(p)} testID={`place-${i}`} />)}</View> : null}
      <TileMap at={at} height={undefined} style={{ flex: 1, minHeight: 200 }} marks={cafe ? [{ kind: 'cafe', label: 'The cafe', ...cafe }] : []} onMove={setSpot} />
      <Txt t="small" c={way && way.out ? 'bad' : 'soft'}>{!moved ? 'Move the map until the pin stands on the house.' : !way ? 'Working out the way.' : `${wayText(way)}. Fee ${rs(way.fee)}.${way.out ? ' This is outside the area you deliver to. You can still send the rider.' : ''}`}</Txt>
      </View>
    </Sheet>
  );
}
