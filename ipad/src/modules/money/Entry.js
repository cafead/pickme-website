// One movement opened: what it is, who wrote it, what was changed; and changing or removing it, always with a reason.
import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { S } from '../../core/theme';
import { post } from '../../core/api';
import { dayName, dayOf, time } from '../../core/format';
import { act, ask, Btn, Card, Field, Line, Pill, Sheet, Txt, Seg, Icons as I } from '../../ui';
import { ENTRY, amountOf, exact, gotOther, noteOf, reload } from './data';

const Fact = ({ name, value, tone }) => <View style={{ flexDirection: 'row', gap: S.lg }}><Txt t="small" c="soft" style={{ width: 120 }}>{name}</Txt><Txt t="small" c={tone || 'ink'} style={{ flex: 1 }}>{value}</Txt></View>;
const when = (iso, day) => `${dayName(day)}, ${time(iso)}`;
// What a correction replaced: the amount, the words, the way of paying, the receipt.
const wasBefore = (x, then) => { const list = [Math.abs(x.was - then) >= 0.005 && exact(x.was), x.wasWhat && `"${x.wasWhat}"`, x.wasMethod && (x.wasMethod === 'cash' ? 'cash from the drawer' : 'paid online'), x.wasRef !== undefined && (x.wasRef ? `receipt ${x.wasRef}` : 'without a receipt number')].filter(Boolean); return list.length ? `Was ${list.join(', ')}` : 'The amount stayed the same'; };
// What it became: the next correction of the same figure (written, or what she got), or what it is now.
const after = (r, i) => { const e = r.edits[i]; const next = r.edits.slice(i + 1).find((x) => Boolean(x.got) === Boolean(e.got)); return next ? next.was : e.got && r.got ? r.got.amount : r.amount; };
const TITLE = { change: 'Put it right', remove: 'Remove it', other: 'How much did you get?' };

