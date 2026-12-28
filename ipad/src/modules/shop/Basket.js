// What is in the customer's order so far.
import React from 'react';
import { View } from 'react-native';
import { Btn, Card, Empty, Icons as I, Stepper, Txt, ask } from '../../ui';
import { S } from '../../core/theme';
import { rs } from '../../core/format';
import { lineSum } from './logic';
import { clearCart, setQty, useShop } from './store';
import { feeRule } from './sums';
import { Page } from './Stage';
import { Photo } from './parts';
import { Upsell } from './Item';

export default function Basket({ push, back }) {
  const { cart } = useShop();
  const empty = async () => { if (await ask('Empty the basket?', 'All the items leave this order.', 'Empty it')) clearCart(); };
  return (
    <Page title="Your order" back={back} push={push}
      foot={cart.length ? <Btn kind="main" title={`Go to checkout, ${rs(lineSum(cart))}`} icon={I.ArrowRight} onPress={() => push('checkout')} testID="to-checkout" /> : null}>
      {(c) => (!cart.length ? <Empty icon={I.ShoppingBasket} title="Nothing in the order yet" text="Items you add from the menu wait here." action="See the menu" onAction={() => push('main', { tab: 'menu' })} /> : (
        <>
          <Card>{cart.map((l, n) => <Item key={l.uid} l={l} last={n === cart.length - 1} />)}</Card>
          {c.deliveryOff ? null : <Txt t="small" c="soft">Delivery inside Hetauda adds {feeRule(c)}.</Txt>}
          <Upsell c={c} push={push} />
          <Btn kind="quiet" icon={I.Trash2} title="Empty the basket" onPress={empty} />
        </>
      ))}
    </Page>
  );
}
function Item({ l, last }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.md, paddingBottom: last ? 0 : S.lg }}>
      <Photo uri={l.image} px={160} style={{ width: 56, height: 56, borderRadius: 28 }} />
      <View style={{ flex: 1 }}>
        <Txt t="strong">{l.name}{l.label ? ` (${l.label})` : ''}</Txt>
        {(l.extraNames || []).length ? <Txt t="small" c="soft">With {l.extraNames.join(', ')}</Txt> : null}
        <Txt t="small" c="goldText">{rs(l.price * l.qty)}</Txt>
      </View>
      <Stepper value={l.qty} min={0} max={50} label={l.name} onChange={(v) => setQty(l.uid, v)} />
    </View>
  );
}
