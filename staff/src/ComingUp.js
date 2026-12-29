// Build of 9 Dec 2026 (owner: "there is no place to see future bookings and future delivery in app"). What is coming,
// day by day: table bookings, orders for a later time (deliveries, pickups, cake pre-orders) and counter orders for
// later. The rider sees only deliveries. From the Counter ("Coming up") and the rider's screen.
import React, { useCallback, useEffect, useState } from 'react';
import { View, Text, Linking } from 'react-native';
import * as api from './api';
import { C, rs, themed } from './theme';
import { Sheet, Small, Empty, Press, Btn, Icon } from './ui';

const KIND = { booking: ['🍽', 'Table'], delivery: ['🛵', 'Delivery'], pickup: ['🛍', 'Pickup'], dinein: ['☕', 'At the cafe'], table: ['🍽', 'Table'] };
const t12 = (hm) => { const [h, m] = String(hm || '00:00').split(':').map(Number); return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`; };
function dayName(d, today) {
  const n = Math.round((Date.parse(`${d}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86400e3);
  if (n === 0) return 'Today';
  if (n === 1) return 'Tomorrow';
  return new Date(`${d}T00:00:00Z`).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'short', timeZone: 'UTC' });
}

// How many things are coming today and later (for the Counter row).
export function useComingUp(active) {
  const [d, setD] = useState(null);
  const load = useCallback(async () => { try { setD(await api.comingUp()); } catch (e) { /* offline: keep the last */ } }, []);
  useEffect(() => { if (!active) return undefined; load(); const t = setInterval(load, 60000); return () => clearInterval(t); }, [active, load]);
  return [d, load];
}

export default function ComingUp({ open, onClose, data, reload }) {
  useEffect(() => { if (open && reload) reload(); }, [open, reload]);
  const rows = (data && data.rows) || [];
  const today = (data && data.today) || '';
  const days = [];
  rows.forEach((r) => { let g = days.find((x) => x.date === r.date); if (!g) { g = { date: r.date, rows: [] }; days.push(g); } g.rows.push(r); });
  return (
    <Sheet open={open} onClose={onClose} title="Coming up" tall>
      {!data ? <Small>Loading…</Small> : !rows.length ? <Empty icon="📅" title="Nothing booked ahead" text="Table bookings, orders for later and cake pre-orders show here, day by day." /> : days.map((g) => (
        <View key={g.date} style={{ marginBottom: 14 }}>
          <Text style={s.day}>{dayName(g.date, today)}{g.rows[0].bs ? `  ·  ${g.rows[0].bs}` : ''}</Text>
          {g.rows.map((r) => (
            <View key={`${r.kind}-${r.id}`} style={s.row}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Text style={s.time}>{t12(r.time)}</Text>
                <Icon e={r.cake ? '🎂' : (KIND[r.kind === 'booking' ? 'booking' : r.type] || ['☕'])[0]} size={16} color={C.muted} />
                <Text style={s.kind} numberOfLines={1}>{r.cake ? 'Cake · ' : ''}{(KIND[r.kind === 'booking' ? 'booking' : r.type] || ['', r.type])[1]}{r.kind === 'tab' ? ' · counter' : ''}</Text>
                {r.total ? <Text style={[s.money, r.paid && { color: C.ok }]}>{rs(r.total)}{r.paid ? ' paid' : ''}</Text> : null}
              </View>
              <Text style={s.name} numberOfLines={1}>{r.name || 'No name'}{r.people ? ` · ${r.people} people` : ''}{r.status === 'pending' && r.kind === 'booking' ? ' · not confirmed yet' : ''}</Text>
              {r.what ? <Small numberOfLines={3}>{r.what}</Small> : null}
              {r.address ? <Small numberOfLines={2}>{r.address}</Small> : null}
              {r.note ? <Small numberOfLines={3} style={{ fontStyle: 'italic' }}>{r.note}</Small> : null}
              {r.phone ? <Press onPress={() => Linking.openURL(`tel:${r.phone}`)} style={s.call} accessibilityRole="button" accessibilityLabel={`Call ${r.name || ''}`}><Icon e="📞" size={16} color={C.blue} /><Text style={s.callT}>{r.phone}</Text></Press> : null}
            </View>
          ))}
        </View>
      ))}
      <Btn kind="soft" title="Close" onPress={onClose} style={{ marginTop: 4 }} />
    </Sheet>
  );
}
const s = themed(() => ({
  day: { color: C.muted, fontSize: 13, fontWeight: '600', marginBottom: 6 },
  row: { backgroundColor: C.card, borderRadius: 14, padding: 12, marginBottom: 8, borderWidth: 1, borderColor: C.line, gap: 2 },
  time: { color: C.ink, fontWeight: '600', fontSize: 15, fontVariant: ['tabular-nums'] },
  kind: { flex: 1, color: C.muted, fontWeight: '600', fontSize: 13 },
  money: { color: C.ink, fontWeight: '600', fontSize: 15, fontVariant: ['tabular-nums'] },
  name: { color: C.ink, fontWeight: '600', fontSize: 15 },
  call: { alignSelf: 'flex-start', minHeight: 40, flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2 },
  callT: { color: C.blue, fontWeight: '600' },
}));
