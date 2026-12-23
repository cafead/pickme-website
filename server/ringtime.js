'use strict';
/*
 * Version 25 (23 Dec 2026): when a waiting order starts to ring. An order placed in the night for the morning rang the
 * empty cafe at 11 PM and never again; the barista found it by chance. It now rings when somebody is there to hear it:
 * at once while the cafe is open, else at the next opening time, and for an order wanted later once more an hour
 * before its time. Nepal time (+05:45); `brand` = { open: '07:00', close: '20:00' }.
 */
const NP = 5.75 * 3600e3;
const hhmm = (ms) => new Date(ms + NP).toISOString().slice(11, 16);
const dayOf = (ms) => new Date(ms + NP).toISOString().slice(0, 10);
const at = (day, time) => Date.parse(`${day}T${time}:00+05:45`);
const ok = (v, d) => (/^\d{2}:\d{2}$/.test(v || '') ? v : d);

// The newest moment, not after `t`, at which this order starts to ring; 0 = not yet.
function ringStart(o, brand, t) {
  const open = ok((brand || {}).open, '07:00');
  const close = ok((brand || {}).close, '20:00');
  const made = Date.parse(o.createdAt) || 0;
  const starts = [];
  const clock = hhmm(made);
  if (clock >= open && clock <= close) starts.push(made);
  else starts.push(at(clock < open ? dayOf(made) : dayOf(made + 864e5), open));
  const due = o.schedule && o.schedule.date && o.schedule.time ? at(o.schedule.date, o.schedule.time) : 0;
  if (due) starts.push(Math.max(made, due - 3600e3, at(o.schedule.date, open)));
  return Math.max(0, ...starts.filter((s) => s <= t));
}
module.exports = { ringStart };
