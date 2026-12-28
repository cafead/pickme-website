// What every page of this part shares: the server's addresses, words for its short codes, and the day's movements put in one
// list. No figure is worked out here that the server does not say; sums on the screen are the server's own.
import { useState, useSyncExternalStore } from 'react';
import { refresh, useLive } from '../../core/live';
import { useContent } from '../../core/content';
import { person } from '../bills/data';
import { adLabel, dayOf, rs, time, today, weekday } from '../../core/format';

export const NUM = { fontVariant: ['tabular-nums'] };
export const CASH = '/api/desk/cash', DUTIES = '/api/desk/duties', RIDER = '/api/desk/driver-cash', ORDERS = '/api/desk/orders', PAYS = '/api/admin/fonepay/payments';
export const dayPath = (d) => `/api/desk/summary?day=${d}`;
export const unbilledPath = (from, to = from) => `/api/admin/money/unbilled?from=${from}&to=${to}`; // server/owner/sales.js
export const bankPath = (d) => `/api/desk/bank?day=${d}`;
export const reload = () => refresh(CASH, DUTIES, RIDER, ORDERS, '/api/desk/summary', '/api/desk/bank', '/api/desk/expenses', '/api/desk/deposits', '/api/desk/handovers', '/api/desk/money-back', '/api/desk/bills-summary', '/api/admin/money/unbilled');

// '1,250.50' gives 1250.5; anything that is not a number gives null.
export function amountOf(text) { const t = String(text === null || text === undefined ? '' : text).replace(/[,\s]/g, ''); const n = Number(t); return t && Number.isFinite(n) && n >= 0 ? n : null; }
// To the paisa when there are any (half rupees): a sum on the screen must add up by itself.
export const exact = (n) => { const v = Math.round((Number(n) || 0) * 100) / 100; return Number.isInteger(v) ? rs(v) : `${v < 0 ? '-' : ''}Rs\u00a0${Math.abs(v).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`; };
export const apart = (n) => Math.abs(Number(n) || 0) >= 1; // the server counts less than one rupee as matching
export const over = (diff) => (!apart(diff) ? 'Matches' : diff > 0 ? `${exact(diff)} too much` : `${exact(-diff)} missing`);

// A page that stands on today goes on to the new day at midnight; one that she turned to an earlier day stays there.
export function useDay(first) {
  const [picked, pick] = useState(first && first !== today() ? first : '');
  return [picked || today(), (d) => pick(d === today() ? '' : d)];
}
// A supplier's bill writes its own step ("SB-0005-1") first in the note, for the server; people read the rest.
export const noteOf = (r) => String(r.note || '').replace(/^SB-\d+-\d+\s*/, '');
// What was changed after the count is not in the figures of that count.
export const spentOf = (s) => Math.round((s.out - (s.given || 0)) * 100) / 100; // money given back to customers stands on its own line
export const changedAfter = (s, d) => Boolean(s.closedAt) && ((d.cash || []).some((x) => x.id === s.id && x.billsChanged) || [...(d.expenses || []), ...(d.deposits || []), ...(d.handovers || [])].some((r) => r.at >= s.openedAt && r.at <= s.closedAt && ((r.void && r.void.at > s.closedAt) || (r.edits || []).some((e) => e.at > s.closedAt))));

