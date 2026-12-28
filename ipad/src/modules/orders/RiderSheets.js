// The short jobs about a rider: what he said on the phone, who takes the order, and how it was paid at the door.
import React, { useEffect, useState } from 'react';
import { S } from '../../core/theme';
import { post } from '../../core/api';
import { useContent } from '../../core/content';
import { plural, rs } from '../../core/format';
import { Chips, Empty, Load, Row, Sheet, Txt, Icons as I } from '../../ui';
import { useNav } from '../../nav/context';
import { arrivesAt, doIt, first, online, PAY, QUICK, useRiders } from './data';
import { Minutes } from './bits';

const url = (o, what) => `/api/desk/orders/${encodeURIComponent(o.id)}/${what}`;
export function PhoneSheet({ o, onClose }) {
  const [come, setCome] = useState(null); const [food, setFood] = useState(15);
  const id = o && o.id;
  useEffect(() => { if (o) { setCome(null); setFood((o.prep && o.prep.min) || 15); } }, [id]); // eslint-disable-line react-hooks/exhaustive-deps
  const save = async () => { if (await doIt(() => post(url(o, 'rider-phone'), { riderMin: come, readyMin: food }), 'Written down') !== null) onClose(); };
  return (
    <Sheet open={Boolean(o)} onClose={onClose} title="He told me on the phone" action="Save" actionOff={come === null || !food} onAction={save}>
      {o ? <>
        <Minutes label={`${first(o.driver && o.driver.name)} reaches the cafe in`} options={[0, 5, 10, 15, 20]} zero="He is here" min={0} max={180} value={come} onChange={setCome} />
        <Minutes label="The food is ready in" options={QUICK.includes(food) || food === null ? QUICK : [...QUICK, food].sort((a, b) => a - b)} value={food} onChange={setFood} />
        <Txt t="small" c="soft">{o.status === 'pending' ? 'This also receives the order. ' : ''}Your name is written with it.</Txt>
      </> : null}
    </Sheet>
  );
}
export function GiveSheet({ o, open, onClose }) {
  const riders = useRiders(); const { go } = useNav();
  const give = async (r) => { if (await doIt(() => post(url(o, 'driver'), { driverId: r ? r.id : '' }), r ? `Given to ${r.name}` : 'Taken back from the rider') !== null) onClose(); };
  return (
    <Sheet open={open} onClose={onClose} title="Which rider takes it?">
      <Load of={riders} rows={2} empty={(d) => (d.length ? null : <Empty icon={I.Bike} title="No rider login yet" text="Add a login for a delivery rider under Team." action="Open Team" onAction={() => { onClose(); go('team'); }} />)}>{(list) => (
        <>
          {list.map((r) => { const his = o.driver && o.driver.id === r.id; return <Row key={r.id} icon={I.Bike} tone={his ? 'ok' : undefined} title={r.name} sub={his ? 'Has this order now' : [r.online ? 'His phone is on' : 'His phone is not sharing now', r.busy ? `${plural(r.busy, 'order')} on hand` : 'free'].join(', ')} onPress={his ? undefined : () => give(r)} testID={`give-${r.id}`} />; })}
          {o.driver ? <Row icon={I.Undo2} tone="bad" title={`Take it back from ${first(o.driver.name)}`} sub="No rider has it then" last onPress={() => give(null)} testID="take-back" /> : null}
        </>)}</Load>
    </Sheet>
  );
}
// The owner closes a delivery for the rider (his phone is dead, he told her): how did the customer pay?
export function DeliveredSheet({ o, open, onClose }) {
  const web = useContent(); const settled = o.paid || online(o);
  const [how, setHow] = useState('cash');
  const p = (web.data && web.data.payment) || {};
  const save = async () => { if (await doIt(() => post(`/api/driver/orders/${encodeURIComponent(o.id)}/step`, { step: 'delivered', ...(settled ? {} : { method: how }) }), 'Delivered') !== null) onClose(); };
  return (
    <Sheet open={open} onClose={onClose} title="It is delivered" action="Save" onAction={save}>
      <Txt t="body">Use this when {first(o.driver && o.driver.name)} told you, or his phone does not work. The customer sees that the order is delivered.</Txt>
      {settled ? <Txt t="strong" c="ok">{o.paid ? 'It is already paid.' : `Paid online with ${PAY[o.payment.method]}.`}</Txt> : (
        <>
          <Txt t="small" c="soft" style={{ fontWeight: '600', marginBottom: -S.sm }}>How did the customer pay {rs(o.total)}?</Txt>
          <Chips value={how} onChange={setHow} options={[['cash', 'Cash, with the rider'], ...['fonepay', 'esewa'].filter((k) => p[k] && p[k].enabled !== false).map((k) => [k, `${PAY[k]} QR`])]} />
        </>)}
    </Sheet>
  );
}
