// The homepage: "Today at a glance" on top (owner, 28 Dec 2026), the kind line above it, then what waits for her, the live
// orders, money, stock, the days, what is coming, her tasks, and a door to every part of the app.
import React from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { SERIF_ITALIC, S, R, T, useC } from '../../core/theme';
import { settle, vanish } from '../../core/motion';
import { useSession } from '../../core/session';
import { change, refresh, useLive } from '../../core/live';
import { post } from '../../core/api';
import { taskOrder, useNotes } from '../../core/notes';
import { adLabel, ago, bsLabel, dayName, lines, plural, rs, t12, weekday } from '../../core/format';
import { useNav } from '../../nav/context';
import { act, Badge, Bone, Btn, Card, Columns, Count, DayBars, Empty, Gauge, Icons as I, IconBtn, Level, Line, Load, Pill, Press, Row, SalesCurve, Rise, Screen, Section, Split, Txt } from '../../ui';
import { NoteSheet, QuickTask, TaskRow } from '../notes/Notes';
import { CALM, KIND, SLOW, STEP, lowOnes, openOrders, useNeeds, useSales } from './data';

const hello = (h) => (h < 4 ? 'Good night' : h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening');

export default function Home() {
  const { width } = useNav();
  const me = useSession();
  const sales = useSales();
  const needs = useNeeds();
  const orders = openOrders(needs.orders.data);
  const day = useLive('/api/admin/ipad/today', 3600);
  const wide = width >= 880;
  const line = needs.orders.data ? [sales.now.data ? `${plural(sales.now.data.orders, 'order')} so far today` : '', orders.length ? `${orders.length} still open` : 'nothing waiting in the kitchen', needs.list.length ? `${plural(needs.list.length, 'thing')} for you below` : ''].filter(Boolean).join(', ') : 'Getting the latest from the cafe';
  return (
    <Screen title={`${hello(sales.hour)}, ${me.name.split(' ')[0]}`} note={`${weekday(sales.day)}, ${adLabel(sales.day)} (${bsLabel(sales.day)}). ${line}.`} live={[sales.now, needs.orders, needs.duties, needs.stock]} actions={<Bell />} wash={day.data && day.data.photo} testID="home">
      <Quote />
      <Rise n={1}><Glance sales={sales} orders={orders} wide={wide} /></Rise>
      {wide ? (
        <Columns
          left={<><Rise n={2}><LiveOrders live={needs.orders} list={orders} /></Rise><Rise n={4}><Days sales={sales} /></Rise><Rise n={6}><Best sales={sales} /></Rise><Rise n={7}><Coming /></Rise></>}
          right={<><Rise n={3}><Needs needs={needs} /></Rise><Rise n={5}><Tasks /></Rise><Rise n={6}><Stock live={needs.stock} /></Rise><Rise n={8}><Team /></Rise></>} />
      ) : (
        <>
          <Rise n={2}><Needs needs={needs} /></Rise>
          <Rise n={3}><LiveOrders live={needs.orders} list={orders} /></Rise>
          <Rise n={4}><Tasks /></Rise>
          <Rise n={5}><Days sales={sales} /></Rise>
          <Rise n={6}><Best sales={sales} /></Rise><Rise n={6}><Stock live={needs.stock} /></Rise><Rise n={7}><Coming /></Rise><Rise n={8}><Team /></Rise>
        </>
      )}
      <Rise n={9}><Everything /></Rise>
    </Screen>
  );
}

function Bell() {
  const live = useLive('/api/desk/notices', CALM);
  const { go } = useNav();
  const n = live.data ? live.data.unread : 0;
  return <IconBtn icon={I.Bell} label={n ? `Notifications, ${n} new` : 'Notifications'} dot={n > 0} onPress={() => go('notices')} testID="bell" size={22} />;
}
function Quote() {
  const C = useC();
  const live = useLive('/api/admin/ipad/today', 3600);
  const q = live.data && live.data.quote;
  return (
    <Rise n={0}>
      <View style={{ flexDirection: 'row', gap: S.lg, alignItems: 'center', minHeight: 40 }}>
        <View style={{ width: 3, alignSelf: 'stretch', borderRadius: 2, backgroundColor: C.gold }} />
        {q ? <View style={{ flex: 1 }}><Txt style={{ fontFamily: SERIF_ITALIC, fontSize: 25, lineHeight: 32 }}>{q.text}</Txt>{q.by ? <Txt t="small" c="faint">{q.by}</Txt> : null}</View> : <Bone w={320} h={22} />}
      </View>
    </Rise>
  );
}

/* ---------- today at a glance ---------- */
function Figure({ label, value, format = rs, sub, onPress, children, tone }) {
  const C = useC();
  const inside = <><Txt t="small" c="soft">{label}</Txt>{value === null || value === undefined ? <Bone w={90} h={24} style={{ marginVertical: 3 }} /> : <Count value={value} format={format} style={[T.figure, { color: C.ink }]} />}{sub ? <Txt t="tiny" c={tone || 'faint'} numberOfLines={2}>{sub}</Txt> : null}{children}</>;
  return onPress ? <Press still onPress={onPress} label={`${label}: ${value === null || value === undefined ? 'loading' : format(value)}`} style={{ flex: 1, minWidth: 130, gap: 2 }}>{inside}</Press> : <View style={{ flex: 1, minWidth: 130, gap: 2 }}>{inside}</View>;
}
function Glance({ sales, orders, wide }) {
  const C = useC();
  const { go } = useNav();
  const cash = useLive('/api/desk/cash', CALM); const bank = useLive(`/api/desk/bank?day=${sales.day}`, CALM);
  const t = sales.now.data; const up = sales.change !== null && sales.change >= 0;
  const online = bank.data ? (bank.data.rows || []).reduce((s, r) => s + (r.total || r.amount || 0), 0) : null;
  const drawer = cash.data ? (cash.data.open ? cash.data.open.expected : 0) : null;
  const wait = orders.filter((o) => o.status === 'pending').length;
  return (
    <Card pad={S.xl} style={{ gap: S.lg }} testID="glance">
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: S.lg, flexWrap: 'wrap' }}>
        <View style={{ flexGrow: 1 }}>
          <Txt t="small" c="soft">Sales today</Txt>
          {t ? <Count value={sales.total} style={[T.hero, { color: C.ink }]} testID="sales-today" maxFontSizeMultiplier={1.3} /> : <Bone w={220} h={44} style={{ marginVertical: 4 }} />}
          {sales.change !== null ? <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.sm, flexWrap: 'wrap' }}><Pill tone={up ? 'ok' : 'bad'} icon={up ? I.TrendingUp : I.TrendingDown} text={`${Math.abs(sales.change)}% ${up ? 'more' : 'less'}`} /><Txt t="small" c="soft" style={{ flexShrink: 1 }}>than last {sales.weekday} by this time ({rs(sales.by)})</Txt></View> : <Txt t="small" c="soft">{sales.before.data && !sales.before.data.total ? `No sales were written down last ${sales.weekday}` : sales.before.data ? `Last ${sales.weekday} had no sales yet at this time` : ' '}</Txt>}
        </View>
        <View style={{ flexDirection: 'row', gap: S.lg }}>
          <Key color={C.gold} text="Today" /><Key color={C.before} dotted text={`Last ${sales.weekday}`} />
        </View>
      </View>
      {t ? <SalesCurve today={t.hourTotals} before={sales.before.data ? sales.before.data.hourTotals : null} now={sales.hour} beforeName={`Last ${sales.weekday}`} height={wide ? 240 : 210} /> : <Bone h={wide ? 240 : 210} r={R.md} />}
      <Line />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.lg }}>
        <Figure label="Live orders" value={sales.now.data ? orders.length : null} format={(n) => String(n)} sub={wait ? `${wait} not received yet` : 'All received'} tone={wait ? 'bad' : 'ok'} onPress={() => go('orders')} />
        <Figure label="Cash in the drawer" value={drawer} sub={cash.data && !cash.data.open ? 'The drawer is not open' : 'Should be there now'} onPress={() => go('money')} />
        <Figure label="Fonepay and online" value={online} sub="Straight to the bank" onPress={() => go('money')} />
        <Figure label="Average order" value={t ? t.average : null} sub={t ? plural(t.orders, 'order') : ' '} />
      </View>
    </Card>
  );
}
const Key = ({ color, text, dotted }) => <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>{dotted ? <View style={{ flexDirection: 'row', gap: 3 }}>{[0, 1, 2].map((i) => <View key={i} style={{ width: 3, height: 3, borderRadius: 2, backgroundColor: color }} />)}</View> : <View style={{ width: 15, height: 3, borderRadius: 2, backgroundColor: color }} />}<Txt t="tiny" c="soft">{text}</Txt></View>;

