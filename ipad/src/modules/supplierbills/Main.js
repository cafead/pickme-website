import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { shareFromServer } from '../../core/out';
import { S } from '../../core/theme';
import { useLive } from '../../core/live';
import { today, dayName, dayOf, plural } from '../../core/format';
import { post } from '../../core/api';
import { useNav } from '../../nav/context';
import { act, Btn, Columns, Empty, IconBtn, Level, Load, Pill, Rise, Row, Screen, SearchBox, Section, Seg, Txt, Icons as I } from '../../ui';
import { P, billPath, pc, refreshAll, rp } from './data';
import { BillRow, dueText } from './bits';
import AddBill from './AddBill';
import { Prices } from './Prices';
import { Suppliers } from './Supplier';

const TABS = [['bills', 'Bills'], ['pay', 'To pay'], ['prices', 'Prices'], ['suppliers', 'Suppliers']];
export default function Main({ params, push }) {
  const { width } = useNav();
  const [tab, setTab] = useState(params.tab || 'bills'); const [adding, setAdding] = useState(false);
  const [month, setMonth] = useState(''); const [q, setQ] = useState(''); const [find, setFind] = useState('');
  useEffect(() => { const t = setTimeout(() => setFind(q.trim()), 350); return () => clearTimeout(t); }, [q]);
  useEffect(() => { if (params.tab) setTab(params.tab); }, [params.tab]);
  const top = useLive(P, 20); const other = useLive(month && !find ? `${P}?month=${month}` : null, 60); const hits = useLive(find ? `${P}?q=${encodeURIComponent(find)}` : null, 60);
  const [busy, setBusy] = useState(false); const pictures = async () => { setBusy(true); await act(() => shareFromServer(`${P}/pictures.zip`, `Pick Me supplier bills ${today()}.zip`)); setBusy(false); };
  const d = top.data; const openBill = (id) => push('bill', { id });
  return (
    <Screen title="Supplier bills" live={top} note="What the cafe buys, what it costs, and what is still to pay"
      actions={<Btn kind="main" icon={I.Camera} title="Add a bill" onPress={() => setAdding(true)} testID="add-bill" />}
      head={<Seg options={TABS.map(([v, t]) => [v, t, v === 'pay' && d ? d.unpaid.length : v === 'prices' && d ? d.rising : 0])} value={tab} onChange={setTab} small={width < 560} style={{ marginBottom: S.xs }} />}>
      {d && d.drafts.length ? <Rise><Drafts list={d.drafts} onOpen={openBill} /></Rise> : null}
      {tab === 'bills' ? (
        <>
          <SearchBox value={q} onChange={setQ} placeholder="Search a supplier, a thing, a bill number" />
          {find ? <Found of={hits} find={find} onOpen={openBill} /> : <Load of={month ? other : top}>{(m) => (m.count || d && d.drafts.length ? <Month d={m} claude={d && d.claude} setMonth={setMonth} onOpen={openBill} push={push} /> : <First onAdd={() => setAdding(true)} />)}</Load>}
          {d && d.count && !find ? <Section title="Photos of the bills" note="They are not in the weekly backup by email. Keep a copy of them now and then."><Btn icon={I.Download} title="Save all photos" busy={busy} onPress={pictures} style={{ alignSelf: 'flex-start' }} testID="save-photos" /></Section> : null}
          {d && d.deleted.length && !find ? <Deleted list={d.deleted} /> : null}
        </>
      ) : tab === 'pay' ? <Load of={top}>{(x) => <ToPay d={x} onOpen={openBill} />}</Load>
        : tab === 'prices' ? <Prices push={push} /> : <Suppliers push={push} />}
      <AddBill open={adding} onClose={() => setAdding(false)} claude={d && d.claude} onOpen={openBill} />
    </Screen>
  );
}

const First = ({ onAdd }) => <Section><Empty quiet icon={I.ScanLine} title="No supplier bills yet" text="Photograph a bill and Claude reads the lines and prices. You check them, and the app keeps the prices, so it can tell you when one goes up." action="Add the first bill" onAction={onAdd} /></Section>;
const Drafts = ({ list, onOpen }) => <Section title="To check" note="Not counted anywhere until you save them">{<View>{list.map((b, i) => <BillRow key={b.id} b={b} onPress={() => onOpen(b.id)} last={i === list.length - 1} />)}</View>}</Section>;

function Found({ of, find, onOpen }) {
  return <Section title={`Bills with "${find}"`}><Load of={of} empty={(x) => (x.rows.length ? null : <Empty icon={I.Search} title="No bill with these words" text="Try the supplier's name, one word of a line, or the number on the bill." />)}>{(x) => <View>{x.rows.map((b, i) => <BillRow key={b.id} b={b} onPress={() => onOpen(b.id)} last={i === x.rows.length - 1} />)}</View>}</Load></Section>;
}

