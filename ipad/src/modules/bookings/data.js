// What this part knows and does: table bookings, guest reviews and website messages. The rules are the website admin's own
// (server/server.js): a booking has five steps, a review is on the website or not, a message is read or not.
import { useEffect, useRef, useState } from 'react';
import { del, patch, post } from '../../core/api';
import { change, refresh, useLive } from '../../core/live';
import { useContent } from '../../core/content';
import { saveNote, useNotes } from '../../core/notes';
import { addDays, adLabel, dayName, plural, t12, today } from '../../core/format';
import { act } from '../../ui';

export const BOOKINGS = '/api/desk/bookings', COMING = '/api/team/coming-up', REVIEWS = '/api/admin/reviews', MESSAGES = '/api/admin/messages', BIN = '/api/admin/bin';
export const useBookings = () => useLive(BOOKINGS, 15);
export const useReviews = () => useLive(REVIEWS, 60);
export const useMessages = () => useLive(MESSAGES, 30);
// One of a list by its id. Opened from a notification the list on the iPad may be older than the entry: it is asked again
// before the page says that it is gone.
export function useOne(path, live, id) {
  const [asked, setAsked] = useState(''); const had = useRef('');
  const one = (live.data || []).find((x) => x.id === id);
  if (one) had.current = id;
  const look = Boolean(live.data) && !one && had.current !== id && asked !== id;
  useEffect(() => { if (look) refresh(path).finally(() => setAsked(id)); }, [look, id]); // eslint-disable-line react-hooks/exhaustive-deps
  return { one, looking: look, unsure: !one && had.current !== id && live.offline };
}

/* ---------- table bookings ---------- */
// The five steps of the server, in the words this app uses, with the colour each one has everywhere.
export const STEPS = [['pending', 'To confirm', 'bad'], ['confirmed', 'Confirmed', 'ok'], ['seated', 'Here now', 'gold'], ['done', 'Finished', 'plain'], ['declined', 'Declined', 'plain']];
export const stepOf = (b) => STEPS.find((s) => s[0] === b.status) || STEPS[0];
export const whenOf = (b) => Date.parse(`${b.date}T${b.time || '00:00'}:00+05:45`) || 0;
export const byTime = (a, b) => whenOf(a) - whenOf(b);
export const isOpen = (b) => ['pending', 'confirmed', 'seated'].includes(b.status);
export const waitingBookings = (list) => (list || []).filter((b) => b.status === 'pending' && b.date >= today()).sort(byTime);
// Its day went by and nobody ever answered. The homepage still counts these, so the page offers a way to close them.
export const isForgotten = (b) => b.status === 'pending' && b.date < today();
// Confirmed, their time is 20 minutes gone, and nobody pressed "They are here".
export const isLate = (b) => b.status === 'confirmed' && Date.now() - whenOf(b) > 20 * 60e3;
export const people = (list) => list.reduce((n, b) => n + (Number(b.people) || 0), 0);
export const sumUp = (list) => (list.length ? `${plural(list.length, 'table')}, ${plural(people(list), 'guest')}` : 'No tables booked');
export const fullDay = (d) => (dayName(d).includes(',') ? dayName(d) : `${dayName(d)}, ${adLabel(d)}`);
export const whenText = (b) => `${dayName(b.date)}, ${t12(b.time)}`;

