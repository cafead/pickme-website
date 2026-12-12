// Build of 9 Dec 2026 (owner: "for owner app, make an option to see who is online right now and who is not"). Owners
// only: every staff login, the rider and the owners, green = the app is open now, grey = not, with when they were last
// seen, whether their phone is on duty and can ring, and the app version.
import React, { useCallback, useEffect, useState } from 'react';
import { View, Text, Linking } from 'react-native';
import * as api from './api';
import { C, themed, shadow } from './theme';
import { Small, Press, H2 } from './ui';

const ago = (iso) => {
  if (!iso) return 'not seen yet';
  const m = Math.round((Date.now() - Date.parse(iso)) / 60000);
  if (m < 1) return 'just now';
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} h ago`;
  return `${Math.round(h / 24)} days ago`;
};

export default function TeamNow() {
  const [d, setD] = useState(null);
  const [all, setAll] = useState(false);
  const load = useCallback(async () => { try { setD(await api.teamNow()); } catch (e) { /* not an owner, or offline */ } }, []);
  useEffect(() => { load(); const t = setInterval(load, 20000); return () => clearInterval(t); }, [load]);
  if (!d) return null;
  const rows = all ? d.rows : d.rows.slice(0, 6);
  return (
    <View style={s.card} testID="team-now">
      <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 6 }}>
        <H2 style={{ flex: 1 }}>Team now</H2>
        <Small>{d.online} online</Small>
      </View>
      {rows.map((r) => (
        <Press key={r.id} onPress={() => (r.phone ? Linking.openURL(`tel:${r.phone}`) : null)} style={s.row} accessibilityLabel={`${r.name}, ${r.online ? 'online' : 'offline'}`}>
          <View style={[s.dot, { backgroundColor: r.online ? C.ok : '#C9BEAD' }]} />
          <View style={{ flex: 1 }}>
            <Text style={s.name} numberOfLines={1}>{r.name}<Text style={s.role}>{r.role === 'rider' ? '  · rider' : r.role === 'owner' ? '  · owner' : ''}</Text></Text>
            <Small numberOfLines={1}>{r.online ? 'Online now' : r.lastSeen ? `Last seen ${ago(r.lastSeen)}` : 'Not opened the app yet'}{r.app ? ` · ${r.app}` : ''}</Small>
          </View>
          {!r.canRing ? <Text style={[s.tag, { backgroundColor: C.badSoft, color: C.bad }]}>no alerts</Text> : !r.working ? <Text style={[s.tag, { backgroundColor: C.amberSoft, color: C.amber }]}>off duty</Text> : r.lastRing && r.lastRing.ok === false ? <Text style={[s.tag, { backgroundColor: C.badSoft, color: C.bad }]}>ring failed</Text> : null}
        </Press>
      ))}
      {d.rows.length > 6 ? <Press onPress={() => setAll((x) => !x)} style={{ minHeight: 40, justifyContent: 'center' }}><Text style={{ color: C.goldDark, fontWeight: '700' }}>{all ? 'Show fewer' : `Show all ${d.rows.length}`}</Text></Press> : null}
    </View>
  );
}
const s = themed(() => ({
  card: { backgroundColor: C.card, borderRadius: 20, padding: 14, marginBottom: 14, ...shadow },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48, paddingVertical: 6, borderTopWidth: 1, borderTopColor: C.line },
  dot: { width: 12, height: 12, borderRadius: 6 },
  name: { color: C.ink, fontWeight: '800', fontSize: 15 },
  role: { color: C.muted, fontWeight: '600', fontSize: 13 },
  tag: { fontSize: 12, fontWeight: '700', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 10, overflow: 'hidden' },
}));
