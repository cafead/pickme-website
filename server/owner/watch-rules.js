'use strict';
/*
 * The Watch (owner's extra 1, 28 Dec 2026): what is listed, and why. Pure functions: the cafe's own records go in, entries come
 * out. Nothing here accuses anyone. An entry says what happened, who was signed in, and in plain words why it is on the list.
 *
 * Entry: { id, kind, at, day, name, amount, title, text, why: [sentences], look (worth a look), billId, billNo, orderId, facts }
 * The id is made from the record itself, so "Seen" and its note stay with it.
 */
const crypto = require('crypto');

const NP = 345 * 60e3;
const day = (iso) => new Date(Date.parse(iso) + NP).toISOString().slice(0, 10);
const clock = (iso) => { const [h, m] = new Date(Date.parse(iso) + NP).toISOString().slice(11, 16).split(':').map(Number); return { m: h * 60 + m, text: `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}` }; };
const rs = (n) => { const v = Math.round((Number(n) || 0) * 100) / 100; return `Rs ${v.toLocaleString('en-IN', Number.isInteger(v) ? {} : { minimumFractionDigits: 2 })}`; };
const pct = (n) => `${Math.round(n * 10) / 10}%`;
const money = (n) => Math.round(Number(n) * 100) / 100;
const hash = (s) => crypto.createHash('sha1').update(String(s)).digest('hex').slice(0, 10);
const plural = (n, one, many) => `${n} ${n === 1 ? one : many || `${one}s`}`;
const mins = (n) => (n < 90 ? `${n} minutes` : `${Math.floor(n / 60)} h ${n % 60 ? `${n % 60} min` : ''}`.trim());

// amount: from how many rupees a discount, an item taken off or a deleted order is worth a look. cash: a difference in the
// drawer. after: minutes after closing. repeat: times by one person in a day. phone: discounts for one phone in 7 days.
const RULES = { amount: 500, cash: 100, after: 30, repeat: 5, phone: 3 };
const LIMITS = { amount: [50, 10000], cash: [10, 5000], after: [10, 240], repeat: [2, 50], phone: [2, 20] };

