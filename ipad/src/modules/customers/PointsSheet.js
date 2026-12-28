// Adding or taking points by hand. The customer reads the reason in the app and on the website (server/customers.js historyOf).
import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { S } from '../../core/theme';
import { post } from '../../core/api';
import { refresh } from '../../core/live';
import { done } from '../../core/haptic';
import { act, Chips, Field, Seg, Sheet, Txt } from '../../ui';
import { LEDGER, PEOPLE, points, pointsPath, worth } from './data';
import { tell } from './bits';

const WHY = { add: ['Sorry for a long wait', 'Points missed at the counter', 'Gift from the cafe', 'Regular guest'], take: ['Added by mistake', 'Order was returned', 'Moved to another phone'] };
export default function PointsSheet({ open, onClose, phone, name, balance, rules }) {
  const [f, setF] = useState({}); const [tried, setTried] = useState(false); const [busy, setBusy] = useState(false);
  useEffect(() => { if (open) { setF({ way: 'add', amount: '', note: '' }); setTried(false); } }, [open]);
  const put = (x) => setF((o) => ({ ...o, ...x }));
  const n = Number(f.amount || 0); const take = f.way === 'take';
  const wrong = { amount: !n ? 'Write how many points.' : take && n > balance ? `Only ${points(balance)} left to take.` : '', note: (f.note || '').trim() ? '' : 'Write a short reason.' };
  const save = async () => {
    setTried(true); if (wrong.amount || wrong.note) return;
    setBusy(true);
    const r = await act(() => post('/api/admin/points', { phone, amount: take ? -n : n, note: f.note.trim() }));
    setBusy(false);
    if (r) { done(); refresh(pointsPath(phone), LEDGER, PEOPLE); onClose(); tell(take ? `${points(n)} taken` : `${points(n)} added`); }
  };
  const after = balance + (take ? -n : n);
  return (
    <Sheet open={open} onClose={onClose} title="Add or take points" action={take ? 'Take points' : 'Add points'} onAction={save} busy={busy}>
      <View style={{ gap: S.xxs }}><Txt t="head">{name}</Txt><Txt t="small" c="soft">{phone}, {points(balance)} now</Txt></View>
      <Seg value={f.way} onChange={(way) => put({ way, note: WHY[way === 'add' ? 'take' : 'add'].includes(f.note) ? '' : f.note })} options={[['add', 'Add'], ['take', 'Take away']]} />
      <View style={{ gap: S.sm }}>
        <Field label="How many points" value={f.amount} onChangeText={(t) => put({ amount: t.replace(/\D/g, '').slice(0, 5) })} keyboardType="number-pad" autoFocus error={(tried || (take && n > balance)) && wrong.amount} hint={n ? `Worth ${worth(n, rules)}. The new total is ${points(Math.max(0, after))}.` : `1 point is worth ${worth(1, rules)}.`} testID="points-amount" />
        <Chips options={[...(take ? [] : [50, 100, 200, 500]), ...(take && balance ? [balance] : [])].map((v) => [String(v), take ? `All ${v}` : String(v)])} value={f.amount} onChange={(amount) => put({ amount })} />
      </View>
      <View style={{ gap: S.sm }}>
        <Field label="Reason" value={f.note} onChangeText={(note) => put({ note })} maxLength={160} error={tried && wrong.note} hint="The customer can read this beside the points." testID="points-note" />
        <Chips options={WHY[f.way] || []} value={f.note} onChange={(note) => put({ note })} />
      </View>
    </Sheet>
  );
}
