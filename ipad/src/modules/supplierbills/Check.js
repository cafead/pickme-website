// Checking a bill beside its photo, and saving it. The same page corrects a bill that is saved already (`correcting`).
import React, { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { S } from '../../core/theme';
import { post, put } from '../../core/api';
import { addDays, newId, plural, today } from '../../core/format';
import { done, wrong } from '../../core/haptic';
import { ask, Btn, Chips, Field, Section, Seg, toast, Toggle, Txt, Icons as I } from '../../ui';
import { billPath, day, days, editable, howMuch, refreshAll, rp, sumOf } from './data';
import Beside from './Beside';
import LineEdit, { Num } from './LineEdit';
import { DayField } from './Day';

// The draft is kept on the server a moment after each change, so nothing is lost when she goes away. A correction of a saved
// bill is only checked there, and counts when she saves it.
function useDraft(b, correcting) {
  const [d, setD] = useState(() => editable(b)); const [checks, setChecks] = useState(b.checks || { lines: {} }); const [state, setState] = useState('');
  const now = useRef(d); const dirty = useRef(false); const turn = useRef(0); const over = useRef(false);
  const send = useRef(null);
  send.current = async () => {
    const t = (turn.current += 1);
    try { const r = await (correcting ? post(`${billPath(b.id)}/check`, now.current) : put(billPath(b.id), now.current)); if (t === turn.current) { dirty.current = false; setChecks(r.checks); setState(''); } } catch (e) { if (t === turn.current && !over.current) setState(e.offline ? 'No internet. What you change is kept on this page and sent when it is back.' : e.message); }
  };
  useEffect(() => { now.current = d; if (!dirty.current) return undefined; const x = setTimeout(() => send.current(), 600); return () => clearTimeout(x); }, [d]);
  useEffect(() => { if (!state) return undefined; const x = setInterval(() => { if (dirty.current) send.current(); }, 6000); return () => clearInterval(x); }, [state]);
  useEffect(() => () => { if (dirty.current && !over.current && !correcting) put(billPath(b.id), now.current).catch(() => {}); }, [b.id, correcting]);
  const edit = (p) => { dirty.current = true; setD((o) => ({ ...o, ...(typeof p === 'function' ? p(o) : p) })); };
  return { d, edit, checks, state, dirty, finish: () => { over.current = true; dirty.current = false; } };
}

const old = (ad) => Boolean(ad) && Date.parse(today()) - Date.parse(ad) > 7 * 864e5;
export default function Check({ b, setup, correcting, onSaved, onCancel, onOpen, onAddPhoto, dirtyRef }) {
  const { d, edit, checks, state, dirty, finish } = useDraft(b, correcting);
  const [at, setAt] = useState(''); const [err, setErr] = useState({}); const [busy, setBusy] = useState(false); const sent = useRef({ text: '', key: '' });
  const paid = d.way; const jump = useRef(null); const spots = useRef({}); const spot = (k) => ({ ref: (n) => { spots.current[k] = n; }, collapsable: false }); const [mine, setMine] = useState({}); // her own choices of the ticks; without one, the likely answer
  if (dirtyRef) dirtyRef.current = dirty;
  const c = checks.lines || {}; const sum = sumOf(d.lines); const diff = checks.diff || 0;
  const goods = d.lines.filter((l) => l.supplyId && (c[l.id] || {}).adds); const priced = setup.costs ? d.lines.filter((l) => (c[l.id] || {}).dish && !c[l.id].dishOff) : [];
  const spent = (checks.spent || [])[0]; const toStock = mine.stock !== undefined ? mine.stock : correcting ? b.toStock : !old(d.date); const toPrices = mine.prices !== undefined ? mine.prices : correcting ? b.toPrices : true; const expense = mine.expense !== undefined ? mine.expense : !spent && !old(d.date);
  const unsure = d.lines.filter((l) => l.sure !== 'sure').length + Object.values(d.unsure).filter(Boolean).length; const right = (k) => () => edit({ unsure: clear(k) });
  const line = (id, p) => edit((o) => ({ lines: o.lines.map((l) => (l.id === id ? { ...l, ...p } : l)) }));
  const add = () => { const l = { id: newId('l'), name: '', meaning: '', qty: null, unit: '', price: null, total: null, sure: 'sure', why: '', supplyId: '', supplyName: '', supplyUnit: '', per: null, ingredientId: '' }; edit((o) => ({ lines: [...o.lines, l] })); setAt(l.id); };
  const clear = (k) => { const u = { ...d.unsure }; delete u[k]; return u; };
  const set = (k) => (v) => { edit({ [k]: v, unsure: clear(k) }); if (err[k]) setErr({ ...err, [k]: '' }); };

  const save = async () => {
    const e = {}; if (!d.supplier.trim()) e.supplier = 'Write who the bill is from.'; if (!d.date) e.date = 'Choose the day on the bill.'; else if (d.date > today()) e.date = 'This day has not come yet.'; if (!(d.total > 0)) e.total = 'Write the total of the bill.'; if (!correcting && !paid) e.paid = 'Choose how it was paid.';
    setErr(e); if (Object.keys(e).length) { wrong(); toast(Object.values(e)[0], 'bad'); jump.current(spots.current[Object.keys(e)[0]]); return; }
    if (unsure && !(await ask(`${plural(unsure, 'thing')} not checked yet`, 'Claude was not sure about what is marked. Save the bill as it is?', 'Save the bill', { bad: false, no: 'Look again' }))) return;
    if (!correcting && (checks.twins || []).length && !(await ask('Is this bill in the list already?', `${checks.twins[0].no} from ${checks.twins[0].supplier} looks the same: ${rp(checks.twins[0].total)}. Save this one too?`, 'Save it too', { no: 'Do not save' }))) return;
    if (diff && d.lines.length && !(await ask('The lines do not add up', `They come to ${rp(checks.adds)}, and the total says ${rp(d.total)}: ${rp(Math.abs(diff))} ${diff > 0 ? 'more' : 'less'}. Save it like this?`, 'Save it like this', { bad: false, no: 'Look again' }))) return;
    setBusy(true);
    const body = { ...d, toStock: toStock && goods.length > 0, toPrices: toPrices && priced.length > 0, correct: Boolean(correcting), ...(correcting ? {} : { pay: { method: paid, expense }, due: paid === 'none' ? d.due : '' }) };
    const text = JSON.stringify(body); if (sent.current.text !== text) sent.current = { text, key: newId('k') }; // the same save sent twice keeps its key
    try {
      const r = await post(`${billPath(b.id)}/save`, { ...body, key: sent.current.key });
      finish(); done(); toast(r.stuck ? `${r.no} is saved, but one step did not work` : `${r.no} is saved`, r.stuck ? 'bad' : 'ok'); refreshAll(b.id); onSaved(r);
    } catch (x) { wrong(); toast(x.message, 'bad'); setBusy(false); }
  };

  const typed = d.supplier.trim().toLowerCase(); const shops = d.supplierId ? [] : setup.suppliers.filter((s) => !typed || s.name.toLowerCase().includes(typed)).slice(0, 5);
  return (
    <Beside files={b.files} jump={jump} footer={(
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.md }}>
        <View style={{ flex: 1 }}><Txt t="figure">{d.total ? rp(d.total) : 'No total yet'}</Txt><Txt t="small" c={state || unsure || diff ? 'warn' : 'faint'} numberOfLines={2}>{state || (unsure ? `${plural(unsure, 'thing')} to check` : diff ? `${rp(Math.abs(diff))} do not add up` : plural(d.lines.length, 'line'))}</Txt></View>
        {correcting ? <Btn kind="quiet" title="Cancel" onPress={onCancel} /> : null}
        <Btn kind="main" title={correcting ? 'Save the correction' : 'Save the bill'} onPress={save} busy={busy} testID="bill-save" />
      </View>)}>
      <Hints b={b} d={d} checks={checks} onOpen={onOpen} />
      <Section title="The bill">
        <View {...spot('supplier')} style={{ gap: S.sm }}>
          <Field label="From" value={d.supplier} placeholder="The shop's name" onChangeText={(v) => { edit({ supplier: v, supplierId: '', unsure: clear('supplier') }); if (err.supplier) setErr({ ...err, supplier: '' }); }} error={err.supplier} testID="bill-supplier" />
          {d.unsure.supplier ? <Unsure text={d.unsure.supplier} onRight={right('supplier')} /> : null}
          {shops.length ? <Chips options={shops.map((s) => [s.id, s.name])} value={d.supplierId} onChange={(id) => edit({ supplierId: id, supplier: setup.suppliers.find((s) => s.id === id).name, unsure: clear('supplier') })} /> : null}
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.md }}>
          <View {...spot('date')} style={{ flexGrow: 1, flexBasis: 220, gap: S.sm }}><DayField label="Day on the bill" value={d.date} onChange={set('date')} max={today()} quick={[['Today', today()], ['Yesterday', addDays(today(), -1)]]} error={err.date} />{d.unsure.date ? <Unsure text={d.unsure.date} onRight={right('date')} /> : checks.dateOdd === 'old' ? <Unsure text="This is more than half a year ago. Is the day right?" /> : null}</View>
          <View style={{ flexGrow: 1, flexBasis: 140, gap: S.sm }}><Field label="Bill number" value={d.billNo} onChangeText={set('billNo')} testID="bill-no" />{d.unsure.billNo ? <Unsure text={d.unsure.billNo} onRight={right('billNo')} /> : null}</View>
        </View>
      </Section>
      <Section title="What was bought" note={d.lines.length ? 'Tap a line to correct it' : 'Nothing written yet. The total alone is enough to save, but then there are no prices to compare.'}>
        <View>{d.lines.map((l, i) => <LineEdit key={l.id} l={l} c={c[l.id]} setup={setup} open={at === l.id} onOpen={() => setAt(at === l.id ? '' : l.id)} onChange={(p) => line(l.id, p)} onRemove={() => { edit((o) => ({ lines: o.lines.filter((x) => x.id !== l.id) })); setAt(''); }} last={i === d.lines.length - 1} />)}</View>
        <Btn small icon={I.Plus} title="Add a line" onPress={add} style={{ alignSelf: 'flex-start' }} testID="line-add" />
      </Section>
      <Section title="The money">
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><Txt c="soft">The lines together</Txt><Txt t="strong" style={{ fontVariant: ['tabular-nums'] }}>{rp(sum)}</Txt></View>
        <View {...spot('total')} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.md }}>
          <Num label="Discount" style={{ flexGrow: 1, flexBasis: 110 }} value={d.discount} onChange={set('discount')} testID="bill-discount" />
          <Num label="VAT added" style={{ flexGrow: 1, flexBasis: 110 }} value={d.vat} onChange={set('vat')} testID="bill-vat" />
          <Num label="Total to pay" style={{ flexGrow: 1, flexBasis: 130 }} value={d.total} onChange={set('total')} testID="bill-total" />
        </View>
        {err.total ? <Txt t="small" c="bad">{err.total}</Txt> : null}
        {['discount', 'vat', 'total'].filter((k) => d.unsure[k]).map((k) => <Unsure key={k} text={d.unsure[k]} onRight={right(k)} />)}
        {diff ? <View style={{ gap: S.sm }}><Unsure text={`The lines come to ${rp(checks.adds)}, the bill says ${rp(d.total)}: ${rp(Math.abs(diff))} ${diff > 0 ? 'more' : 'less'}. Look for a wrong figure or a missing line.`} /><Btn small title={`Use ${rp(checks.adds)} as the total`} onPress={() => edit({ total: checks.adds })} style={{ alignSelf: 'flex-start' }} /></View> : null}
        {!d.total && sum ? <Btn small title={`Use ${rp(sum - (d.discount || 0) + (d.vat || 0))} as the total`} onPress={() => { edit({ total: Math.round((sum - (d.discount || 0) + (d.vat || 0)) * 100) / 100 }); setErr({ ...err, total: '' }); }} style={{ alignSelf: 'flex-start' }} testID="use-sum" /> : null}
      </Section>
      <Section title={correcting ? 'With the correction' : 'When you save'} note={correcting ? 'Only the difference is changed in the stock and the expenses' : undefined}>
        {correcting ? null : (
          <View {...spot('paid')} style={{ gap: S.sm }}>
            <Txt t="small" c="soft" style={{ fontWeight: '600' }}>How was it paid?</Txt>
            <Seg options={[['cash', 'Cash of the cafe'], ['online', 'Online'], ['none', 'Not yet']]} value={paid} onChange={(v) => { edit({ way: v }); setErr({ ...err, paid: '' }); }} />
            {err.paid ? <Txt t="small" c="bad">{err.paid}</Txt> : null}
            {paid === 'none' ? <DayField label="To be paid by" empty="No day set" value={d.due} onChange={(v) => edit({ due: v })} min={today()} clear="No day" quick={[['In a week', 7], ['In 15 days', 15], ['In a month', 30]].map(([t, n]) => [t, addDays(today(), n)])} /> : null}
            {paid && paid !== 'none' ? <Toggle title="Write it in the expenses" note={spent ? `${rp(spent.amount)} "${spent.what}" by ${spent.name} is there already, so this is off.` : `Under today, ${paid === 'cash' ? 'and it comes off the cash drawer' : 'as paid online'}.${old(d.date) && mine.expense === undefined ? ' Off, because the bill is older than a week.' : ''}`} value={expense} onChange={(v) => setMine({ ...mine, expense: v })} /> : null}
          </View>
        )}
        <Toggle title="Add it to the stock" note={goods.length ? `${goods.map((l) => `${l.supplyName} +${howMuch(c[l.id].adds, l.supplyUnit)}`).join(', ')}.${!correcting && old(d.date) && mine.stock === undefined ? ' Off, because the bill is older than a week.' : ''}` : 'No line is matched to the stock yet. Open a line to choose what it is.'} value={toStock && goods.length > 0} disabled={!goods.length} onChange={(v) => setMine({ ...mine, stock: v })} last={!setup.costs} />
        {setup.costs ? <Toggle title="Use the new prices in the dish costs" note={priced.length ? `${priced.map((l) => c[l.id].dish).join(', ')}, ${d.date ? `from ${day(d.date)}` : 'from the day on the bill'}.` : 'No line has a price for one of the ingredients yet.'} value={toPrices && priced.length > 0} disabled={!priced.length} onChange={(v) => setMine({ ...mine, prices: v })} last /> : null}
        <Field label="Note" value={d.note} onChangeText={(v) => edit({ note: v })} placeholder="Anything to remember about this bill" testID="bill-note" />
      </Section>
      {onAddPhoto && !b.files.length ? <Btn icon={I.Camera} title="Add a photo of the bill" onPress={onAddPhoto} style={{ alignSelf: 'flex-start' }} /> : null}
    </Beside>
  );
}
// Something Claude or the server is not sure about, with a way to say that it is right.
const Unsure = ({ text, onRight }) => <View style={{ gap: S.sm }}><Txt t="small" c="warn">{text}</Txt>{onRight ? <Btn small icon={I.Check} title="This is right" onPress={onRight} style={{ alignSelf: 'flex-start' }} /> : null}</View>;

// What Claude or the server noticed about the whole bill.
function Hints({ b, d, checks, onOpen }) {
  const twin = (checks.twins || [])[0]; const note = b.read && b.read.note; const ups = d.lines.filter((l) => { const w = ((checks.lines || {})[l.id] || {}).before; return w && w.moved && w.pct > 0; }).length;
  if (!twin && !note && !ups) return null;
  return (
    <Section style={{ gap: S.sm }}>
      {ups ? <Txt t="strong" c="bad">{ups === 1 ? 'One price went up' : `${ups} prices went up`} on this bill</Txt> : null}
      {note ? <Txt t="small" c="soft">{note}</Txt> : null}
      {twin ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: S.sm }}><Txt t="small" c="warn" style={{ flexShrink: 1 }}>{twin.no} looks like the same bill: {twin.supplier}, {days(twin.date)}, {rp(twin.total)}.</Txt><Btn small title={`Open ${twin.no}`} onPress={() => onOpen(twin.id)} /></View> : null}
    </Section>
  );
}