/* ---------- what waits for her ---------- */
function Needs({ needs }) {
  const { go } = useNav();
  const answer = (a, yes) => act(async () => { await post(`/api/admin/approvals/${a.id}`, { ok: yes }); refresh('/api/desk/approvals'); }, yes ? 'Approved' : 'Refused');
  const got = (h) => act(async () => { await post(`/api/admin/handovers/${h.id}/received`, {}); change('/api/desk/duties', (d) => ({ ...d, handover: { ...d.handover, waiting: d.handover.waiting.filter((x) => x.id !== h.id) } })); refresh('/api/desk/duties', '/api/desk/cash', '/api/desk/handovers'); }, 'Received');
  const seen = (c) => act(async () => { await post(`/api/desk/calls/${c.id}/done`); refresh('/api/desk/calls'); }, 'Done');
  return (
    <Section title="Needs you" right={<Badge n={needs.list.length} />} gap={S.xs} testID="needs">
      {!needs.ready ? <View style={{ gap: S.md, paddingVertical: S.sm }}><Bone h={40} /><Bone h={40} /></View> : !needs.list.length ? <Empty icon={I.CircleCheck} title="Nothing is waiting" text="New orders, cash to receive and low stock show here." style={{ paddingVertical: S.lg }} /> : needs.list.map((x, i) => (
        <Animated.View key={x.key} layout={settle} exiting={vanish}>
          <Row icon={I[x.icon]} tone={x.tone} title={x.title} sub={x.sub} last={i === needs.list.length - 1}
            right={x.ask ? <View style={{ flexDirection: 'row', gap: 6 }}><Btn small title="Refuse" onPress={() => answer(x.ask, false)} /><Btn small kind="main" title="Approve" onPress={() => answer(x.ask, true)} /></View> : x.hand ? <Btn small kind="main" title="Received" onPress={() => got(x.hand)} testID="received" /> : x.call ? <Btn small title="Done" onPress={() => seen(x.call)} /> : <Btn small title={x.button} onPress={() => go(...x.to)} />} />
        </Animated.View>))}
    </Section>
  );
}

