// Refer friends (version 16): my code to share, how many more friends can still bring points, the friends I referred,
// who referred me, and a code typed after sign-up (until the first order).
import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, Share, Platform } from 'react-native';
import { C, SERIF } from './theme';
import { Small, Button, Field, Note } from './ui';
import { rs } from './logic';
import * as api from './api';
import { useApp } from './store';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const day = (iso) => { const d = new Date(iso); return isNaN(d) ? '' : `${d.getDate()} ${MONTHS[d.getMonth()]}`; };

export default function ReferSheet() {
  const { content, refreshAccount } = useApp();
  const R = (content && content.referral) || {};
  const [r, setR] = useState(null);
  const [code, setCode] = useState('');
  const [err, setErr] = useState('');
  const [msg, setMsg] = useState('');
  const load = () => api.referral().then(setR).catch((e) => setErr(e.message));
  useEffect(() => { load(); }, []);
  if (!r) return err ? <Note kind="bad">{err}</Note> : <Small>Loading…</Small>;
  const ST = { waiting: 'waiting for the first order', paid: `${r.reward} points given`, capped: 'no points (limit reached)', owed: 'add your phone number to get the points', taken: 'points taken back' };
  const share = async () => {
    // A plain https link to the website (its page carries the preview: the offer and the code). On iPhone only the link
    // is shared: Instagram and some chat apps refuse or break a share that holds text and a link together.
    const link = r.link && /^https:\/\//.test(r.link) ? r.link : `${api.BASE}/r/${encodeURIComponent(r.code)}`;
    const message = `Try Pick Me Cafe in Hetauda! Use my code ${r.code} for ${rs(r.welcome)} off your first order: ${link}`;
    try { await Share.share(Platform.OS === 'ios' ? { url: link } : { message }); } catch (e) { /* closed */ }
  };
  const use = async () => {
    setErr(''); setMsg('');
    try { await api.useReferral(code.trim()); setMsg(`Done! ${rs(r.welcome)} comes off your first order.`); setCode(''); await load(); refreshAccount(); } catch (e) { setErr(e.message); }
  };
  return (
    <View>
      <Small>{R.text || `Give your code to a friend. They get ${rs(r.welcome)} off their first order, and you get ${r.reward} points when it is done.`}</Small>
      <View style={s.code}>
        <Text style={s.codeText} selectable>{r.code}</Text>
        <Button title="Share" onPress={share} style={{ paddingHorizontal: 22 }} />
      </View>
      <Text style={s.left}>{r.friendsLeft > 0 ? `${r.friendsLeft} more friend${r.friendsLeft === 1 ? '' : 's'}, ${r.left} points left to earn` : 'You reached the most points from referrals. Thank you!'}</Text>
      {r.referredBy ? <Small style={{ marginTop: 8 }}>You were referred by {r.referredBy.name}{r.referredBy.welcome === 'used' ? ` and got ${rs(r.welcome)} off your first order.` : `. ${rs(r.welcome)} comes off your first order.`}</Small> : null}
      {r.canEnter ? (
        <View style={{ marginTop: 16 }}>
          <Field label="Has a friend given you a code?" value={code} onChangeText={(v) => setCode(v.toUpperCase())} autoCapitalize="characters" maxLength={12} placeholder="PM…" hint="You can add a code until your first order." />
          <Button kind="soft" title="Use the code" onPress={use} />
        </View>
      ) : null}
      {msg ? <View style={{ marginTop: 10 }}><Note kind="ok">{msg}</Note></View> : null}
      {err ? <View style={{ marginTop: 10 }}><Note kind="bad">{err}</Note></View> : null}
      <Text style={s.h}>Friends you referred</Text>
      {r.friends.length ? r.friends.map((f, i) => (
        <View key={`${f.name}${i}`} style={s.row}>
          <Text style={s.name}>{f.name} <Text style={s.date}>{day(f.at)}</Text></Text>
          <Text style={[s.st, f.status === 'paid' && { color: C.ok, fontWeight: '700' }]}>{ST[f.status] || f.status}</Text>
        </View>
      )) : <Small>Nobody yet. Share your code!</Small>}
    </View>
  );
}

const s = StyleSheet.create({
  code: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginTop: 14, padding: 10, paddingLeft: 18, borderRadius: 18, borderWidth: 1.5, borderStyle: 'dashed', borderColor: C.gold, backgroundColor: C.card },
  codeText: { fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace', fontSize: 24, fontWeight: '700', letterSpacing: 3, color: C.brown },
  left: { fontFamily: SERIF, fontSize: 17, color: C.brown, marginTop: 12 },
  h: { color: C.muted, fontSize: 12, letterSpacing: 1.2, textTransform: 'uppercase', marginTop: 22, marginBottom: 8 },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: C.line },
  name: { color: C.brown, fontWeight: '600', flexShrink: 1 },
  date: { color: C.muted, fontWeight: '400', fontSize: 13 },
  st: { color: C.muted, fontSize: 13, textAlign: 'right', flexShrink: 1 },
});
