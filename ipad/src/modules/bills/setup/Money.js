// The ways to pay, the biggest discount staff may give, and Fonepay with the amount in the QR.
import React, { useState } from 'react';
import { View } from 'react-native';
import { S } from '../../../core/theme';
import { useLive } from '../../../core/live';
import { useNav } from '../../../nav/context';
import { act, ask, Btn, Columns, Field, IconBtn, Pill, Row, Section, Stepper, Toggle, toast, Txt, Icons as I } from '../../../ui';
import { isCash, isFonepay, ways } from '../data';
import { edit, saveNow } from './draft';

export default function MoneySetup({ s, setup, content }) {
  const [add, setAdd] = useState('');
  const list = s.payments || []; const offered = ways(s, content);
  const put = (v) => edit(setup, 'payments', v);
  const swap = (i, n) => { const v = list.slice(); [v[i], v[i + n]] = [v[i + n], v[i]]; put(v); };
  const remove = async (m) => {
    if (isCash(m) && list.filter(isCash).length === 1 && !await ask(`Remove ${m}?`, 'No bill can then be paid in cash, and the money in the drawer will not match any more.', 'Remove it')) return;
    put(list.filter((x) => x !== m));
  };
  const more = () => { const v = add.trim(); if (!v) return; if (list.some((x) => x.toLowerCase() === v.toLowerCase())) { toast(`${v} is already in the list.`, 'bad'); return; } put([...list, v]); setAdd(''); };
  return (
    <Columns at={720} share={1.2}
      left={<Section title="Ways to pay" note="In this order when a payment is taken">
        <View>{list.map((m, i) => (
          <Row key={m} icon={isCash(m) ? I.Banknote : /card/i.test(m) ? I.CreditCard : I.QrCode} title={m} sub={offered.includes(m) ? isCash(m) ? 'Goes in the drawer' : 'Goes to the bank' : 'Switched off on the website, so not offered'} last={i === list.length - 1}
            right={<View style={{ flexDirection: 'row' }}><IconBtn icon={I.ArrowUp} label={`Move ${m} up`} disabled={!i} onPress={() => swap(i, -1)} /><IconBtn icon={I.ArrowDown} label={`Move ${m} down`} disabled={i === list.length - 1} onPress={() => swap(i, 1)} /><IconBtn icon={I.Trash2} label={`Remove ${m}`} disabled={list.length < 2} onPress={() => remove(m)} testID={`pay-del-${m}`} /></View>} />))}</View>
        {list.length < 10 ? <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: S.sm }}><Field label="Another way" value={add} onChangeText={setAdd} maxLength={30} placeholder="For example Khalti" onSubmitEditing={more} style={{ flex: 1 }} testID="pay-new" /><Btn icon={I.Plus} title="Add it" disabled={!add.trim()} onPress={more} testID="pay-add" /></View> : null}
        <Txt t="small" c="faint">A name with "cash" in it counts as money in the drawer. Everything else counts as money in the bank.</Txt>
      </Section>}
      right={<>
        <Section title="Discounts"><View style={{ flexDirection: 'row', alignItems: 'center' }}><View style={{ flex: 1 }}><Txt>Staff may give up to, %</Txt><Txt t="small" c="faint">For more they ask on your phone or for your password. Santa's wheel does not count.</Txt></View><Stepper value={Number(s.maxDiscount) || 0} min={0} max={100} label="staff discount" onChange={(v) => edit(setup, 'maxDiscount', v)} /></View></Section>
        <FonepayCard setup={setup} has={list.some(isFonepay)} />
      </>}
    />
  );
}
function FonepayCard({ setup, has }) {
  const { go } = useNav();
  const live = useLive('/api/pay/fonepay/available', 120);
  const ready = live.data && live.data.setUp;
  const on = setup.fonepayQr === true;
  return (
    <Section title="Fonepay" right={live.data ? <Pill tone={ready ? 'ok' : 'warn'} text={ready ? 'Connected' : 'Not connected'} /> : null}>
      <Toggle title="QR with the amount" note="The bill closes by itself once Fonepay confirms the money, also at the customer's door" value={on} onChange={(v) => act(() => saveNow({ fonepayQr: v }), v ? 'Switched on' : 'Switched off')} last />
      <Txt t="small" c="faint">{!has ? 'Fonepay is not one of the ways to pay, so nobody can choose it.' : on && !ready ? 'Fonepay is not connected to the website yet, so the printed QR is shown.' : 'If Fonepay does not answer, the printed QR is shown.'}</Txt>
      <Btn kind="quiet" title="Fonepay payments" onPress={() => go('money', 'fonepay')} style={{ alignSelf: 'flex-start' }} />
    </Section>
  );
}
