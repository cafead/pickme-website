import React, { useState } from 'react';
import { Screen, Seg } from '../../ui';
import { comingBirthdays, FRIENDS, LEDGER, usePeople } from './data';
import { useLive } from '../../core/live';
import { plural } from '../../core/format';
import People from './People';
import Points from './Points';
import Birthdays from './Birthdays';
import Referrals from './Referrals';

// The part opens on the people; points, birthdays and referrals are one tap beside them.
export default function Customers({ params, push }) {
  const [tab, setTab] = useState(params.tab || 'people');
  const live = usePeople();
  const ledger = useLive(tab === 'points' ? LEDGER : null, 60); const friends = useLive(tab === 'referrals' ? FRIENDS : null, 60);
  const soon = live.data ? comingBirthdays(live.data.customers, 6).length : 0;
  const lives = [live, tab === 'points' && ledger, tab === 'referrals' && friends].filter(Boolean);
  const note = live.data ? `${plural(live.data.customers.length, 'account')}, ${plural(live.data.guests.length, 'more phone')} with points` : ' ';
  const head = <Seg value={tab} onChange={setTab} options={[['people', 'People'], ['points', 'Points'], ['birthdays', 'Birthdays', soon], ['referrals', 'Referrals']]} />;
  const open = (c) => push('customer', c.guest ? { phone: c.phone } : { id: c.id });
  if (tab === 'people') return <Screen title="Customers and points" note={note} live={lives} scroll={false} head={head}><People live={live} open={open} /></Screen>;
  return (
    <Screen title="Customers and points" note={note} live={lives} head={head}>
      {tab === 'points' ? <Points people={live} ledger={ledger} open={open} /> : tab === 'birthdays' ? <Birthdays live={live} open={open} /> : <Referrals live={friends} open={open} />}
    </Screen>
  );
}
