// One customer: who, how to reach them, points, orders, and what only the owner may do with the account.
import React, { useState } from 'react';
import { View } from 'react-native';
import { S } from '../../core/theme';
import { del, patch, post } from '../../core/api';
import { refresh, useLive } from '../../core/live';
import { useContent } from '../../core/content';
import { maps, openUrl } from '../../core/out';
import { ago, lines, rs } from '../../core/format';
import { useNav } from '../../nav/context';
import { act, ask, Btn, Card, Chips, Empty, Field, Icons as I, Load, Pic, Pill, Row, Screen, Section, Sheet, Txt } from '../../ui';
import { birthday, date, DAYS_IN, FRIENDS, LEDGER, MONTHS, nameOf, ORDERS, ordersOf, PEOPLE, phone10, points, pointsPath, signsIn, spentOn, usePeople, useRules, when, worth } from './data';
import { Face, Figures, Ledger, More, Reach, tell } from './bits';
import PointsSheet from './PointsSheet';

const STATE = { pending: ['New', 'bad'], acknowledged: ['Received', 'gold'], preparing: ['Preparing', 'warn'], ready: ['Ready', 'ok'], done: ['Done', 'ok'], cancelled: ['Cancelled', 'plain'] };

export default function CustomerPage({ params, back }) {
  const live = usePeople();
  const phone = phone10(params.phone);
  const c = live.data && live.data.customers.find((x) => (params.id ? x.id === params.id : x.phone && x.phone === phone));
  return <Screen title={c ? nameOf(c) : phone || 'Customer'} back={back} live={live}><Person id={params.id || (c && c.id) || ''} phone={(c && c.phone) || phone} onGone={back} /></Screen>;
}

