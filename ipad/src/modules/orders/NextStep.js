// Where the order stands and the one thing to do next. One gold button: receive, start, ready, ride, done.
import React, { useState } from 'react';
import { View } from 'react-native';
import { S } from '../../core/theme';
import { patch, post } from '../../core/api';
import { tick } from '../../core/haptic';
import { useSession } from '../../core/session';
import { rs } from '../../core/format';
import { useNav } from '../../nav/context';
import { Btn, Card, Sheet, Txt, Icons as I } from '../../ui';
import { byName, canStart, doIt, first, dueText, holdHint, isLater, isOpen, oneStep, planLine, QUICK, riding, seen, STEP } from './data';
import { Minutes } from './bits';
import { Steps } from './OrderRow';

const url = (o, what) => `/api/desk/orders/${encodeURIComponent(o.id)}${what ? `/${what}` : ''}`;
export const setStatus = (o, status, text) => oneStep(() => { tick(); return doIt(() => patch(url(o), { status, from: o.status }), text); });

export function NextStep({ o, ride, onDelivered }) {
  const { second } = useSession();
  const [min, setMin] = useState(15);
  const [later, setLater] = useState(false); const [money, setMoney] = useState(false); const { go } = useNav();
  if (!isOpen(o)) return null;
  const plan = planLine(o, ride); const stage = o.delivery && o.delivery.stage && o.delivery.stage.text;
  const [word, tone, n] = STEP[o.status]; const hold = o.status === 'pending' ? holdHint(o, min) : '';
  const cook = { acknowledged: ['Start preparing', I.ChefHat, 'preparing', 'Being prepared'], preparing: ['Mark as ready', I.Check, 'ready', 'Marked ready'] }[o.status];
  const finish = () => setStatus(o, 'done', 'Order finished');
  return (
    <Card style={{ gap: S.md }} testID="next-step">
      <Steps n={n} tone={tone} h={7} />
      <View style={{ gap: S.xxs }}>
        <Txt t="head">{riding(o) ? 'On the way' : word === 'New' ? 'New, not received yet' : word}</Txt>
        {plan ? <Txt t="body" c={plan[1]}>{plan[0]}</Txt> : null}
        {stage ? <Txt t="small" c="soft">The customer sees: {stage}</Txt> : null}
        {o.ack ? <Txt t="small" c="soft">Received by {byName(o.ack.by, o.ack.name, second)}</Txt> : null}
      </View>
      {o.status === 'pending' ? (
        <>
          {o.hush ? <Txt t="small" c="blue">The cafe phone has this order first. The other phones ring if it is not received in time.</Txt> : null}
          <Minutes label={isLater(o) ? 'How long does it take to make?' : 'Ready in how many minutes?'} options={QUICK} value={min} onChange={setMin} />
          {isLater(o) ? <Txt t="small" c="soft">Wanted for {dueText(o.schedule)}. The cafe phones ring when it is time to start.</Txt> : null}
          {hold ? <Txt t="small" c="warn" style={{ fontWeight: '600' }}>{hold}</Txt> : null}
          <Btn kind="main" icon={I.Check} disabled={!min} title={isLater(o) ? 'Receive the order' : min ? `Receive, ready in ${min} min` : 'Receive the order'} onPress={() => oneStep(() => doIt(() => post(url(o, 'accept'), { readyMin: min }), isLater(o) ? 'Received' : 'Received. The kitchen can start'))} testID="receive" />
        </>
      ) : (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.md }}>
          {riding(o) ? <Btn kind="main" icon={I.Check} title="It is delivered" onPress={onDelivered} testID="delivered" />
            : cook ? <Btn kind="main" icon={cook[1]} title={cook[0]} onPress={() => setStatus(o, cook[2], cook[3])} testID="next" />
              : canStart(o) ? <StartRide o={o} main />
                : o.type === 'delivery' && !o.driver ? null : <Btn kind="main" icon={I.Check} title={o.type === 'delivery' ? 'Mark as done' : 'Given to the customer'} onPress={() => (o.paid ? finish() : setMoney(true))} testID="next" />}
          {cook && canStart(o) ? <StartRide o={o} /> : null}
          {riding(o) ? null : <Btn icon={I.Timer} title="New ready time" onPress={() => setLater(true)} testID="new-time" />}
        </View>
      )}
      <NewTime o={o} open={later} onClose={() => setLater(false)} />
      <Sheet open={money} onClose={() => setMoney(false)} title={`${rs(o.total)} is not paid yet`}>
        <Txt c="soft">Take the payment first, and then press {o.type === 'delivery' ? 'Mark as done' : 'Given to the customer'}. If it is paid later, the order stays in Orders under "Finished, but money is left to settle".</Txt>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.md }}>
          <Btn kind="main" icon={I.Banknote} title="Take the payment" onPress={() => { setMoney(false); go('billing', 'order', { id: o.id, at: Date.now() }); }} testID="money-take" />
          <Btn title="It is paid later" onPress={() => { setMoney(false); finish(); }} testID="money-later" />
        </View>
      </Sheet>
    </Card>
  );
}
function StartRide({ o, main }) {
  const name = first(o.driver.name);
  return <Btn kind={main ? 'main' : 'plain'} icon={I.Bike} title={`${name} leaves with it now`} label={`Start the ride for ${name}, he is leaving the cafe with the order`} onPress={() => oneStep(() => doIt(() => post(url(o, 'start-ride') + seen(o)), `Ride started. The customer sees ${name} on the way`))} testID="start-ride" />;
}
function NewTime({ o, open, onClose }) {
  const [min, setMin] = useState(10);
  return (
    <Sheet open={open} onClose={onClose} title="New ready time" action="Save" actionOff={!min} onAction={async () => { if (await doIt(() => post(url(o, 'time') + seen(o, 1), { readyMin: min }), 'New time saved. The customer sees it') !== null) onClose(); }}>
      <Minutes label="From now, it is ready in" options={QUICK} value={min} onChange={setMin} />
      <Txt t="small" c="soft">The customer and the rider see the new time.</Txt>
    </Sheet>
  );
}
