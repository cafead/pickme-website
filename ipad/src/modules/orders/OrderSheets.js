// The short jobs on one order: cancel with a reason, send the tracking link, put it on another step.
import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { S, useC } from '../../core/theme';
import { get, patch, post } from '../../core/api';
import { shareText, whatsapp } from '../../core/out';
import { rs } from '../../core/format';
import { act, Btn, Chips, Empty, Field, Bones, Row, Sheet, toast, Txt, Icons as I } from '../../ui';
import { doIt, isOpen, seen, STEP, who } from './data';

const url = (o, what) => `/api/desk/orders/${encodeURIComponent(o.id)}${what ? `/${what}` : ''}`;
const WHY = [['noanswer', 'Customer did not answer'], ['asked', 'Customer asked'], ['nostock', 'Item not available'], ['other', 'Another reason']];
export function CancelSheet({ o, open, onClose }) {
  const [why, setWhy] = useState(''); const [note, setNote] = useState(''); const [bad, setBad] = useState('');
  useEffect(() => { if (open) { setWhy(''); setNote(''); setBad(''); } }, [open]);
  // Somebody else cancelled or finished it meanwhile: there is nothing left to cancel.
  useEffect(() => { if (open && !isOpen(o)) onClose(); }, [open, o.status]); // eslint-disable-line react-hooks/exhaustive-deps
  const save = async () => {
    if (why === 'other' && !note.trim()) { setBad('Write the reason. The customer reads it.'); return; }
    if (await doIt(() => post(url(o, 'cancel') + seen(o, 2), { reason: why, note: note.trim() }), 'Order cancelled') !== null) onClose();
  };
  return (
    <Sheet open={open} onClose={onClose} title={`Cancel ${o.id}?`}>
      <Txt t="body">{who(o)}, {rs(o.total)}. The customer sees the reason on the order page.</Txt>
      {o.paid ? <Txt t="body" c="bad">It is already paid. After this the app reminds you to give {rs(o.total)} back.</Txt> : null}
      <Txt t="small" c="soft" style={{ fontWeight: '600', marginBottom: -S.sm }}>Why?</Txt>
      <Chips options={WHY} value={why} onChange={(v) => { setWhy(v); setBad(''); }} />
      {why === 'other' ? <Field label="The reason" value={note} onChangeText={(t) => { setNote(t); setBad(''); }} maxLength={120} autoFocus error={bad} testID="cancel-note" /> : null}
      <Btn kind="bad" icon={I.CircleX} title="Cancel the order" disabled={!why} onPress={save} testID="cancel-yes" style={{ alignSelf: 'flex-start' }} />
      <Txt t="small" c="soft">A cancelled order cannot be opened again by the customer. If the food is not made yet, counted items go back into stock.</Txt>
    </Sheet>
  );
}
// The customer follows the order in any browser with this link: its steps, the rider, a chat.
export function ShareSheet({ id, first: fresh, onClose }) {
  const C = useC();
  const [d, setD] = useState(null); const [bad, setBad] = useState('');
  const load = () => { setBad(''); get(`/api/desk/orders/${encodeURIComponent(id)}/link`).then(setD).catch((e) => setBad(e.message)); };
  useEffect(() => { setD(null); if (id) load(); }, [id]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <Sheet open={Boolean(id)} onClose={onClose} title="Tracking link">
      {fresh ? <View style={{ flexDirection: 'row', gap: S.sm, alignItems: 'center' }}><I.CircleCheck size={20} color={C.ok} /><Txt t="strong">{id} is sent to the rider</Txt></View> : null}
      <Txt t="body">Send this to the customer{d && d.phone ? `, ${d.phone}` : ''}. It shows the steps of the order and the rider coming, on any phone.</Txt>
      {bad ? <Empty icon={I.TriangleAlert} title="The link could not be made" text={bad} action="Try again" onAction={load} /> : !d ? <Bones rows={2} /> : (
        <>
          <Txt t="small" c="soft" selectable>{d.link}</Txt>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.md }}>
            {d.phone ? <Btn kind="main" icon={I.MessageCircle} title="WhatsApp" label={`WhatsApp to ${d.phone}`} onPress={() => act(() => whatsapp(d.phone, d.text))} testID="link-whatsapp" /> : null}
            <Btn icon={I.Share} title="Another app" onPress={() => act(() => shareText(d.text))} />
            <Btn icon={I.Copy} title="Copy" onPress={async () => { await Clipboard.setStringAsync(d.text); toast('Copied. Paste it in any app'); }} testID="link-copy" />
          </View>
        </>)}
    </Sheet>
  );
}
// For a wrong tap: any step can be chosen again.
export function StatusSheet({ o, open, onClose, onCancel }) {
  const C = useC();
  const pick = async (k) => { if (k === 'cancelled') { onClose(); onCancel(); return; } if (await doIt(() => patch(url(o), { status: k, from: o.status }), `Now: ${STEP[k][0]}`) !== null) onClose(); };
  const keys = Object.keys(STEP);
  return (
    <Sheet open={open} onClose={onClose} title="Put it on another step">
      <Txt t="small" c="soft">Use this after a wrong tap. The customer sees the step you choose.</Txt>
      <View>{keys.map((k, i) => <Row key={k} title={STEP[k][0]} sub={k === o.status ? 'It is here now' : undefined} right={k === o.status ? <I.Check size={18} color={C.ok} /> : null} onPress={k === o.status ? undefined : () => pick(k)} last={i === keys.length - 1} testID={`status-${k}`} />)}</View>
    </Sheet>
  );
}
