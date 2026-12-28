// One supply as a page of its own. A notice may lead here with the id of a thing that was asked for (not on the list).
import React from 'react';
import { useNav } from '../../nav/context';
import { Empty, Load, Screen } from '../../ui';
import { useSupplies } from './data';
import { ItemPanel } from './ItemPanel';

export default function Item({ params, back }) {
  const live = useSupplies();
  const { go } = useNav();
  const need = live.data && live.data.needs.find((n) => n.id === params.id);
  const item = live.data && live.data.items.find((i) => i.id === (need ? need.itemId : params.id));
  return (
    <Screen title={item ? item.name : need ? need.text : 'Supplies'} note={item ? item.group : undefined} back={back} live={live} narrow testID="stock-item">
      <Load of={live}>{(d) => (item ? <ItemPanel id={item.id} data={d} onGone={back} />
        : <Empty title={need ? 'This is on the shopping list' : 'This is no longer on the list'} text={need ? 'It was asked for by its name, it is not one of your supplies.' : 'Somebody removed it, or it was added again under another name.'} action="Open the shopping list" onAction={() => go('stock', 'shopping')} />)}</Load>
    </Screen>
  );
}
