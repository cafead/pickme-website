// A customer's own code for friends, who came with it, and a code from a friend until the first order.
import React, { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { Bones, Btn, Card, Empty, Field, Icons as I, Row, Txt, act } from '../../ui';
import { S } from '../../core/theme';
import { adLabel, dayOf, rs } from '../../core/format';
import { shareText } from '../../core/out';
import { ask, post } from './client';
import { loadAccount, useShop } from './store';
import { Head, Notice, Page, site } from './Stage';

export default function Refer({ push, back }) {
  const { account } = useShop();
  const [r, setR] = useState(null);
  const [code, setCode] = useState('');
  const [err, setErr] = useState('');
  const load = useCallback(() => ask('/api/account/referral').then(setR).catch((e) => setErr(e.message)), []);
  useEffect(() => { if (account) load(); }, [account, load]);
  const said = (f) => ({ waiting: 'Waiting for the first order', paid: `${r.reward} points given`, capped: 'No points, the most is reached', owed: 'Needs a phone number to get the points', taken: 'Points taken back' }[f.status] || f.status);
  const use = async () => { setErr(''); try { await post('/api/account/referral', { code: code.trim() }); setCode(''); await load(); loadAccount(); } catch (e) { setErr(e.message); } };
  const inside = (c) => {
    if (!account) return <Empty icon={I.UserPlus} title="Sign in to get a code" text="Every account has its own code for friends." action="Sign in" onAction={() => push('signin')} />;
    if (!r) return err ? <Empty icon={I.TriangleAlert} title="This could not be read" text={err} action="Try again" onAction={() => { setErr(''); load(); }} /> : <Bones rows={4} />;
    return (
      <>
        <Head title={(c.referral || {}).title || 'Refer friends'} text={(c.referral || {}).text} change={site('referral', 'the referral text and amounts')} />
        <Card style={{ gap: S.md }}>
          <Txt t="hero" selectable>{r.code}</Txt>
          <View style={{ flexDirection: 'row', gap: S.sm }}><Btn kind="main" icon={I.Share} title="Share the link" onPress={() => act(() => shareText(`Use my code ${r.code} at Pick Me Cafe`, r.link))} /><Btn icon={I.Copy} title="Copy the code" onPress={() => act(() => Clipboard.setStringAsync(r.code), 'Copied')} /></View>
          <Txt t="small" c="soft">{r.friendsLeft > 0 ? `${r.friendsLeft} more ${r.friendsLeft === 1 ? 'friend' : 'friends'} can bring points, ${r.left} points left to earn.` : 'The most points from friends are reached.'}</Txt>
          {r.referredBy ? <Txt t="small" c="soft">Came with the code of {r.referredBy.name.replace(/\.$/, '')}. {rs(r.welcome)} {r.referredBy.welcome === 'used' ? 'came' : 'comes'} off the first order.</Txt> : null}
        </Card>
        {r.canEnter ? <Card style={{ gap: S.md }}><Field label="Has a friend given you a code?" value={code} onChangeText={(v) => setCode(v.toUpperCase())} autoCapitalize="characters" maxLength={12} hint="It can be added until the first order." testID="ref-code" /><Btn title="Use the code" disabled={!code.trim()} onPress={use} testID="ref-use" /></Card> : null}
        {err ? <Notice tone="bad" text={err} /> : null}
        <Head title="Friends who came" />
        {r.friends.length ? <Card>{r.friends.map((f, n) => <Row key={n} icon={I.User} title={f.name} sub={adLabel(dayOf(f.at))} value={said(f)} last={n === r.friends.length - 1} />)}</Card> : <Txt c="soft">Nobody yet.</Txt>}
      </>
    );
  };
  return <Page title="Refer friends" back={back} push={push}>{inside}</Page>;
}