export function Person({ id, phone, onGone, title }) {
  const live = usePeople(); const orders = useLive(ORDERS, 120); const friends = useLive(FRIENDS, 300); const content = useContent(600);
  const rules = useRules();
  const pts = useLive(phone ? pointsPath(phone) : null, 30);
  const [sheet, setSheet] = useState('');
  const { go } = useNav();
  if (!live.data) return <Card><Load of={live} rows={6}>{() => null}</Load></Card>;
  const c = live.data.customers.find((x) => (id ? x.id === id : phone && x.phone === phone)) || null;
  if (id && !c) return <Card><Empty icon={I.User} title="This account is no longer here" text="The customer or the owner deleted it." action="Back to the list" onAction={onGone} /></Card>;
  const who = c || { phone, guest: true };
  const mine = ordersOf(orders.data, who); const paid = mine.filter((o) => o.status !== 'cancelled');
  const p = pts.data; const balance = p ? p.balance : c ? c.points : 0;
  const reload = () => refresh(PEOPLE, FRIENDS, ...(phone ? [pointsPath(phone)] : []));
  const confirm = async (yes) => {
    if (!yes && !(await ask('Take the confirmation back?', 'This account then sees only orders placed while signed in, and points need a yes at the counter.', 'Take it back'))) return;
    if (await act(() => (yes ? post(`/api/desk/customers/${c.id}/confirm-phone`) : patch(`/api/admin/customers/${c.id}`, { phoneVerified: false })), yes ? 'Phone confirmed' : 'Confirmation taken back')) reload();
  };
  const signOut = async () => { if (await ask('Sign this customer out everywhere?', 'Every phone and computer has to sign in again. Orders and points stay.', 'Sign out')) await act(() => patch(`/api/admin/customers/${c.id}`, { signOut: true }), 'Signed out everywhere'); };
  const remove = async () => {
    if (!(await ask(`Delete the account of ${nameOf(c)}?`, 'It cannot be brought back. The orders stay, and the points stay with the phone number.', 'Delete the account'))) return;
    if (await act(() => del(`/api/admin/customers/${c.id}`), 'Account deleted')) { reload(); if (onGone) onGone(); }
  };
  const names = {}; ((content.data && content.data.menu && content.data.menu.categories) || []).forEach((g) => g.items.forEach((x) => { names[x.id] = x; }));
  const favourites = ((c && c.favourites) || []).map((f) => names[f]).filter(Boolean);
  const f = c && friends.data; const brought = f ? f.rows.filter((r) => r.by === c.id) : []; const by = f ? f.rows.find((r) => r.friend === c.id) : null;
  const places = c ? (c.addresses.length ? c.addresses : c.address ? [{ id: 'a', label: 'Address', text: c.address }] : []) : [];
  return (
    <>
      <Card style={{ gap: S.lg }}>
        <View style={{ flexDirection: 'row', gap: S.lg, alignItems: 'center' }}>
          <Face c={who} size={64} />
          <View style={{ flex: 1, gap: S.xs }}>
            {title ? <Txt t="figure" accessibilityRole="header">{c ? nameOf(c) : phone}</Txt> : null}
            <Txt c="soft">{c ? [title || nameOf(c) !== c.phone ? c.phone : '', c.email].filter(Boolean).join(', ') || c.username || 'No phone or email' : 'This phone has no account.'}</Txt>
            {c ? <Txt t="small" c="faint">Joined {date(c.createdAt)}{c.lastLoginAt ? `, signed in ${ago(c.lastLoginAt)}` : ''}</Txt> : null}
          </View>
        </View>
        {c ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.sm }}>
          {c.phone ? c.phoneVerified ? <Pill tone="ok" icon={I.CircleCheck} text="Phone confirmed" /> : <Pill tone="warn" icon={I.TriangleAlert} text="Phone not confirmed" /> : <Pill text="No phone number" />}
          {c.email ? <Pill tone={c.emailVerified ? 'ok' : 'warn'} text={c.emailVerified ? 'Email confirmed' : 'Email not confirmed'} /> : null}
          <Pill tone={c.prefs && c.prefs.offers ? 'blue' : 'plain'} icon={I.Bell} text={c.prefs && c.prefs.offers ? 'Offers allowed' : 'No offers'} />
        </View> : null}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.sm }}>{phone ? <Reach phone={phone} /> : null}{c && c.email ? <Btn icon={I.Mail} title="Email" onPress={() => act(() => openUrl(`mailto:${c.email}`))} /> : null}</View>
        {c && c.phone && !c.phoneVerified ? <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.md, flexWrap: 'wrap' }}><Txt t="small" c="soft" style={{ flexGrow: 1, flexShrink: 1, flexBasis: 240 }}>Confirm the number once you know it is theirs. The account then shows every order of this phone and can use its points by itself.</Txt><Btn title="Confirm the phone" icon={I.Check} onPress={() => confirm(true)} testID="confirm-phone" /></View> : null}
      </Card>

      <Section title="Points">
        {!phone ? <Txt c="soft">Points belong to a phone number. This account has none yet.</Txt> : (
          <>
            <Load of={pts} rows={2}>{() => <Figures min={104} items={[
              { label: 'Now', value: balance, sub: `worth ${worth(balance, rules)}` },
              { label: 'Earned', value: p.earned, sub: 'orders and birthdays' }, { label: 'Used', value: p.spent },
              p.next ? { label: 'Next to run out', value: p.next.amount, sub: `on ${date(p.next.exp)}` } : p.expired ? { label: 'Ran out', value: p.expired } : null]} />}</Load>
            <Btn kind="main" icon={I.Star} title="Add or take points" onPress={() => setSheet('points')} disabled={!p} style={{ alignSelf: 'flex-start' }} testID="points-open" />
            {p && p.lines.length ? <Ledger list={p.lines} step={6} /> : p ? <Txt t="small" c="faint">No points yet. An order earns {rules.percent || 0}% of what was paid.</Txt> : null}
          </>)}
      </Section>

      <Section title="Orders" note="Among the newest 400 orders. Counter bills are in Bills.">
        <Load of={orders}>{() => (mine.length ? (
          <>
            <Figures items={[{ label: 'Orders', value: paid.length }, { label: 'Spent', value: spentOn(mine), format: rs }, { label: 'Last order', value: ago(mine[0].createdAt).replace(/^\w/, (l) => l.toUpperCase()) }]} />
            <More list={mine} step={6} what="older orders">{(o, i, last) => <Row key={o.id} last={last} title={lines(o.lines)} sub={`${o.id}, ${when(o.createdAt)}`} lines={1} right={<View style={{ alignItems: 'flex-end', gap: S.xxs }}><Txt t="strong" style={{ fontVariant: ['tabular-nums'] }}>{rs(o.total)}</Txt><Pill text={(STATE[o.status] || [o.status])[0]} tone={(STATE[o.status] || [0, 'plain'])[1]} /></View>} onPress={() => go('orders', 'order', { id: o.id })} />}</More>
          </>) : <Txt c="soft">No orders on the website or in the app yet.</Txt>)}</Load>
      </Section>

      {c ? (
        <Section title="About">
          <View>
            <Row icon={I.Cake} title="Birthday" sub={c.birthday ? birthday(c.birthday) : 'Not told yet'} right={<Btn small kind="quiet" title={c.birthday ? 'Change' : 'Add'} label={c.birthday ? 'Change the birthday' : 'Add the birthday'} onPress={() => setSheet('birthday')} testID="birthday-open" />} />
            {places.map((a) => <Row key={a.id} icon={I.MapPin} title={a.label || 'Address'} sub={a.text || 'Pinned on the map'} lines={3} right={a.lat ? <Btn small kind="quiet" title="Map" label={`Show ${a.label || 'the address'} on the map`} onPress={() => act(() => maps(a.lat, a.lng))} /> : null} />)}
            <Row icon={I.UserPlus} title="Referral code" sub={c.refCode || 'Made when they open Refer friends'} right={by ? <Pill text={`Came through ${by.byName}`} /> : null} last={!brought.length} />
            {brought.map((r, i) => <Row key={r.id} icon={I.Users} title={`Brought ${r.friendName}`} sub={{ waiting: 'First order not done yet', paid: `${points(r.points)} given`, capped: 'Limit reached, no points', owed: 'Points wait for a phone number', taken: `Taken back: ${r.reason || ''}` }[r.status] || r.status} last={i === brought.length - 1} />)}
          </View>
          {favourites.length ? <View style={{ gap: S.sm }}><Txt t="small" c="soft">Favourites</Txt><View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.md }}>{favourites.map((x) => <View key={x.id} style={{ width: 84, gap: S.xs }}><Pic uri={x.image} size={84} icon={I.Coffee} /><Txt t="tiny" c="soft" numberOfLines={2}>{x.name}</Txt></View>)}</View></View> : null}
        </Section>) : null}

      {c ? (
        <Section title="Account">
          <Txt t="small" c="soft">Signs in with {signsIn(c)}.{c.username ? ` Login: ${c.username}.` : ''}</Txt>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.sm }}>
            {c.phone && c.phoneVerified ? <Btn title="Take the phone confirmation back" onPress={() => confirm(false)} testID="unconfirm" /> : null}
            <Btn title="Sign out everywhere" icon={I.LogOut} onPress={signOut} testID="cust-signout" /><Btn kind="bad" icon={I.Trash2} title="Delete the account" onPress={remove} testID="cust-delete" />
          </View>
        </Section>) : null}

      {phone ? <PointsSheet open={sheet === 'points'} onClose={() => setSheet('')} phone={phone} name={c ? nameOf(c) : 'Phone without an account'} balance={balance} rules={rules} /> : null}
      {c ? <BirthdaySheet open={sheet === 'birthday'} onClose={() => setSheet('')} c={c} gift={rules.birthdayPoints} /> : null}
    </>
  );
}