/* ---------- live orders ---------- */
function Steps({ n, tone }) { const C = useC(); return <View style={{ flexDirection: 'row', gap: 3 }}>{[1, 2, 3, 4].map((i) => <View key={i} style={{ flex: 1, height: 5, borderRadius: 3, backgroundColor: i <= n ? C[tone] : C.line, transitionProperty: 'backgroundColor' }} />)}</View>; }
function LiveOrders({ live, list }) {
  const C = useC();
  const { go } = useNav();
  return (
    <Section title="Live orders" note={list.length ? undefined : 'Website, app and phone orders appear here the moment they come'} action={list.length ? 'See all' : undefined} onAction={() => go('orders')} testID="live-orders" bleed gap={S.sm}>
      <Load of={live} rows={2}>{() => (list.length ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: S.lg, gap: S.md }}>
          {list.slice(0, 12).map((o) => { const [name, tone, n] = STEP[o.status]; const stage = o.delivery && o.delivery.stage && o.delivery.stage.text; return (
            <Animated.View key={o.id} layout={settle} exiting={vanish}>
              <Press onPress={() => go('orders', 'order', { id: o.id })} label={`${o.name || o.id}, ${name}, ${rs(o.total)}`} style={{ width: 236, gap: S.sm, padding: S.md, borderRadius: R.md, backgroundColor: C.dark ? C.sunk : C.bg, borderWidth: StyleSheet.hairlineWidth, borderColor: C.line }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.sm }}><Txt t="strong" numberOfLines={1} style={{ flex: 1 }}>{o.tableNo ? `Table ${o.tableNo}` : o.name || 'Guest'}</Txt><Pill text={name} tone={tone} /></View>
                <Steps n={n} tone={tone} />
                <Txt t="small" c="soft" numberOfLines={2} style={{ minHeight: 38 }}>{lines(o.lines)}</Txt>
                <View style={{ flexDirection: 'row' }}><Txt t="tiny" c="faint" style={{ flex: 1 }} numberOfLines={1}>{stage || KIND[o.type] || o.type}, {ago(o.createdAt)}</Txt><Txt t="small" style={{ fontWeight: '700', fontVariant: ['tabular-nums'] }}>{rs(o.total)}</Txt></View>
              </Press>
            </Animated.View>); })}
        </ScrollView>) : <Empty icon={I.Coffee} title="No open orders" text="The kitchen is free right now." style={{ paddingVertical: S.lg }} />)}</Load>
    </Section>
  );
}