function Month({ d, claude, setMonth, onOpen, push }) {
  const m = d.month; const change = m.before && m.before.total > 0 && m.after ? ((m.total - m.before.total) / m.before.total) * 100 : null; const most = Math.max(1, ...m.suppliers.map((s) => s.total));
  const step = <View style={{ flexDirection: 'row' }}><IconBtn icon={I.ChevronLeft} label="The month before" disabled={!m.older || !m.before} onPress={() => setMonth(m.before.id)} /><IconBtn icon={I.ChevronRight} label="The month after" disabled={!m.after} onPress={() => setMonth(m.after)} /></View>;
  return (
    <Columns at={760}
      left={<Section title={m.name} note={plural(m.count, 'bill')} right={step}>{d.rows.length ? <View>{d.rows.map((b, i) => <BillRow key={b.id} b={b} onPress={() => onOpen(b.id)} last={i === d.rows.length - 1} />)}</View> : <Empty icon={I.Receipt} title="No bills in this month" text={m.older ? 'The arrows above go to the other months.' : 'Bills you save appear here.'} />}</Section>}
      right={<>
        <Section title={`Bought in ${m.name.split(' ')[0]}`}>
          <View><Txt t="figure">{rp(m.total)}</Txt>{m.before && m.before.total > 0 ? <Txt t="small" c="soft">{change === null ? `${rp(m.before.total)} in the whole month before` : `${pc(change)} ${change > 0 ? 'more' : 'less'} than the month before`}</Txt> : null}</View>
          {m.suppliers.map((s) => <View key={s.id} style={{ gap: S.xs }}><Row title={s.name} sub={plural(s.count, 'bill')} value={rp(s.total)} last onPress={() => push('supplier', { id: s.id })} style={{ minHeight: 48 }} /><Level value={s.total / most} /></View>)}
        </Section>
        {claude ? <Reading c={claude} /> : null}
      </>} />
  );
}
// How far the reading can be trusted, measured on her own bills and not promised.
function Reading({ c }) {
  const r = c.record; const share = r.lines ? Math.round((r.right / r.lines) * 100) : 0;
  return (
    <Section title="How well bills are read" right={!c.on ? <Pill text="Off" /> : c.usedUp ? <Pill tone="warn" text="Limit used up" /> : null}>
      <Txt t="small" c="soft">{r.bills ? `${share} of 100 lines needed no correction, in the last ${plural(r.bills, 'bill')} that Claude read.` : 'No bill has been read yet.'}{r.bills < 10 ? ' Handwritten Nepali bills are still being tried out, so check every line.' : ''}</Txt>
      {c.on ? <Txt t="tiny" c="faint">Claude credit used this month: ${c.usd.toFixed(2)} of ${c.limit}, ${c.here.toFixed(2)} of it for bills.</Txt> : <Txt t="tiny" c="faint">Claude is not switched on. Bills can be written by hand.</Txt>}
    </Section>
  );
}

function ToPay({ d, onOpen }) {
  if (!d.unpaid.length) return <Section><Empty icon={I.CircleCheck} title="Every supplier is paid" text="A bill saved as not paid yet is listed here with the day it should be paid." /></Section>;
  const late = d.unpaid.filter((b) => b.late);
  return (
    <Section title="Bills to pay" note={late.length ? `${plural(late.length, 'bill')} late` : plural(d.unpaid.length, 'bill')} right={<Txt t="figure">{rp(d.owed)}</Txt>}>
      <View>{d.unpaid.map((b, i) => <Row key={b.id} icon={I.Clock} tone={b.late ? 'bad' : 'warn'} title={b.supplier} sub={`${dueText(b)} · ${b.no}${b.left < b.total ? ` · ${rp(b.total - b.left)} of ${rp(b.total)} is paid` : ''}`} value={rp(b.left)} onPress={() => onOpen(b.id)} last={i === d.unpaid.length - 1} testID={`pay-${b.id}`} />)}</View>
    </Section>
  );
}
function Deleted({ list }) {
  const [open, setOpen] = useState(false);
  return (
    <Section title="Deleted bills" note="Kept for 30 days" action={open ? 'Hide' : `Show ${list.length}`} onAction={() => setOpen(!open)}>
      {open ? <View>{list.map((b, i) => <Row key={b.id} icon={I.Trash2} title={b.supplier} sub={`${b.no} · ${rp(b.total)} · deleted ${dayName(dayOf(b.deletedAt)).toLowerCase()}`} last={i === list.length - 1} right={<Btn small title="Bring it back" onPress={async () => { if (await act(() => post(`${billPath(b.id)}/restore`), `${b.no} is back`)) refreshAll(b.id); }} />} />)}</View> : null}
    </Section>
  );
}
