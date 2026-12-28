// The Me page: who is signed in here as a customer, and the rows in the order the owner set.
import React from 'react';
import { View } from 'react-native';
import { Btn, Card, Icons as I, Pic, Row, Txt, ask } from '../../ui';
import { S, useC } from '../../core/theme';
import { rs } from '../../core/format';
import { signOut, useShop } from './store';
import { faqOf, meRows } from './rules';
import { Notice, site } from './Stage';

const ICON = { orders: I.Receipt, points: I.Gift, addresses: I.MapPin, refer: I.UserPlus, help: I.MessageCircle, faq: I.Info, security: I.Lock, settings: I.Settings, privacy: I.FileText };
export default function Me({ c, push, setTab }) {
  const C = useC();
  const { account, cfg } = useShop();
  const me = account && account.me; const p = account && account.points;
  const L = c.loyalty || {}; const R = c.referral || {};
  const sub = { points: me && p ? `${p.balance} points, ${rs(p.balance * (Number(L.rupeesPerPoint) || 1))} off` : me ? 'See them and how they work' : 'Check them by phone number', refer: `Friends get ${rs(R.welcome || 100)} off, you get points`, security: 'Password, phone and deleting the account', help: 'The cafe usually replies in a few minutes' };
  const hidden = { points: cfg && !cfg.points, refer: R.on === false, faq: !faqOf(c).length };
  const rows = meRows(c, Boolean(me)).filter((r) => !hidden[r.id]);
  const out = async () => { if (await ask('Sign this customer out?', 'You stay signed in to Pick Me Owner. The basket and the orders made here stay on this iPad.', 'Sign out', { no: 'Stay' })) signOut(); };
  return (
    <>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}><Txt t="figure" accessibilityRole="header" style={{ flex: 1 }}>Me</Txt>{site('appmenu', 'the order and names of these rows')}</View>
      {me ? (
        <Card onPress={() => push('details')} label={`My details, ${me.name || ''}`} style={{ flexDirection: 'row', alignItems: 'center', gap: S.md }}>
          {me.photo ? <Pic uri={me.photo} size={64} round /> : <I.User size={40} color={C.goldText} />}
          <View style={{ flex: 1 }}><Txt t="head" numberOfLines={1}>{me.name || me.username || 'My account'}</Txt><Txt t="small" c="soft">{me.phone || me.email || 'Add a phone number'}</Txt></View>
          <I.ChevronRight size={18} color={C.faint} />
        </Card>
      ) : (
        <Card style={{ gap: S.md }}>
          <Txt t="strong">Not signed in as a customer</Txt>
          <Txt t="small" c="soft">An account keeps points, addresses and orders on every phone. Ordering works without one.</Txt>
          <View style={{ flexDirection: 'row', gap: S.sm }}><Btn kind="main" title="Sign in" onPress={() => push('signin')} testID="me-signin" /><Btn title="Create an account" onPress={() => push('signin', { mode: 'new' })} testID="me-new" /></View>
        </Card>
      )}
      <Card pad={S.md}>{rows.map((r, n) => <Row key={r.id} icon={ICON[r.id]} title={r.label} sub={sub[r.id]} last={n === rows.length - 1} onPress={() => (r.id === 'orders' ? setTab('orders') : push(r.id))} testID={`me-${r.id}`} />)}</Card>
      {me ? <Btn kind="quiet" icon={I.LogOut} title="Sign this customer out" onPress={out} testID="me-out" /> : null}
      <Notice text="This is the customer's sign-in. It is kept apart from yours: signing in or out here never changes who you are in Pick Me Owner." />
    </>
  );
}
