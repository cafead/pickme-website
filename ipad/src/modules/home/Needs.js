// What waits for her, most urgent first. A line opens the page that answers it; a discount, cash handed over and a table's call
// are answered here, with the buttons under the words so that nothing of what she decides about is cut.
import React, { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { S, useC } from '../../core/theme';
import { settle, vanish } from '../../core/motion';
import { done } from '../../core/haptic';
import { change, refresh } from '../../core/live';
import { post } from '../../core/api';
import { numOf, rs } from '../../core/format';
import { useNav } from '../../nav/context';
import { act, Badge, Bone, Btn, Empty, Field, Icons as I, Press, Section, Sheet, toast, Txt } from '../../ui';

const MONEY = ['/api/desk/duties', '/api/desk/cash', '/api/desk/handovers'];
export function Needs({ needs }) {
  const [other, setOther] = useState(null);
  const answer = (a, yes) => act(async () => {
    const r = await post(`/api/admin/approvals/${a.id}`, { ok: yes }).catch((e) => { if (e.status === 404) throw new Error('This request is too old now. Staff can ask again.'); throw e; });
    refresh('/api/desk/approvals');
    // Somebody may have answered it on another phone a moment before.
    if (r.status !== (yes ? 'approved' : 'refused')) throw new Error(`It was already ${r.status} on another phone. Nothing was changed.`);
    done();
  }, yes ? 'Approved' : 'Refused');
  const got = async (h) => { if (await act(() => post(`/api/admin/handovers/${h.id}/received`, {}), 'Received')) { done(); change(MONEY[0], (d) => ({ ...d, handover: { ...d.handover, waiting: d.handover.waiting.filter((x) => x.id !== h.id) } })); } refresh(...MONEY); };
  const seen = (c) => act(async () => { await post(`/api/desk/calls/${c.id}/done`); refresh('/api/desk/calls'); }, 'Done');
  const buttons = (x) => (x.ask ? <><Btn small kind="main" title="Approve" onPress={() => answer(x.ask, true)} testID="approve" /><Btn small title="Refuse" onPress={() => answer(x.ask, false)} testID="refuse" /></>
    : x.hand ? <><Btn small kind="main" title="Received" onPress={() => got(x.hand)} testID="received" /><Btn small title="Other amount" onPress={() => setOther(x.hand)} testID="received-other" /></>
      : x.call ? <Btn small title="Done" onPress={() => seen(x.call)} /> : null);
  const n = needs.list.length;
  return (
    <Section title="Needs you" right={<Badge n={n} />} gap={S.xs} testID="needs">
      {needs.list.map((x, i) => <Animated.View key={x.key} layout={settle} exiting={vanish}><Need x={x} last={i === n - 1}>{buttons(x)}</Need></Animated.View>)}
      {!needs.ready ? <View accessibilityLabel="Loading" style={{ gap: S.md, paddingVertical: S.sm }}><Bone h={40} /><Bone h={40} /></View>
        : !n && !needs.missing.length ? <Empty icon={I.CircleCheck} title="Nothing is waiting" text="New orders, cash to receive and low stock show here." style={{ paddingVertical: S.lg }} /> : null}
      {needs.missing.length ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.md, paddingTop: S.sm }}>
          <Txt t="small" c="warn" style={{ flex: 1 }}>Could not look at {needs.missing.join(', ')}.</Txt><Btn small title="Try again" onPress={needs.again} testID="needs-again" />
        </View>) : null}
      <OtherAmount hand={other} onClose={() => setOther(null)} />
    </Section>
  );
}
function Need({ x, last, children }) {
  const C = useC();
  const { go } = useNav();
  const Icon = I[x.icon];
  const words = (
    <View style={{ flexDirection: 'row', gap: S.md, minHeight: 44, alignItems: 'center' }}>
      <View style={{ width: 24, alignSelf: 'flex-start', paddingTop: 1 }}><Icon size={20} color={x.tone === 'gold' ? C.goldText : C[x.tone]} strokeWidth={1.9} /></View>
      <View style={{ flex: 1, gap: S.xxs }}><Txt t="strong">{x.title}</Txt>{x.sub ? <Txt t="small" c="soft" numberOfLines={x.ask ? undefined : 2}>{x.sub}</Txt> : null}</View>
      {x.to ? <I.ChevronRight size={18} color={C.faint} /> : null}
    </View>
  );
  const [part, page, params] = x.to || [];
  return (
    <View style={[{ paddingVertical: S.sm, gap: S.sm }, !last && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line }]}>
      {x.to ? <Press still onPress={() => go(part, page, { ...params, at: Date.now() })} label={`${x.title}. ${x.sub || ''}`} testID={`need-${x.key.split('-')[0]}`}>{words}</Press> : words}
      {children ? <View style={{ flexDirection: 'row', gap: S.sm, paddingLeft: 24 + S.md }}>{children}</View> : null}
    </View>
  );
}
// She counted something else than what was written: the difference goes to the log (server/cafe.js).
function OtherAmount({ hand, onClose }) {
  const [amount, setAmount] = useState(''); const [tried, setTried] = useState(false); const [busy, setBusy] = useState(false);
  useEffect(() => { setAmount(''); setTried(false); }, [hand]);
  const n = numOf(amount); const wrong = !(n >= 0 && n <= 1e7);
  const save = async () => {
    setTried(true); if (wrong) return;
    setBusy(true); const ok = await act(() => post(`/api/admin/handovers/${hand.id}/received`, { amount: n })); setBusy(false);
    if (ok) { toast(n === hand.amount ? 'Received' : 'Saved. The difference is in the log'); done(); onClose(); }
    refresh(...MONEY);
  };
  return (
    <Sheet open={Boolean(hand)} onClose={onClose} title="How much did you get?" action="Save" onAction={save} busy={busy}>
      {hand ? <><Txt c="soft">{hand.name} wrote {rs(hand.amount)}. Type the cash you really got.</Txt><Field label="Rupees you got" value={amount} onChangeText={setAmount} keyboardType="decimal-pad" autoFocus error={tried && wrong ? 'Type what you really got, 0 if nothing.' : ''} testID="other-amount" /></> : null}
    </Sheet>
  );
}
