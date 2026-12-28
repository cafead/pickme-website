// Bookings and guests: the booked tables, what is coming, the reviews, the guest photos and the messages of the website.
import React, { useEffect, useState } from 'react';
import { ScrollView } from 'react-native';
import { S } from '../../core/theme';
import { hourNow, plural, today } from '../../core/format';
import { useLive } from '../../core/live';
import { useNav } from '../../nav/context';
import { Btn, IconBtn, Screen, Seg, Icons as I } from '../../ui';
import { COMING, isOpen, people, sumUp, useBookings, useMessages, useReviews, useWaiting } from './data';
import Tables from './Tables';
import ComingUp from './ComingUp';
import Reviews from './Reviews';
import Albums from './Albums';
import Messages from './Messages';
import Deleted from './Deleted';
import NewBooking from './NewBooking';

export default function Bookings({ params, push }) {
  const { width } = useNav();
  const [tab, setTab] = useState(params.tab || 'tables');
  const [view, setView] = useState('day');
  const [day, setDay] = useState(params.day || today());
  const [sel, setSel] = useState('');
  const [form, setForm] = useState(null); // a new booking
  const [adding, setAdding] = useState(''); // 'review' | 'album'
  const [bin, setBin] = useState(false);
  const bookings = useBookings(); const reviews = useReviews(); const messages = useMessages(); const coming = useLive(COMING, 60);
  const n = useWaiting();
  // Another part may open a tab here: go('bookings', 'main', { tab: 'messages' }) or { add: true }.
  useEffect(() => { if (params.tab) setTab(params.tab); if (params.day) setDay(params.day); if (params.add) { setTab('tables'); setForm({ day: '' }); } }, [params]);
  const now = (bookings.data || []).filter((b) => b.date === today() && isOpen(b));
  const here = now.filter((b) => b.status === 'seated');
  const note = !bookings.data ? (bookings.error ? '' : 'Getting the latest from the cafe') : [now.length ? `Today: ${sumUp(now)}${here.length ? `, ${plural(people(here), 'guest')} here now` : ''}` : hourNow() < 20 ? 'No tables booked for today' : 'No more tables today', n.bookings ? `${plural(n.bookings, 'booking')} to confirm` : ''].filter(Boolean).join('. ');
  // [words, icon, what it does, the short word for a narrow window]
  const main = { tables: ['Add a booking', I.CalendarPlus, () => setForm({ day: day >= today() ? day : '' }), 'Book'], coming: ['Add a booking', I.CalendarPlus, () => setForm({ day: '' }), 'Book'], reviews: ['Add a review', I.Plus, () => setAdding('review'), 'Add'], photos: ['New album', I.Camera, () => setAdding('album'), 'New'] }[tab];
  return (
    <Screen title="Bookings and guests" note={note} live={[bookings, reviews, messages, coming]} testID="bookings"
      actions={<><IconBtn icon={I.Archive} label="Deleted bookings, reviews and messages" onPress={() => setBin(true)} testID="bk-bin" />{main ? <Btn kind="main" icon={main[1]} title={width < 700 ? main[3] : main[0]} label={main[0]} onPress={main[2]} testID="bk-add" /> : null}</>}
      head={<ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -S.xl }} contentContainerStyle={{ paddingHorizontal: S.xl }}><Seg small={width < 700} value={tab} onChange={setTab} options={[['tables', 'Bookings', n.bookings], ['coming', 'Coming up'], ['reviews', 'Reviews', n.reviews], ['photos', width < 700 ? 'Photos' : 'Guest photos'], ['messages', 'Messages', n.messages]]} /></ScrollView>}>
      {tab === 'tables' ? <Tables live={bookings} view={view} setView={setView} day={day} setDay={setDay} sel={sel} setSel={setSel} push={push} onAdd={(d) => setForm({ day: d || '' })} /> : null}
      {tab === 'coming' ? <ComingUp live={coming} push={push} onAdd={() => setForm({ day: '' })} /> : null}
      {tab === 'reviews' ? <Reviews live={reviews} adding={adding === 'review'} setAdding={(v) => setAdding(v ? 'review' : '')} /> : null}
      {tab === 'photos' ? <Albums push={push} adding={adding === 'album'} setAdding={(v) => setAdding(v ? 'album' : '')} /> : null}
      {tab === 'messages' ? <Messages live={messages} push={push} /> : null}
      <NewBooking what={form} onClose={() => setForm(null)} onSaved={(id, d) => { setTab('tables'); setView('day'); setDay(d); setSel(id); }} />
      <Deleted open={bin} onClose={() => setBin(false)} />
    </Screen>
  );
}