/* ---------- the days, and how people paid ---------- */
const WAYS = ['Cash', 'Fonepay', 'Card', 'eSewa'];
function Days({ sales }) {
  const d = sales.month.data;
  const total = d ? Object.values(sales.days).slice(-7).reduce((s, x) => s + x.total, 0) : 0; const before = d ? Object.values(sales.days).slice(0, 7).reduce((s, x) => s + x.total, 0) : 0;
  return (
    <Section title="Last 14 days" note={d ? `${rs(total)} in 7 days with today so far, ${rs(before)} in the 7 before` : ' '} gap={S.lg}>
      <Load of={sales.month}>{(m) => <><DayBars days={sales.days} height={160} />{(m.byPayment || []).some((p) => p.total > 0) ? <><Line /><View style={{ gap: S.sm }}><Txt t="small" c="soft" style={{ fontWeight: '600' }}>How people paid</Txt><Split order={WAYS} parts={(m.byPayment || []).map((p) => ({ name: p.payment, value: p.total }))} /></View></> : null}</>}</Load>
    </Section>
  );
}
function Best({ sales }) {
  return (
    <Section title="Best sellers" note="The last 14 days">
      <Load of={sales.month} empty={(d) => ((d.best || []).length ? null : <Empty icon={I.Star} title="Nothing sold yet" text="The most loved items show here." />)}>
        {(d) => { const top = d.best.slice(0, 6); const max = top[0].qty; return <View style={{ gap: S.md }}>{top.map((b, i) => <View key={b.name} accessible style={{ gap: 5 }}><View style={{ flexDirection: 'row', gap: S.md, alignItems: 'baseline' }}><Txt t="small" c="faint" style={{ width: 16, fontVariant: ['tabular-nums'] }}>{i + 1}</Txt><Txt t="small" style={{ flex: 1, fontWeight: '600' }} numberOfLines={1}>{b.name}</Txt><Txt t="small" c="soft" style={{ fontVariant: ['tabular-nums'] }}>{b.qty} sold</Txt><Txt t="small" style={{ width: 86, textAlign: 'right', fontWeight: '600', fontVariant: ['tabular-nums'] }}>{rs(b.total)}</Txt></View><View style={{ marginLeft: 28 }}><Level value={b.qty / max} h={5} tone="gold" /></View></View>)}</View>; }}
      </Load>
    </Section>
  );
}

/* ---------- stock ---------- */
function Stock({ live }) {
  const C = useC();
  const { go } = useNav();
  return (
    <Section title="Low stock" action="Open" onAction={() => go('stock')} gap={S.sm}>
      <Load of={live} rows={3}>{(d) => {
        const counted = d.items.filter((i) => i.left !== null); const low = lowOnes(d);
        if (!counted.length) return <Empty icon={I.Package} title="Nothing counted yet" text="Write how much is left of each thing, and the low ones show here." action="Count the stock" onAction={() => go('stock')} style={{ paddingVertical: S.lg }} />;
        if (!low.length) return <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.lg, paddingVertical: S.sm }}><Gauge value={1} size={84} tone="ok"><I.CircleCheck size={24} color={C.ok} /></Gauge><View style={{ flex: 1 }}><Txt t="strong">Enough of everything</Txt><Txt t="small" c="soft">{plural(counted.length, 'thing')} counted</Txt></View></View>;
        return <View style={{ gap: S.md }}>{low.slice(0, 6).map((i) => <View key={i.id} accessible style={{ gap: 5 }}><View style={{ flexDirection: 'row', gap: S.sm }}><Txt t="small" style={{ flex: 1, fontWeight: '600' }} numberOfLines={1}>{i.name}</Txt><Txt t="small" c={i.out ? 'bad' : 'warn'}>{i.out ? 'None left' : `${i.left} ${i.unit} left`}{i.ordered ? ', ordered' : ''}</Txt></View><Level value={i.low ? i.left / (i.low * 2) : 0} tone={i.out ? 'bad' : 'warn'} h={5} /></View>)}{low.length > 6 ? <Txt t="small" c="faint">and {low.length - 6} more</Txt> : null}</View>;
      }}</Load>
    </Section>
  );
}

