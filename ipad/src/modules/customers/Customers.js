import React, { useEffect, useState } from 'react';
import { Btn, Icons as I, Screen, Seg } from '../../ui';
import { comingBirthdays, FRIENDS, LEDGER, usePeople } from './data';
import { useLive } from '../../core/live';
import { plural } from '../../core/format';
import People from './People';
import Points, { LookUp } from './Points';
import Birthdays from './Birthdays';
import Referrals from './Referrals';

// The part opens on the people; points, birthdays and referrals are one tap beside them.
export default function Customers({ params, push }) {
  const [tab, setTab] = useState(params.tab || 'people'); const [look, setLook] = useState(false);
  useEffect(() => { if (params.tab) setTab(params.tab); }, [params]); // opened on one tab from another part
  const live = usePeople();
  const ledger = useLive(tab === 'points' ? LEDGER : null, 60); const friends = useLive(tab === 'referrals' ? FRIENDS : null, 60);
  const soon = live.data ? comingBirthdays(live.data.customers, 6).length : 0;
  const lives = [live, tab === 'points' && ledger, tab === 'referrals' && friends].filter(Boolean);
  const note = live.data ? `${plural(live.data.customers.length, 'account')}, ${plural(live.data.guests.length, 'more phone')} with points` : ' ';
  const head = <Seg value={tab} onChange={setTab} options={[['people', 'People'], ['points', 'Points'], ['birthdays', 'Birthdays', soon], ['referrals', 'Referrals']]} />;
  const open = (c) => push('customer', c.guest ? { phone: c.phone } : { id: c.id });
  const found = (phone) => { setLook(false); open((live.data && live.data.customers.find((c) => c.phone === phone)) || { guest: true, phone }); };
  const page = { title: 'Customers and points', note, live: lives, head, actions: <Btn kind="main" icon={I.Phone} title="Look up a phone" onPress={() => setLook(true)} testID="lookup-open" /> };
  const sheet = <LookUp open={look} onClose={() => setLook(false)} onFound={found} />;
  if (tab === 'people') return <Screen {...page} scroll={false}><People live={live} open={open} />{sheet}</Screen>;
  return (
    <Screen {...page}>
      {sheet}
      {tab === 'points' ? <Points people={live} ledger={ledger} open={open} /> : tab === 'birthdays' ? <Birthdays live={live} open={open} /> : <Referrals live={friends} open={open} />}
    </Screen>
  );
}