function BirthdaySheet({ open, onClose, c, gift }) {
  const [m, setM] = useState(0); const [d, setD] = useState(''); const [tried, setTried] = useState(false); const [busy, setBusy] = useState(false);
  React.useEffect(() => { if (open) { const [a, b] = (c.birthday || '').split('-').map(Number); setM(a || 0); setD(b ? String(b) : ''); setTried(false); } }, [open, c.birthday]);
  const day = Number(d); const wrong = !m ? 'Choose a month.' : !(day >= 1 && day <= DAYS_IN[m - 1]) ? `${MONTHS[m - 1]} has the days 1 to ${DAYS_IN[m - 1]}.` : '';
  const send = async (v) => { setBusy(true); const r = await act(() => patch(`/api/admin/customers/${c.id}`, { birthday: v })); setBusy(false); if (r) { refresh(PEOPLE, LEDGER, ...(c.phone ? [pointsPath(c.phone)] : [])); onClose(); tell(v ? 'Birthday saved' : 'Birthday removed'); } };
  const pad = (n) => String(n).padStart(2, '0');
  return (
    <Sheet open={open} onClose={onClose} title="Birthday" action="Save" busy={busy} onAction={() => { setTried(true); if (!wrong) send(`${pad(m)}-${pad(day)}`); }}>
      <Txt c="soft">{nameOf(c)} can set it only once, so this is where a mistake is corrected.{gift ? ` On the day, a confirmed phone gets ${gift} points.` : ''}</Txt>
      <View style={{ gap: S.sm }}><Txt t="small" c="soft" style={{ fontWeight: '600' }}>Month</Txt><Chips options={MONTHS.map((x, i) => [i + 1, x])} value={m} onChange={setM} /></View>
      <Field label="Day" value={d} onChangeText={(t) => setD(t.replace(/\D/g, '').slice(0, 2))} keyboardType="number-pad" error={tried && wrong} style={{ maxWidth: 160 }} testID="birthday-day" />
      {c.birthday ? <Btn kind="bad" title="Remove the birthday" onPress={() => send('')} style={{ alignSelf: 'flex-start' }} /> : null}
    </Sheet>
  );
}