/* ---------- coming up, tasks, team ---------- */
function Coming() {
  const live = useLive('/api/team/coming-up', SLOW);
  const { go } = useNav();
  return (
    <Section title="Coming up" note="Bookings, cakes and orders for later" gap={0}>
      <Load of={live} rows={2}>{(d) => (d.rows.length ? <View>{d.rows.slice(0, 5).map((r, i, a) => <Row key={`${r.kind}${r.id}`} icon={r.cake ? I.Cake : r.kind === 'booking' ? I.CalendarDays : I.Clock} title={`${r.name || 'No name'}${r.people ? `, ${r.people} people` : ''}`} sub={r.what} last={i === a.length - 1} right={<View style={{ alignItems: 'flex-end' }}><Txt t="small" style={{ fontWeight: '600' }}>{t12(r.time)}</Txt><Txt t="tiny" c="faint">{dayName(r.date)}</Txt></View>} onPress={() => (r.kind === 'booking' ? go('bookings') : r.kind === 'order' ? go('orders', 'order', { id: r.id }) : go('billing'))} />)}</View> : <Empty icon={I.CalendarDays} title="Nothing booked ahead" text="Table bookings and cake orders show here, day by day." style={{ paddingVertical: S.lg }} />)}</Load>
    </Section>
  );
}
function Tasks() {
  const { tasks } = useNotes();
  const { go } = useNav();
  const [open, setOpen] = React.useState(null);
  const list = tasks.filter((t) => !t.done).sort(taskOrder);
  return (
    <Section title="Your notes and tasks" action="Open" onAction={() => go('notes')} gap={S.sm} testID="home-tasks">
      <QuickTask />
      {list.length ? <View>{list.slice(0, 5).map((t, i, a) => <TaskRow key={t.id} t={t} onOpen={setOpen} last={i === a.length - 1} />)}</View> : <Txt t="small" c="faint">Write what should not be forgotten. It also works without internet.</Txt>}
      <Btn small icon={I.NotebookPen} title="Write a note" onPress={() => go('notes', 'main', { add: 'note', at: Date.now() })} style={{ alignSelf: 'flex-start' }} />
      <NoteSheet note={open} onClose={() => setOpen(null)} />
    </Section>
  );
}
const WORK = { owner: 'Owner', staff: 'Counter', rider: 'Rider' };
function Team() {
  const C = useC();
  const live = useLive('/api/admin/team-now', CALM);
  return (
    <Section title="Team now" gap={0}>
      <Load of={live} rows={2}>{(d) => <View>{d.rows.filter((r) => r.role !== 'owner').map((r, i, a) => <Row key={r.id} last={i === a.length - 1} title={r.name} sub={WORK[r.role] || r.role} right={<View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}><View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: r.online ? C.ok : C.before }} /><Txt t="small" c="soft">{r.online ? 'In the app' : r.lastSeen ? ago(r.lastSeen) : 'Not opened yet'}</Txt></View>} />)}{d.rows.length < 2 ? <Txt t="small" c="faint">No staff logins yet.</Txt> : null}</View>}</Load>
    </Section>
  );
}

/* ---------- every part of the app ---------- */
function Everything() {
  const C = useC();
  const { go, width } = useNav();
  const { MODULES } = require('..'); // eslint-disable-line global-require
  const list = MODULES.filter((m) => m.id !== 'home' && !m.hidden);
  const n = Math.max(2, Math.floor((Math.min(width, 1180) - 48 + S.md) / (200 + S.md)));
  const w = Math.floor((Math.min(width, 1180) - 48 - S.md * (n - 1)) / n);
  return (
    <View style={{ gap: S.md, paddingTop: S.sm }}>
      <Txt t="head" accessibilityRole="header">Everything in the cafe</Txt>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.md }}>
        {list.map((m) => <Card key={m.id} pad={S.lg} onPress={() => go(m.id)} label={m.name} testID={`tile-${m.id}`} style={{ width: w, gap: S.sm, minHeight: 122 }}><View style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: C.goldSoft, alignItems: 'center', justifyContent: 'center' }}><m.icon size={21} color={C.goldText} strokeWidth={1.8} /></View><Txt t="strong" numberOfLines={1}>{m.name}</Txt><Txt t="tiny" c="soft" numberOfLines={2}>{m.hint}</Txt></Card>)}
      </View>
    </View>
  );
}
