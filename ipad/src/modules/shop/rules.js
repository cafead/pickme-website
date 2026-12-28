// What the Me page lists, and the points rules in words: the owner's own text, or written from the numbers.
import { rs } from '../../core/format';

const ROWS = [['orders', 'Order history'], ['points', 'Pick Me points'], ['addresses', 'Delivery addresses'], ['refer', 'Refer friends'], ['help', 'Help (Chat with us)'], ['faq', 'Questions and answers'], ['security', 'Account and security'], ['settings', 'App settings'], ['privacy', 'Privacy policy']];
export function meRows(c, signedIn) {
  const names = new Map(ROWS); const mine = ((c.appMenu || {}).rows || []).filter((r) => r && names.has(r.id));
  const out = mine.filter((r) => r.show !== false).map((r) => ({ id: r.id, label: String(r.label || '').trim() || names.get(r.id) }));
  ROWS.forEach(([id, label]) => { if (!mine.some((r) => r.id === id)) out.push({ id, label }); });
  return out.filter((r) => signedIn || !['refer', 'security'].includes(r.id));
}
export const faqOf = (c) => ((c.faq || {}).items || []).filter((q) => q && q.show !== false && String(q.q || '').trim());

export function pointsRules(c) {
  const L = { percent: 2, rupeesPerPoint: 1, minSpend: 50, expiryMonths: 12, ...(c.loyalty || {}) }; const R = c.referral || {};
  const own = String(L.rules || '').split('\n').map((x) => x.trim()).filter(Boolean);
  if (own.length) return own;
  return [
    `Earn ${Number(L.percent) || 0}% of every order back as points.`,
    `1 point = ${rs(L.rupeesPerPoint)} off a later order${Number(L.minSpend) ? `, from ${L.minSpend} points` : ''}.`,
    'To spend them, choose the points at checkout.',
    'Points on orders paid at the door come once the rider hands the cash to the cafe.',
    `Points last ${L.expiryMonths} months.`,
    Number(L.birthdayPoints) ? `${L.birthdayPoints} birthday points in the birthday week.` : '',
    R.on !== false ? `Refer a friend: they get ${rs(R.welcome || 100)} off their first order and you get ${R.reward || 100} points, up to ${R.cap || 500} in all.` : '',
  ].filter(Boolean);
}
