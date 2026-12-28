import React, { useEffect, useState } from 'react';
import { useLive } from '../../core/live';
import { useContent } from '../../core/content';
import { Btn, Icons as I, Screen, Seg } from '../../ui';
import { ASKS, OFFERS, SPIN } from './data';
import List from './List';
import Wheel from './Wheel';
import Reviews from './Reviews';

export default function Offers({ params, push }) {
  const [tab, setTab] = useState(params.tab || 'offers');
  useEffect(() => { if (params.tab) setTab(params.tab); }, [params]); // opened on one tab from another part
  const offers = useLive(tab === 'offers' ? OFFERS : null, 60); const wheel = useLive(SPIN, 60); const asks = useLive(tab === 'reviews' ? ASKS : null, 120); const content = useContent();
  const owed = wheel.data ? wheel.data.rows.filter((r) => r.owed && !r.reversed).length : 0;
  const live = { offers: [offers, content], wheel: [wheel], reviews: [asks, content] }[tab];
  return (
    <Screen title="Offers and wheel" note="Messages to phones, Santa's wheel and Google reviews" live={live}
      actions={tab === 'offers' ? <Btn kind="main" icon={I.Megaphone} title="Write an offer" onPress={() => push('compose')} testID="offer-new" /> : null}
      head={<Seg value={tab} onChange={setTab} options={[['offers', 'Offers'], ['wheel', 'Santa\'s wheel', owed], ['reviews', 'Google reviews']]} />}>
      {tab === 'offers' ? <List live={offers} content={content} push={push} /> : tab === 'wheel' ? <Wheel live={wheel} /> : <Reviews live={asks} content={content} />}
    </Screen>
  );
}
