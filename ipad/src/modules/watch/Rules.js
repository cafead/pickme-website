// What counts as unusual, in the owner's own numbers.
import React, { useEffect, useState } from 'react';
import { refresh } from '../../core/live';
import { put } from '../../core/api';
import { act, Field, Sheet, Txt } from '../../ui';
import { COUNT } from './data';

// The same limits as in server/owner/watch-rules.js, so a wrong number is said under its own box before it is sent.
const BOXES = [
  ['amount', 'Money worth a look (Rs)', 'Discounts, items taken off, deleted orders and changed entries from this amount', 50, 10000],
  ['cash', 'Cash difference worth a look (Rs)', 'When a count is over or short by at least this', 10, 5000],
  ['after', 'Minutes outside opening hours', 'Bills made longer than this after closing or before opening', 10, 240],
  ['repeat', 'Times by one person in a day', 'Discounts, or items taken off, by the same person', 2, 50],
  ['phone', 'Discounts for one phone in 7 days', 'Counted by the phone number on the bill', 2, 20],
];
export function Rules({ open, onClose, rules, staffLimit }) {
  const [v, setV] = useState({});
  useEffect(() => { if (open) setV(Object.fromEntries(BOXES.map(([k]) => [k, String(rules[k])]))); }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const fault = ([k,,, lo, hi]) => { const n = Number(v[k]); return v[k] !== undefined && !(Number.isInteger(n) && n >= lo && n <= hi) ? `Write a number from ${lo} to ${hi}.` : ''; };
  const save = async () => { if (await act(() => put('/api/admin/watch/rules', Object.fromEntries(BOXES.map(([k]) => [k, Number(v[k])]))), 'Saved')) { onClose(); refresh('/api/admin/watch', COUNT); } };
  return (
    <Sheet open={open} onClose={onClose} title="What is worth a look" action="Save" onAction={save} actionOff={BOXES.some(fault)}>
      <Txt t="small" c="soft">Everything stays in the list. These numbers only decide what is pointed out to you. Discounts above the staff limit (now {staffLimit}%, set in Billing) are always pointed out unless you approved them.</Txt>
      {BOXES.map((b) => <Field key={b[0]} label={b[1]} hint={b[2]} error={fault(b)} value={v[b[0]] || ''} onChangeText={(t) => setV({ ...v, [b[0]]: t.replace(/\D/g, '') })} keyboardType="number-pad" maxLength={5} testID={`rule-${b[0]}`} />)}
    </Sheet>
  );
}
