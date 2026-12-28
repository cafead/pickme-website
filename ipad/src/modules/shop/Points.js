// The customer's points: the total, every line, and how points work.
import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { Btn, Card, Empty, Field, Icons as I, Row, Txt } from '../../ui';
import { S } from '../../core/theme';
import { adLabel, dayOf, rs } from '../../core/format';
import { post } from './client';
import { loadAccount, useShop } from './store';
import { pointsRules } from './rules';
import { Head, Notice, Page, site } from './Stage';
import { Ticks } from './parts';
import { latin } from '../orders/digits';

export default function Points({ push, back }) {
  useEffect(() => { loadAccount(); }, []);
  const { account } = useShop();
  return (
    <Page title="Pick Me points" back={back} push={push}>
      {(c) => (
        <>
          {account ? <Mine c={c} account={account} push={push} /> : <ByPhone c={c} />}
          <Head title="How points work" change={site('loyalty', 'the points and their rules')} />
          <Card><Ticks list={pointsRules(c)} /></Card>
        </>
      )}
    </Page>
  );
}
function Mine({ c, account, push }) {
  const [all, setAll] = useState(false);
  const p = account.points; const list = (p && p.history) || []; const one = Number((c.loyalty || {}).rupeesPerPoint) || 1;
  if (!p || (!p.balance && !list.length)) return account.me.phone ? <Empty icon={I.Gift} title="No points yet" text="Every order with this phone number gives points back." action="See the menu" onAction={() => push('main', { tab: 'menu' })} /> : <Empty icon={I.Phone} title="No phone number yet" text="Points are kept by phone number, so they work at the counter too." action="Add a phone number" onAction={() => push('details')} />;
  return (
    <>
      <Card style={{ gap: S.xs }}>
        <Txt t="hero">{p.balance} points</Txt><Txt c="soft">Worth {rs(p.balance * one)} off a later order.</Txt>
        {p.next && p.balance ? <Txt t="small" c="soft">{p.next.amount} of them end on {adLabel(dayOf(p.next.exp))} {dayOf(p.next.exp).slice(0, 4)}.</Txt> : null}
        {account.canSpend ? null : <Txt t="small" c="warn">Staff have to confirm this phone number once at the counter before the points can be spent.</Txt>}
      </Card>
      {list.length ? <Card>{(all ? list : list.slice(0, 8)).map((l, n, shown) => <Row key={`${l.at}${n}`} title={l.what} sub={[l.order, adLabel(dayOf(l.at)), l.note].filter(Boolean).join(', ')} value={`${l.amount > 0 ? '+' : ''}${l.amount}`} last={n === shown.length - 1} />)}{list.length > 8 && !all ? <Btn kind="quiet" title={`Show all ${list.length}`} onPress={() => setAll(true)} /> : null}</Card> : null}
    </>
  );
}
// Without an account: the points of a phone number that ordered from this iPad.
function ByPhone({ c }) {
  const s = useShop();
  const [phone, setPhone] = useState(s.profile.phone);
  const [said, setSaid] = useState(null);
  const look = async () => {
    try { const r = await post('/api/lookup', { phone: phone.trim(), device: s.device }, { always: true }); setSaid({ tone: 'ok', text: r.points ? `${r.points.balance} points, worth ${rs(r.points.balance * (Number((c.loyalty || {}).rupeesPerPoint) || 1))}.` : 'No points to show for this number here. Customers see them after an order from their own phone, or with an account.' }); } catch (e) { setSaid({ tone: 'bad', text: e.message }); }
  };
  return (
    <Card style={{ gap: S.md }}>
      <Txt c="soft">{(c.loyalty || {}).text}</Txt>
      <Field label="Phone number of the orders" value={phone} onChangeText={(t) => setPhone(latin(t))} keyboardType="phone-pad" maxLength={20} placeholder="98XXXXXXXX" />
      <Btn title="Check the points" onPress={look} testID="points-look" />
      {said ? <Notice {...said} /> : null}
    </Card>
  );
}