export default function EntrySheet({ move, onClose }) {
  const [mode, setMode] = useState(''); const [amount, setAmount] = useState(''); const [ref, setRef] = useState(''); const [what, setWhat] = useState(''); const [method, setMethod] = useState('cash'); const [reason, setReason] = useState(''); const [tried, setTried] = useState(false); const [busy, setBusy] = useState(false);
  const r = move && move.row; const kind = move && move.kind;
  // After "Other amount" the amount that counts is what she got, so that is the one she corrects.
  const now = r ? (r.got ? r.got.amount : r.amount) : 0;
  useEffect(() => { setMode((move && move.mode) || ''); setReason(''); setTried(false); setAmount(r ? String(now) : ''); setRef((r && r.ref) || ''); setWhat((r && r.what) || ''); setMethod((r && r.method) || 'cash'); }, [move]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!r) return <Sheet open={false} onClose={onClose} title="" />;
  const e = ENTRY[kind]; const n = amountOf(amount);
  const send = async (path, body, words) => { setBusy(true); const ok = await act(() => post(path, body), words); setBusy(false); if (ok) { reload(); onClose(); } };
  const edit = `/api/admin/${e.path}/${r.id}`;
  const badAmount = mode === 'other' ? (n === null ? 'Type what you really got, 0 if nothing.' : '') : n > 0 || (n === 0 && r.got) ? '' : 'Type the right amount.';
  const same = mode === 'change' && n === now && (kind !== 'exp' || (what.trim() === r.what && method === r.method)) && (kind !== 'dep' || ref.trim() === (r.ref || ''));
  const save = async () => {
    setTried(true);
    if (mode === 'other') { if (!badAmount) send(`${edit}/received`, { amount: n }, 'Saved. The difference is in the log'); return; }
    if (!reason.trim() || (mode === 'change' && (badAmount || (kind === 'exp' && !what.trim())))) return;
    if (same) return;
    if (mode === 'remove') { if (await ask(`Remove this ${e.one === 'handover' ? 'entry' : e.one}?`, `${exact(r.amount)}, written by ${r.name}. It stays in the list as removed, and no longer counts.`, 'Remove it')) send(edit, { remove: true, reason: reason.trim() }, 'Removed'); return; }
    send(edit, { amount: n, reason: reason.trim(), ...(kind === 'dep' ? { ref: ref.trim() } : {}), ...(kind === 'exp' ? { what: what.trim(), method } : {}), ...(kind === 'hand' && r.got ? { got: true } : {}) }, 'Changed');
  };
  const back = () => { if (move.mode) { onClose(); return; } setMode(''); setTried(false); };
  if (mode) {
    return (
      <Sheet open onClose={back} title={TITLE[mode]} action={mode === 'remove' ? 'Remove' : 'Save'} onAction={save} busy={busy}>
        <Txt c="soft">{mode === 'other' ? `${r.name} wrote ${exact(r.amount)}. Type the cash you really got.` : r.got && mode === 'change' ? `You got ${exact(r.got.amount)}${gotOther(r) ? `, and ${r.name} wrote ${exact(r.amount)}` : ''}. Type what you really got. The old amount stays in the log.` : `${move.title}: ${exact(r.amount)}, written by ${r.name}. The old amount stays in the log.`}</Txt>
        {mode !== 'remove' ? <Field label={mode === 'other' || r.got ? 'Rupees you got' : 'Right amount, in rupees'} value={amount} onChangeText={setAmount} keyboardType="decimal-pad" autoFocus selectTextOnFocus error={tried ? badAmount : ''} testID="entry-amount" /> : null}
        {mode === 'change' && kind === 'exp' ? <>
          <Field label="What was it for?" value={what} onChangeText={setWhat} maxLength={80} error={tried && !what.trim() ? 'Write what was bought or paid.' : ''} testID="entry-what" />
          <View style={{ gap: S.sm }}><Txt t="small" c="soft" style={{ fontWeight: '600' }}>How was it paid?</Txt><Seg value={method} onChange={setMethod} options={[['cash', 'Cash from the drawer'], ['online', 'Online']]} /></View>
        </> : null}
        {mode === 'change' && kind === 'dep' ? <Field label="Receipt or passbook number" value={ref} onChangeText={setRef} maxLength={40} autoCorrect={false} /> : null}
        {tried && same ? <Txt t="small" c="bad">Nothing is changed yet.</Txt> : null}
        {mode !== 'other' ? <Field label={mode === 'remove' ? 'Why is it removed?' : 'Why is it changed?'} value={reason} onChangeText={setReason} maxLength={120} autoFocus={mode === 'remove'} error={tried && !reason.trim() ? 'Write a few words, so it can be understood later.' : ''} testID="entry-reason" /> : null}
      </Sheet>
    );
  }
  return (
    <Sheet open onClose={onClose} title={kind === 'exp' ? 'Expense' : kind === 'dep' ? 'Deposit' : 'Cash handed to you'}>
      <View style={{ gap: S.xs }}>{kind === 'exp' ? <Txt t="head">{move.title}</Txt> : null}<Txt t="hero" style={r.void ? { textDecorationLine: 'line-through' } : null}>{exact(now)}</Txt>{r.got && gotOther(r) ? <Txt t="small" c="soft">{r.name} wrote {exact(r.amount)}. The drawer counts what was written down, so the difference shows in the cash match.</Txt> : null}{move.tag && !gotOther(r) ? <Pill text={move.tag[0]} tone={move.tag[1]} /> : null}</View>
      <Card style={{ gap: S.sm }}>
        <Fact name="When" value={when(r.at, r.day)} />
        <Fact name="Written by" value={r.name} />
        {kind === 'exp' ? <Fact name="Paid" value={r.method === 'cash' ? 'With cash from the drawer' : 'Online, not from the drawer'} /> : null}
        {r.ref ? <Fact name="Receipt" value={r.ref} /> : null}
        {noteOf(r) ? <Fact name="Note" value={noteOf(r)} /> : null}
        {kind === 'hand' ? <Fact name="Received" value={r.got ? `${exact(r.got.amount)}, by ${r.got.by}, ${time(r.got.at)}` : 'Not yet. Press Received when the money is in your hands.'} tone={r.got ? (gotOther(r) ? 'bad' : 'ok') : 'warn'} /> : null}
        {r.void ? <Fact name="Removed" value={r.void.reason} tone="bad" /> : null}
        {(r.edits || []).length ? <><Line />{r.edits.map((x, i) => <Fact key={x.at} name={when(x.at, dayOf(x.at))} value={`${wasBefore(x, after(r, i))}. ${x.reason}`} />)}</> : null}
      </Card>
      {r.void ? null : (
        <View style={{ flexDirection: 'row', gap: S.sm, flexWrap: 'wrap' }}>
          {kind === 'hand' && !r.got ? <><Btn kind="main" icon={I.Check} title="Received" onPress={() => send(`${edit}/received`, {}, 'Received')} testID="entry-received" /><Btn title="Other amount" onPress={() => setMode('other')} testID="entry-other" /></> : null}
          <Btn icon={I.Pencil} title="Change" onPress={() => setMode('change')} testID="entry-change" />
          <Btn kind="bad" icon={I.Trash2} title="Remove" onPress={() => setMode('remove')} testID="entry-remove" />
        </View>)}
    </Sheet>
  );
}