/* ---------- the three things people write down ---------- */
export const ENTRY = {
  exp: { path: 'expenses', one: 'expense', icon: 'ShoppingBasket', name: 'Expense' },
  dep: { path: 'deposits', one: 'deposit', icon: 'Landmark', name: 'Deposit to the community bank' },
  hand: { path: 'handovers', one: 'handover', icon: 'HandCoins', name: 'Cash handed to you' },
};
export const gotOther = (r) => Boolean(r.got && apart(r.got.amount - r.amount));
function entry(kind, r) {
  const online = kind === 'exp' && r.method !== 'cash';
  const tag = r.void ? ['Removed', 'plain'] : kind === 'hand' && !r.got ? ['Not received yet', 'warn'] : kind === 'hand' && gotOther(r) ? [`You got ${exact(r.got.amount)}`, 'bad'] : online ? ['Online', 'blue'] : r.edits ? ['Changed', 'plain'] : null;
  return { key: r.id, at: r.at, day: r.day, kind, icon: ENTRY[kind].icon, title: kind === 'exp' ? r.what : ENTRY[kind].name, sub: [r.name, r.ref && `receipt ${r.ref}`, noteOf(r)].filter(Boolean).join(', '), amount: -r.amount, tag, off: Boolean(r.void), row: r };
}
// A drawer opened a second time in the afternoon did not start with morning cash.
export const startName = (s) => (/ AM$/.test(time(s.openedAt)) ? 'Morning cash' : 'Cash at the start');
// Cash given back to a customer, on the day it was given: the rows the drawer's own figure is made of.
const backEntry = (r) => ({ key: r.id, at: r.at, day: r.day, kind: 'back', icon: 'Undo2', title: `Given back${r.name ? ` to ${r.name}` : ' to a customer'}`, sub: [person(r.by), r.bill ? `bill ${r.bill}` : `order ${r.orderId}`, r.was === 'online' && 'was paid online'].filter(Boolean).join(', '), amount: -r.amount });
// { expenses, deposits, handovers, back, cash: [sessions] } as one list, newest first.
export function movesOf({ expenses = [], deposits = [], handovers = [], back = [], cash = [] }) {
  const out = [...expenses.map((r) => entry('exp', r)), ...deposits.map((r) => entry('dep', r)), ...handovers.map((r) => entry('hand', r)), ...back.map(backEntry)];
  cash.forEach((s) => {
    out.push({ key: `${s.id}a`, at: s.openedAt, kind: 'count', icon: 'Banknote', title: `${startName(s)} counted`, sub: s.carry && apart(s.carry.diff) ? `${s.openedBy}, the last count left ${exact(s.carry.expected)}` : s.openedBy, amount: s.float, still: true, tag: s.carry && apart(s.carry.diff) ? [over(s.carry.diff), 'warn'] : null });
    if (s.closedAt) out.push({ key: `${s.id}b`, at: s.closedAt, day: dayOf(s.openedAt), kind: 'count', icon: 'Lock', title: 'Evening cash counted', sub: `${s.closedBy}, should be ${exact(s.expected)}`, amount: s.counted, still: true, tag: [over(s.diff), apart(s.diff) ? 'bad' : 'ok'] });
    (s.payouts || []).forEach((p, i) => out.push({ key: `${s.id}p${i}`, at: p.at, kind: 'exp', icon: 'ArrowUpRight', title: p.reason, sub: p.by, amount: -p.amount }));
  });
  return out.sort((a, b) => (a.at < b.at ? 1 : -1));
}
export const signed = (m) => (m.still ? exact(m.amount) : `${m.amount < 0 ? '−' : '+'} ${exact(Math.abs(m.amount))}`);
// A drawer counted after midnight, or the next morning, belongs to the day it was opened; its time then says the day too.
export const closedWhen = (s) => (dayOf(s.closedAt) === dayOf(s.openedAt) ? time(s.closedAt) : `${time(s.closedAt)}, ${adLabel(dayOf(s.closedAt))}`);
export const openedLine = (s) => `Opened ${dayOf(s.openedAt) === today() ? '' : `on ${weekday(dayOf(s.openedAt))}, ${adLabel(dayOf(s.openedAt))}, `}at ${time(s.openedAt)} by ${s.openedBy || 'the counter'}`;

/* ---------- Fonepay's states in words ---------- */
export function payState(p) {
  if (p.status === 'paid') return p.manual ? ['Paid, marked by hand', 'ok'] : p.late ? ['Paid late', 'ok'] : ['Paid', 'ok'];
  return { waiting: ['Waiting for the guest', 'gold'], expired: ['Not paid in time', 'plain'], cancelled: ['Closed, not paid', 'plain'], failed: ['Payment failed', 'plain'], mismatch: ['Amount differs', 'bad'] }[p.status] || [p.status, 'plain'];
}
export const payWhat = (p) => (p.for === 'order' ? `Online order ${p.orderId}` : p.for === 'rider' ? `At the door, ${p.orderId}` : 'At the counter');
// Money that came in at the counter or the door, and no bill has used it after ten minutes.
export const payLoose = (p) => p.status === 'paid' && p.for !== 'order' && !p.usedFor && Date.now() - Date.parse(p.paidAt || p.createdAt) > 6e5;
export const payLook = (p) => p.status === 'mismatch' || payLoose(p);
// The server has no "settled" for these, so they leave "Needs you" by themselves; the Fonepay page keeps them under "To look at".
const younger = (p, days) => Date.now() - Date.parse(p.createdAt) < days * 864e5;
export const payAsk = (p) => (p.status === 'mismatch' ? younger(p, 14) : payLoose(p) && younger(p, 2));

// eSewa is named only while it is switched on (owner, 2 Dec 2026).
export function useOnlineName() { const c = useContent(600).data; const e = c && c.payment && c.payment.esewa; return e && e.enabled !== false ? 'Fonepay, eSewa' : 'Fonepay'; }

// The number beside the part's name: cash to confirm, a count that is due, payments to look at.
export function useCount() {
  const d = useLive(DUTIES, 30).data; const p = useLive(PAYS, 120).data;
  const count = d && (d.openCash || d.staleCash || d.closeCash) ? 1 : 0;
  return ((d && d.handover && d.handover.waiting.length) || 0) + count + (p ? p.rows.filter(payAsk).length : 0);
}

/* ---------- half-written forms are kept until they are saved ---------- */
const drafts = new Map(); const subs = new Set();
const tell = () => subs.forEach((f) => f());
export const dropDraft = (key) => { drafts.delete(key); tell(); };
export function useDraft(key, blank) {
  const v = useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => drafts.get(key), () => undefined) || blank;
  return [v, (x) => { drafts.set(key, { ...(drafts.get(key) || blank), ...x }); tell(); }];
}