function entries({ bills, orders, log, cash, expenses, deposits, handovers, spins, brand, maxDiscount, rules, normPhone }) {
  const R = { ...RULES, ...rules }; const out = [];
  // "staff:niruta" -> Niruta Thapa, from the rows where both were written down.
  const names = new Map([['owner', 'Owner login'], ['system', 'The system']]);
  for (const r of log) if (r.by && r.name && r.by !== 'owner') names.set(r.by, r.name);
  for (const b of bills) if (b.by && b.byName && b.by !== 'owner') names.set(b.by, b.byName);
  const person = (by, name) => (by === 'owner' || (!by && name === 'Owner') ? 'Owner login' : name || names.get(by) || String(by || 'Not written down').replace(/^(staff|driver|owner):/, ''));
  const put = (e) => out.push({ look: false, amount: 0, billId: '', billNo: '', orderId: '', facts: [], ...e, day: day(e.at), why: (e.why || []).filter(Boolean) });
  const byNo = new Map(bills.map((b) => [b.no, b])); const orderOf = new Map(orders.map((o) => [o.id, o]));
  const what = (b) => (b.table ? `Table ${b.table}` : (b.customer && b.customer.name) || (b.orderId ? `Order ${b.orderId}` : b.delivery ? 'Delivery' : 'Takeaway'));

  /* ---------- cancelled bills, and bills that changed after they were printed ---------- */
  for (const b of bills) {
    const c = b.cancelled; if (!c) continue;
    const next = c.replacedBy ? byNo.get(c.replacedBy) : null; const base = { at: c.at, name: person(c.by), billId: b.id, billNo: b.no };
    if (next) {
      const less = money(b.total - next.total);
      put({ ...base, id: `changed:${b.id}`, kind: 'changed', amount: Math.abs(less), billId: next.id, billNo: next.no, look: less > 0, title: `Bill ${b.no} changed after it was printed`,
        text: `${what(b)}: ${rs(b.total)} became ${rs(next.total)}`,
        why: [less > 0 ? `The new bill is ${rs(less)} lower than the one already printed.` : less < 0 ? `The new bill is ${rs(-less)} higher, usually because the guests ordered more.` : 'The total stayed the same.', 'Guests may have been shown the first paper, so both numbers are kept here.'],
        facts: [['First bill', `${b.no}, ${rs(b.total)}`], ['New bill', `${next.no}, ${rs(next.total)}`], ['First printed', clock(b.at).text], ['Changed', clock(c.at).text]] });
    } else if (/^Order joined Table/.test(c.reason || '')) put({ ...base, id: `changed:${b.id}`, kind: 'changed', amount: b.total, title: `Bill ${b.no} joined another table`, text: `${what(b)}: ${c.reason}`, why: ['Two tables became one, so the first bill was closed. Its items are on the other table\'s bill.'], facts: [['Total', rs(b.total)]] });
    else {
      const gone = /^Order deleted/.test(c.reason || ''); const paid = !b.unpaid; const back = (c.back && c.back.how) || '';
      const went = /^The order was cancelled$/.test(c.reason || '') ? 'It went with its online order, which was cancelled.' : /^Order cancelled, money given back$/.test(c.reason || '') ? 'It went with its cancelled online order when the money was marked as given back.' : ''; // staff logins may do both
      const money0 = { cash: `${rs(b.total)} was given back in cash, so the drawer should hold that much less.`, online: `${rs(b.total)} was given back online.`, no: b.orderId ? 'The money was not given back: the order stays paid.' : 'The money was not given back.' }[back] || '';
      put({ ...base, id: `cancelled:${b.id}`, kind: 'cancelled', amount: b.total, look: c.by !== 'system', title: `Bill ${b.no} cancelled`, text: `${what(b)}, ${rs(b.total)}: ${c.reason || 'no reason written'}`,
        why: [paid && back !== 'no' ? 'Every cancelled bill is listed, because its money no longer counts.' : 'Every cancelled bill is listed.', paid ? `It was marked as paid (${b.payment}) before it was cancelled.` : 'It was not paid yet.', money0, gone ? 'It was cancelled together with its open order.' : went || 'Only an owner login can cancel a bill.', b.by !== c.by ? `${person(b.by, b.byName)} made the bill.` : 'The same login made the bill.'],
        facts: [['Reason written', c.reason || 'None'], ['Bill made', `${clock(b.at).text}, ${person(b.by, b.byName)}`], ['Cancelled', clock(c.at).text], ['Payment', paid ? b.payment : 'Not paid'], ...(back ? [['Money back', { cash: 'In cash', online: 'Online', no: 'No' }[back]]] : [])] });
    }
  }

  /* ---------- discounts ---------- */
  const yes = log.filter((r) => r.kind === 'discount').map((r) => { const m = /^Discount of ([\d.]+)% asked by (.+): (approved|refused)$/.exec(r.text || ''); return m && { at: Date.parse(r.at), percent: Number(m[1]), name: m[2], ok: m[3] === 'approved' }; }).filter((v) => v && v.ok);
  // One spin pays for one bill: each used spin goes to the nearest bill with its percentage, an hour apart at most.
  const near = (b, s) => Math.abs(Date.parse(s.used.at) - Date.parse(b.at)); const spun = new Set(); const used = new Set();
  const pairs = bills.filter((b) => !b.cancelled && (b.discount || {}).wheel).flatMap((b) => spins.filter((s) => s.v === 2 && s.used && s.percent === b.discount.wheel && near(b, s) < 60 * 60e3).map((s) => ({ b, s })));
  for (const { b, s } of pairs.sort((p, q) => near(p.b, p.s) - near(q.b, q.s))) if (!spun.has(b) && !used.has(s)) { spun.add(b); used.add(s); }
  const byDay = new Map(); const byPhone = new Map(); // for "again and again" below
  for (const b of [...bills].sort((p, q) => (p.at < q.at ? -1 : 1))) {
    const d = b.discount || {}; if (b.cancelled || !(d.amount > 0)) continue;
    const o = b.orderId ? orderOf.get(b.orderId) : null; const own = Math.min(d.amount, (o && o.wheel && Number(o.wheel.amount)) || 0); const given = money(d.amount - own);
    const share = b.subtotal > 0 ? (given / b.subtotal) * 100 : 0; const name = person(b.by, b.byName); const at = Date.parse(b.at); const over = share > maxDiscount + 0.01;
    const base = { id: `discount:${b.id}`, kind: 'discount', at: b.at, name, amount: d.amount, billId: b.id, billNo: b.no };
    const facts = [['Discount', `${rs(d.amount)} (${pct((d.amount / (b.subtotal || 1)) * 100)})`], ['Before the discount', rs(b.subtotal)], ['Bill total', rs(b.total)], ['Reason written', d.reason || 'None']];
    if (given < 1) { put({ ...base, title: `Santa's wheel discount on ${b.no}`, text: `${what(b)}: ${rs(d.amount)} off ${rs(b.subtotal)}`, why: ['The customer won it on the wheel in the app. Nobody at the counter chose it.'], facts }); continue; }
    if (d.wheel) {
      const spin = spun.has(b);
      put({ ...base, look: over && !spin, title: `Santa's wheel ${d.wheel}% on ${b.no}`, text: `${what(b)}: ${rs(d.amount)} off ${rs(b.subtotal)}`, facts,
        why: [`Entered at the counter as a ${d.wheel}% win, which staff may do without asking.`, spin ? `A ${d.wheel}% spin was marked as used in the app within the same hour.` : `No ${d.wheel}% spin of its own was marked as used in the app within an hour of this bill. The guest may only have forgotten to press Used.`] });
      continue;
    }
    const ask = yes.find((a) => a.name === (b.byName || name) && a.percent + 0.1 >= share && at - a.at >= 0 && at - a.at < 35 * 60e3); const isOwner = /^owner/.test(b.by || ''); const big = given >= R.amount;
    put({ ...base, look: (over && !ask) || (big && !ask) || (!d.reason && share > maxDiscount / 2), title: `${pct(share)} off on ${b.no}`, text: `${what(b)}: ${rs(given)} off ${rs(b.subtotal)}${d.reason ? `, ${d.reason}` : ', no reason written'}`, facts,
      why: [over ? `Above the staff limit of ${pct(maxDiscount)}.` : `Within the staff limit of ${pct(maxDiscount)}.`, over && ask ? 'It was approved from the owner\'s phone.' : over && isOwner ? 'It was made with an owner login.' : over ? 'The owner\'s password was typed at the counter for it.' : '', big ? `It is ${rs(given)}, and amounts from ${rs(R.amount)} are worth a look.` : '', d.reason ? '' : 'No reason was written.'] });
    const k = `${day(b.at)}|${name}`; byDay.set(k, [...(byDay.get(k) || []), { at: b.at, amount: given, no: b.no }]);
    const phone = normPhone((b.customer && b.customer.phone) || (o && o.phone) || ''); if (phone) byPhone.set(phone, [...(byPhone.get(phone) || []), { at: b.at, amount: given, no: b.no, id: b.id, name }]);
  }

  /* ---------- items taken off, orders deleted, online orders cancelled ---------- */
  const offDay = new Map(); const told = new Set();
  for (const r of log) {
    const base = { at: r.at, name: person(r.by, r.name), amount: Number(r.amount) || 0 };
    if (r.kind === 'remove') {
      const m = /^(\d+) × (.+?) taken off (.+?): ([\s\S]*)$/.exec(r.text || ''); const big = base.amount >= R.amount;
      put({ ...base, id: `off:${hash(r.at + r.text)}`, kind: 'off', look: big, title: m ? `${m[1]} × ${m[2]} taken off` : 'Taken off a saved order', text: m ? `${m[3]}: ${m[4]}` : r.text, why: ['The order was already saved when this was taken off, so a reason had to be written.', big ? `It is ${rs(base.amount)}, and amounts from ${rs(R.amount)} are worth a look.` : ''], facts: m ? [['Order', m[3]], ['Item', `${m[1]} × ${m[2]}`], ['Worth', rs(base.amount)], ['Reason written', m[4]]] : [] });
      const k = `${day(r.at)}|${base.name}`; offDay.set(k, [...(offDay.get(k) || []), { at: r.at, amount: base.amount }]);
    } else if (r.kind === 'refund') {
      const m = /^Order (\S+): its money was (.+)$/.exec(r.text || ''); if (!m) continue;
      const o = orderOf.get(m[1]) || {}; const big = base.amount >= R.amount; const cashOut = / in cash$/.test(m[2]);
      put({ ...base, id: `refund:${m[1]}:${hash(r.at)}`, kind: 'refund', orderId: m[1], look: cashOut || big, title: `Order ${m[1]}: money ${m[2]}`, text: `${o.name ? `${o.name}, ` : ''}${rs(base.amount)} ${m[2]}`,
        why: ['The order was paid and then cancelled or not delivered. Staff logins may do this too.', cashOut ? 'The drawer should hold that much less.' : '', big ? `It is ${rs(base.amount)}, and amounts from ${rs(R.amount)} are worth a look.` : ''], facts: [['Customer', o.name || 'No name'], ['Amount', rs(base.amount)]] });
    } else if (r.kind === 'cancel') {
      let m = /^Order of (.+) deleted \((\d+) lines\)(?:: ([\s\S]*))?$/.exec(r.text || '');
      if (m) {
        // An order deleted together with its printed bill is the bill's entry above.
        if (bills.some((b) => b.cancelled && /^Order deleted/.test(b.cancelled.reason || '') && Math.abs(Date.parse(b.cancelled.at) - Date.parse(r.at)) < 5000)) continue;
        const big = base.amount >= R.amount;
        put({ ...base, id: `deleted:${hash(r.at + r.text)}`, kind: 'deleted', look: big || !m[3], title: `Order of ${m[1]} deleted`, text: `${plural(Number(m[2]), 'line')}, ${rs(base.amount)}${m[3] ? `: ${m[3]}` : ', no reason written'}`, why: ['The order was closed without a bill, so nothing was sold.', big ? `It was ${rs(base.amount)}, and amounts from ${rs(R.amount)} are worth a look.` : '', m[3] ? '' : 'No reason was written.'], facts: [['Order', m[1]], ['Worth', rs(base.amount)], ['Reason written', m[3] || 'None']] });
        continue;
      }
      m = /^Order (\S+) cancelled: ([\s\S]*)$/.exec(r.text || '');
      if (m && !told.has(m[1])) {
        told.add(m[1]); const o = orderOf.get(m[1]) || {}; const big = base.amount >= R.amount;
        put({ ...base, id: `order:${m[1]}`, kind: 'order', orderId: m[1], look: Boolean(o.paid) || big, title: `Order ${m[1]} cancelled`, text: `${o.name ? `${o.name}, ` : ''}${rs(base.amount)}: ${m[2]}`, why: ['The cafe cancelled this online order. Orders customers cancel themselves are not listed.', o.paid ? 'It was already paid, so the money has to go back.' : '', big && !o.paid ? `It was ${rs(base.amount)}, and amounts from ${rs(R.amount)} are worth a look.` : ''], facts: [['Customer', o.name || 'No name'], ['Reason written', m[2]], ['Refund', !o.refund ? 'Not needed' : o.refund.need ? 'Still to do' : 'Done']] });
      }
    }
  }
  for (const o of orders) if (o.status === 'cancelled' && o.cancelledBy === 'undelivered') { const l = (o.log || []).find((v) => /^Not delivered/.test(v.what || '')) || {}; put({ id: `order:${o.id}`, kind: 'order', at: l.at || o.updatedAt || o.createdAt, name: person(l.by), amount: Number(o.total) || 0, orderId: o.id, look: Boolean(o.paid), title: `Order ${o.id} was not delivered`, text: `${o.name || 'Guest'}, ${rs(o.total)}: the customer could not be reached`, why: ['The rider waited and brought it back.', o.paid ? 'It was already paid.' : ''], facts: [['Customer', o.name || 'No name']] }); }

  /* ---------- the same thing again and again ---------- */
  const again = (map, id, verb, one, many) => {
    const past = new Map(); // person -> how many on each earlier day
    for (const [k, list] of [...map].sort((a, b) => (a[0] < b[0] ? -1 : 1))) {
      const [d, name] = k.split('|'); const old = (past.get(name) || []).filter((v) => Date.parse(d) - Date.parse(v.d) <= 60 * 864e5); const usual = old.length >= 5 ? old.reduce((n, v) => n + v.n, 0) / old.length : null;
      if (list.length >= R.repeat && (usual === null || list.length >= usual * 2)) {
        const last = list[list.length - 1]; const total = list.reduce((n, v) => n + v.amount, 0);
        // The id moves on as the day goes on, so 10 after a "seen" 5 is new again.
        put({ id: `${id}:${d}:${hash(name)}:${Math.floor(list.length / R.repeat)}`, kind: 'again', at: last.at, name, amount: total, look: true, title: `${name}: ${plural(list.length, one, many)} in one day`, text: `${rs(total)} together`, person: name,
          why: [`From ${plural(R.repeat, 'time')} a day it is listed.`, usual === null ? 'There are not enough earlier days to say what is usual for this person.' : `On earlier days with any, it was about ${Math.round(usual * 10) / 10}.`, 'A busy day or a group of regular guests can be the reason.'], facts: list.slice(-12).map((v) => [clock(v.at).text, `${v.no ? `${v.no}, ` : ''}${rs(v.amount)} ${verb}`]) });
      }
      past.set(name, [...(past.get(name) || []), { d, n: list.length }]);
    }
  };
  again(byDay, 'again-discount', 'off', 'discount'); again(offDay, 'again-off', 'taken off', 'item taken off', 'items taken off');
  for (const [phone, list] of byPhone) {
    let run = [];
    for (const v of list) {
      run = [...run.filter((x) => Date.parse(v.at) - Date.parse(x.at) < 7 * 864e5), v];
      if (run.length < R.phone) continue;
      const who = [...new Set(run.map((x) => x.name))];
      put({ id: `again-phone:${hash(phone)}:${v.id}`, kind: 'again', at: v.at, name: v.name, amount: run.reduce((n, x) => n + x.amount, 0), look: true, billId: v.id, billNo: v.no, title: `${plural(run.length, 'discount')} for one phone in 7 days`, text: `${phone}, ${rs(run.reduce((n, x) => n + x.amount, 0))} together`, why: [`From ${plural(R.phone, 'discount')} in 7 days it is listed.`, who.length > 1 ? `They were given by ${who.join(' and ')}.` : `All were given by ${who[0]}.`, 'A regular guest or a staff meal can be the reason.'], facts: run.map((x) => [`${x.no}, ${day(x.at).slice(5).split('-').reverse().join('/')}`, rs(x.amount)]) });
      run = [];
    }
  }

  /* ---------- money that was written down and then changed ---------- */
  // What a correction replaced: the amount, or only the words, the way of paying, the receipt number.
  const way = (m) => (m === 'cash' ? 'cash' : 'online');
  const changed = (e, diff, now) => [diff ? `${rs(e.was)} became ${rs(now)}` : '', e.wasWhat ? `it was called "${e.wasWhat}"` : '', e.wasMethod ? `it was paid ${way(e.wasMethod)}` : '', e.wasRef !== undefined ? `the receipt was ${e.wasRef || 'empty'}` : ''].filter(Boolean).join(', ') || `${rs(now)} stayed the same`;
  const edits = (rows, id, noun) => {
    for (const r of rows) {
      const called = r.what ? `${noun} "${r.what}"` : noun; const madeBy = person(r.by, r.name);
      (r.edits || []).forEach((e, i) => { const next = r.edits.slice(i + 1).find((x) => Boolean(x.got) === Boolean(e.got)); const now = next ? next.was : e.got && r.got ? r.got.amount : r.amount; const diff = money(now - e.was); put({ id: `${id}:${r.id}:${i}`, kind: 'money', at: e.at, name: person(e.by === 'Owner' ? 'owner' : e.by), amount: Math.abs(diff), look: Math.abs(diff) >= R.amount, title: `${called} changed`, text: `${changed(e, diff, now)}: ${e.reason}`, why: ['Only an owner login can change it, with a reason. What was there before is kept.'], facts: [...(diff ? [['Was', rs(e.was)], ['Now', rs(now)]] : [['Amount', rs(now)]]), ...(e.wasWhat ? [['Called before', e.wasWhat]] : []), ...(e.wasMethod ? [['Paid before', way(e.wasMethod)]] : []), ['First written by', madeBy], ['Reason written', e.reason]] }); });
      if (r.void) put({ id: `${id}:${r.id}:void`, kind: 'money', at: r.void.at, name: person(r.void.by === 'Owner' ? 'owner' : r.void.by), amount: r.amount, look: r.amount >= R.amount, title: `${called} removed`, text: `${rs(r.amount)}: ${r.void.reason}`, why: ['Only an owner login can remove it, with a reason. It stays in the list as removed.'], facts: [['Amount', rs(r.amount)], ['First written by', madeBy], ['Reason written', r.void.reason]] });
    }
  };
  edits(expenses, 'expense', 'Expense'); edits(deposits, 'deposit', 'Deposit'); edits(handovers, 'handover', 'Cash handed over');
  for (const h of handovers) if (h.got && !h.void && Math.abs(h.got.amount - h.amount) >= 1) { const diff = money(h.got.amount - h.amount); put({ id: `handgot:${h.id}`, kind: 'cash', at: h.got.at, name: person(h.by, h.name), amount: Math.abs(diff), look: Math.abs(diff) >= R.cash, title: `Cash handed over: ${rs(Math.abs(diff))} ${diff < 0 ? 'less' : 'more'} received`, text: `${rs(h.amount)} written, ${rs(h.got.amount)} received`, why: ['The amount written by the counter and the amount the owner received are not the same.', 'A miscount or a note stuck to another is a common reason.'], facts: [['Written', rs(h.amount)], ['Received', rs(h.got.amount)], ['Received by', h.got.by === 'Owner' ? 'Owner login' : h.got.by]] }); }

  /* ---------- the drawer ---------- */
  for (const s of cash) {
    if (s.carry && Math.abs(s.carry.diff) >= 1) put({ id: `cash-open:${s.id}`, kind: 'cash', at: s.openedAt, name: person('', s.openedBy), amount: Math.abs(s.carry.diff), look: Math.abs(s.carry.diff) >= R.cash, title: `Morning cash ${rs(Math.abs(s.carry.diff))} ${s.carry.diff > 0 ? 'over' : 'short'}`, text: `Counted ${rs(s.float)}, the night before left ${rs(s.carry.expected)}`, why: ['The morning count is compared with what the evening count left.', `The name is who counted, not who caused it. Differences from ${rs(R.cash)} are worth a look.`], facts: [['Counted', rs(s.float)], ['Should be', rs(s.carry.expected)]] });
    if (!s.closedAt) continue;
    const late = day(s.closedAt) !== day(s.openedAt);
    if (Math.abs(s.diff || 0) >= 1 || late) put({ id: `cash-close:${s.id}`, kind: 'cash', at: s.closedAt, name: person('', s.closedBy), amount: Math.abs(s.diff || 0), look: Math.abs(s.diff || 0) >= R.cash, title: Math.abs(s.diff || 0) >= 1 ? `Evening cash ${rs(Math.abs(s.diff))} ${s.diff > 0 ? 'over' : 'short'}` : 'Drawer counted a day late', text: `Counted ${rs(s.counted)}, should be ${rs(s.expected)}`, why: ['The count is compared with the morning cash, the cash that came in and what went out.', late ? 'The drawer was opened on an earlier day and counted later, so more than one day is in it.' : '', `The name is who counted, not who caused it. Differences from ${rs(R.cash)} are worth a look.`], facts: [['Counted', rs(s.counted)], ['Should be', rs(s.expected)], ['Morning cash', rs(s.float)], ['Cash from guests', rs(s.sales)], ...(s.drivers ? [['From the rider', rs(s.drivers)]] : []), ['Spent for the cafe', rs(money((s.out || 0) - (s.given || 0)))], ...(s.given ? [['Given back to customers', rs(s.given)]] : []), ['Deposit', rs(s.deposit)], ['Handed to the owner', rs(s.handed)]] });
  }

  /* ---------- bills made while the cafe was closed ---------- */
  const min = (v, d) => { const m = /^(\d{2}):(\d{2})$/.exec(v || ''); return m ? Number(m[1]) * 60 + Number(m[2]) : d; };
  const open = min(brand.open, 420); const close = min(brand.close, 1200);
  if (close > open && close < 1439) for (const b of bills) {
    const t = clock(b.at); const after = t.m > close ? t.m - close : t.m < 240 && open >= 240 ? t.m + 1440 - close : 0; const early = !after && t.m < open ? open - t.m : 0;
    if (after <= R.after && early <= R.after) continue;
    put({ id: `closed:${b.id}`, kind: 'closed', at: b.at, name: person(b.by, b.byName), amount: b.total, billId: b.id, billNo: b.no, look: after > 90 || early > 90, title: `Bill ${b.no} made at ${t.text}`, text: `${what(b)}, ${rs(b.total)}, ${mins(after || early)} ${after ? 'after closing' : 'before opening'}`, why: [`The cafe's hours are ${clockOf(open)} to ${clockOf(close)} now.`, after > 90 || early > 90 ? 'It is more than an hour and a half outside them.' : 'Guests who stay a little longer are the usual reason.'], facts: [['Total', rs(b.total)], ['Payment', b.payment]] });
  }
  return out.sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : a.id < b.id ? 1 : -1));
}
const clockOf = (m) => `${Math.floor(m / 60) % 12 || 12}:${String(m % 60).padStart(2, '0')} ${m < 720 ? 'AM' : 'PM'}`;

module.exports = { entries, RULES, LIMITS, day };