// Shows the change at once, then sends it. When that fails, the old state comes back.
// `from`: the step she saw; when somebody else changed it meanwhile the server says who, instead of undoing it.
async function set(path, id, body, said, from) {
  let old;
  change(path, (d) => d.map((x) => { if (x.id !== id) return x; old = x; return { ...x, ...body, updatedAt: x.updatedAt || new Date().toISOString() }; }));
  const r = await act(() => patch(`${path}/${id}`, from ? { ...body, from } : body), said);
  if (!r && old) change(path, (d) => d.map((x) => (x.id === id ? old : x)));
  if (r && r.id === id) change(path, (d) => d.map((x) => (x.id === id ? { ...x, ...r } : x)));
  refresh(path, COMING);
  return r;
}
async function drop(path, name, id, said) {
  const r = await act(() => del(`/api/admin/${name}/${id}`), said);
  if (r) change(path, (d) => d.filter((x) => x.id !== id));
  refresh(path, COMING, BIN);
  return r;
}
// A double tap is one step: the next button stands in the same place the moment the first one is done.
let stepped = 0;
export function setStep(b, status, said) {
  if (Date.now() - stepped < 1000) return Promise.resolve(null);
  stepped = Date.now();
  return set(BOOKINGS, b.id, { status }, said || `${b.name || 'The booking'}: ${STEPS.find((s) => s[0] === status)[1].toLowerCase()}`, b.status);
}
export const dropBooking = (b, said) => drop(BOOKINGS, 'bookings', b.id, said);
export async function addBooking(form) {
  const r = await post('/api/bookings', { ...form, source: 'ipad' });
  await refresh(BOOKINGS, COMING);
  return r;
}
// Another day, time or number of people: the same booking, so the guest's own number, link and app go on.
export async function changeBooking(b, form) {
  const r = await patch(`/api/admin/bookings/${b.id}`, form);
  change(BOOKINGS, (d) => d.map((x) => (x.id === b.id ? r : x)));
  await refresh(BOOKINGS, COMING);
  return r;
}

// Her own words about a booking. The server keeps no note on a booking, so they are one of her notes (core/notes.js) with the
// booking's number as its id: they also show in Notes and tasks, work without internet, and only she sees them.
const noteId = (b) => `bk-${b.id}`;
const ABSENT = 'Did not come';
export function useBookingNotes() {
  const { rows } = useNotes();
  const of = (b) => (rows.find((n) => n.id === noteId(b)) || {}).text || '';
  return { of, absent: (b) => b.status === 'done' && of(b).startsWith(ABSENT) };
}
export const writeNote = (b, text) => saveNote({ id: noteId(b), title: `Table booking: ${b.name || b.phone}, ${adLabel(b.date)}`, text, deleted: false });
// The server has no step for guests who never came. "Finished" ends the booking, her note says why.
export async function didNotCome(b, was) {
  const r = await setStep(b, 'done', 'Written down: they did not come');
  if (r) writeNote(b, !was ? ABSENT : was.startsWith(ABSENT) ? was : `${ABSENT}. ${was}`);
}

/* ---------- reviews ---------- */
// A review that somebody decided about carries `updatedAt`, so "keep it off" can be told from "not read yet".
export const isNew = (r) => !r.approved && !r.updatedAt;
// The next card slides under the finger when one leaves the list, so one tap answers one card.
let answered = 0;
export const mayAnswer = () => { if (Date.now() - answered < 1000) return false; answered = Date.now(); return true; };
export const setShown = (r, approved) => mayAnswer() && set(REVIEWS, r.id, { approved }, approved ? 'On the website now' : r.approved ? 'Taken off the website' : 'Kept off the website');
export const dropReview = (r) => drop(REVIEWS, 'reviews', r.id, 'Review deleted');

/* ---------- messages from the website ---------- */
export const kindOf = (m) => (m.kind === 'job' ? 'Job' : m.kind === 'class' ? 'Class' : 'Question');
export const setRead = (m, read, said) => mayAnswer() && set(MESSAGES, m.id, { read }, said === undefined ? (read ? 'Marked as answered' : 'Marked as new') : said);
export const dropMessage = (m) => drop(MESSAGES, 'messages', m.id, 'Message deleted');

/* ---------- the number beside the part's name ---------- */
export function useWaiting() {
  const b = useBookings(); const r = useReviews(); const m = useMessages();
  return { bookings: waitingBookings(b.data).length, reviews: (r.data || []).filter(isNew).length, messages: (m.data || []).filter((x) => !x.read).length };
}
export const useCount = () => { const n = useWaiting(); return n.bookings + n.reviews + n.messages; };

/* ---------- days ---------- */
export const weekStart = (day) => addDays(day, -new Date(`${day}T00:00:00Z`).getUTCDay()); // the week begins on Sunday, as in Nepal
export const weekOf = (day) => { const a = weekStart(day); return [0, 1, 2, 3, 4, 5, 6].map((i) => addDays(a, i)); };
export function useCafe() {
  const c = useContent().data;
  const b = (c && c.booking) || {}; const t = (c && c.brand) || {};
  return { open: t.open || '07:00', close: t.close || '20:00', hours: t.hoursText || '', max: Number(b.maxPeople) || 30, seating: String(b.seating || '').split(',').map((x) => x.trim()).filter(Boolean) };
}
