// go('billing', 'order', { id }) from anywhere: the bill of a website or app order. An order that has its bill already shows
// that one; { print: true } makes the bill and opens the print window at once.
import React, { useEffect, useState } from 'react';
import { Bones, Empty, Icons as I, Screen } from '../../ui';
import { fromOrder } from './rules';
import { open } from './store';
import { billFirst, leave, loadOrders, oneBill } from './actions';
import { ChoiceHost } from './Choice';

export default function Order({ params, back, navigation }) {
  const [why, setWhy] = useState('');
  const [lost, setLost] = useState(false); // it could not be asked, which is not the same as no bill
  const [turn, setTurn] = useState(0);
  useEffect(() => {
    let on = true;
    (async () => {
      setWhy(''); setLost(false);
      try {
        const o = (await loadOrders()).find((v) => v.id === params.id);
        if (!on) return;
        if (!o) { setWhy('This order is not in the list any more.'); return; }
        if (o.billNo) { const b = await oneBill(o.billNo); if (on) navigation.replace('receipt', { id: b.id, bill: b, copy: true, print: params.print }); return; }
        if (o.status === 'cancelled') { setWhy('This order was cancelled, so there is no bill to make.'); return; }
        if (!(await leave({ next: true }))) { if (on) back(); return; }
        open(fromOrder(o));
        if (params.print) { const b = await billFirst([], o); if (on && b && b.id) { navigation.replace('receipt', { id: b.id, bill: b, print: true }); return; } }
        if (on) navigation.replace('till');
      } catch (e) { if (on) { setWhy(e.message); setLost(true); } }
    })();
    return () => { on = false; };
  }, [params.id, params.print, turn, navigation, back]);
  return <Screen title={`Order ${params.id || ''}`} back={back}>{why ? <Empty icon={I.Receipt} title={lost ? 'This order could not be opened' : 'No bill for this order'} text={why} action="Try again" onAction={() => setTurn((t) => t + 1)} /> : <Bones rows={6} />}<ChoiceHost /></Screen>;
}
