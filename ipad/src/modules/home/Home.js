// The homepage: "Today at a glance" on top (owner, 28 Dec 2026), the kind line above it, then what waits for her, the live
// orders, money, stock, the days, what is coming, her tasks, and a door to every part of the app.
import React from 'react';
import { PixelRatio, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { S, R, T, useC } from '../../core/theme';
import { settle, vanish } from '../../core/motion';
import { useSession } from '../../core/session';
import { useLive } from '../../core/live';
import { taskOrder, useNotes } from '../../core/notes';
import { adLabel, ago, bsLabel, dayName, lines, plural, rs, t12, weekday } from '../../core/format';
import { useNav } from '../../nav/context';
import { Bone, Btn, Card, Columns, Count, DayBars, Empty, Gauge, Icons as I, IconBtn, Level, Line, Load, Pill, Press, Row, SalesCurve, Rise, Screen, Section, Split, Txt } from '../../ui';
import { NoteSheet, QuickTask, TaskRow } from '../notes/Notes';
import { Needs } from './Needs';
import { CALM, KIND, SLOW, STEP, lowOnes, openOrders, useNeeds, useSales } from './data';

const hello = (h) => (h < 4 ? 'Hello' : h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening');

export default function Home() {
  const { width, slim } = useNav();
  const me = useSession();
  const sales = useSales();
  const needs = useNeeds();
  const orders = openOrders(needs.orders.data);
  const day = useLive('/api/admin/ipad/today', 3600);
  const wide = width >= 880;
  const line = needs.orders.data ? [sales.now.data ? `${plural(sales.now.data.orders, 'order')} so far` : '', orders.length ? `${orders.length} still open` : 'nothing waiting in the kitchen'].filter(Boolean).join(', ') : 'Getting the latest from the cafe';
  const glance = <Rise n={1}><Glance sales={sales} orders={orders} width={wide ? width * 0.6 : width} /></Rise>;
  const waits = <Rise n={2}><Needs needs={needs} /></Rise>;
  const live = <Rise n={3}><LiveOrders live={needs.orders} list={orders} /></Rise>;
  return (
    <Screen title={`${hello(sales.hour)}, ${me.name.split(' ')[0]}`} note={`${weekday(sales.day)}, ${adLabel(sales.day)} (${bsLabel(sales.day)}). ${line}.`} live={[sales.now, needs.orders, needs.duties, needs.stock]} actions={<Bell />} head={<Quote />} wash={day.data && day.data.photo} testID="home">
      {wide ? (
        <Columns
          left={<>{glance}{live}<Rise n={5}><Days sales={sales} /></Rise><Rise n={6}><Best sales={sales} /></Rise></>}
          right={<>{waits}<Rise n={4}><Tasks /></Rise><Rise n={5}><Coming /></Rise><Rise n={6}><Stock live={needs.stock} /></Rise><Rise n={7}><Team /></Rise></>} />
      ) : (
        <>
          {glance}{waits}{live}
          <Rise n={4}><Tasks /></Rise>
          <Rise n={5}><Coming /></Rise>
          <Columns at={680} share={1.2} left={<><Rise n={6}><Days sales={sales} /></Rise><Rise n={7}><Best sales={sales} /></Rise></>} right={<><Rise n={6}><Stock live={needs.stock} /></Rise><Rise n={7}><Team /></Rise></>} />
        </>
      )}
      {slim ? <Rise n={8}><Everything /></Rise> : null}
    </Screen>
  );
}

function Bell() {
  const live = useLive('/api/desk/notices', CALM);
  const { go } = useNav();
  const n = live.data ? live.data.unread : 0;
  return <IconBtn icon={I.Bell} label={n ? `Notifications, ${n} new` : 'Notifications'} dot={n > 0} onPress={() => go('notices')} testID="bell" size={22} />;
}
// Her line of the day: the only words in gold italics in the app.
function Quote() {
  const live = useLive('/api/admin/ipad/today', 3600);
  const q = live.data && live.data.quote;
  return <View style={{ minHeight: 32, paddingBottom: S.xs, justifyContent: 'center' }}>{q ? <Txt t="quote" c="goldText">{q.text}{q.by ? <Txt t="small" c="faint">{`   ${q.by}`}</Txt> : null}</Txt> : <Bone w={320} h={20} />}</View>;
}

/* ---------- today at a glance ---------- */
function Figure({ label, value, format = rs, sub, onPress, tone, long }) {
  const C = useC();
  const none = value === null || value === undefined;
  const inside = <><Txt t="small" c="soft" numberOfLines={1}>{label}</Txt>{none ? <Bone w={90} h={24} style={{ marginVertical: S.xs }} /> : <Count value={value} format={format} style={[T.figureSmall, { color: value < 0 ? C.bad : C.ink }]} numberOfLines={1} adjustsFontSizeToFit />}{sub ? <Txt t="tiny" c={tone || 'faint'} numberOfLines={2}>{sub}</Txt> : null}</>;
  const box = { flexGrow: 1, flexBasis: long || PixelRatio.getFontScale() > 1.15 ? 180 : 108, gap: S.xxs };
  return onPress ? <Press still onPress={onPress} label={`${label}: ${none ? 'loading' : format(value)}`} style={box}>{inside}</Press> : <View accessible style={box}>{inside}</View>;
}
function Glance({ sales, orders, width }) {
  const C = useC();
  const { go } = useNav();
  const screen = useWindowDimensions().height;
  const cash = useLive('/api/desk/cash', CALM); const bank = useLive(`/api/desk/bank?day=${sales.day}`, CALM);
  const t = sales.now.data; const up = sales.change !== null && sales.change >= 0;
  const online = bank.data ? (bank.data.rows || []).reduce((s, r) => s + (r.total || r.amount || 0), 0) : null;
  const drawer = cash.data ? (cash.data.open ? cash.data.open.expected : 0) : null;
  const wait = orders.filter((o) => o.status === 'pending').length;
  const tall = Math.round(Math.max(170, Math.min(300, screen - 590))); // the whole card stands in the first screenful
  const last = `Last ${sales.weekday}`;
  const long = width < 540 || [drawer, online, t && t.average].some((v) => Math.abs(v || 0) >= 1e5); // Rs 1,24,716 needs two rows of two
  return (
    <Card style={{ gap: S.lg }} testID="glance">
      <View style={{ gap: S.xs }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.lg }}>
          <Txt t="head" accessibilityRole="header" style={{ flex: 1 }}>Sales today</Txt>
          {width > 420 ? <><Key color={C.gold} text="Today" /><Key color={C.before} dotted text={last} /></> : null}
        </View>
        {t ? <Count value={sales.total} style={[T.hero, { color: C.ink }]} testID="sales-today" maxFontSizeMultiplier={1.3} numberOfLines={1} adjustsFontSizeToFit /> : <Bone w={220} h={44} style={{ marginVertical: S.xs }} />}
        {sales.change !== null ? <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.sm }}><Pill tone={up ? 'ok' : 'bad'} icon={up ? I.TrendingUp : I.TrendingDown} text={`${Math.abs(sales.change)}% ${up ? 'more' : 'less'}`} /><Txt t="small" c="soft" style={{ flex: 1 }}>than last {sales.weekday} by this time ({rs(sales.by)})</Txt></View> : <Txt t="small" c="soft">{sales.before.data && !sales.before.data.total ? `No sales were written down last ${sales.weekday}` : sales.before.data ? `${last} had no sales yet at this time` : ' '}</Txt>}
        {t && t.total - t.paid >= 1 ? <Txt t="small" c="soft" testID="not-paid">{rs(t.total - t.paid)} of it is not paid yet</Txt> : null}
      </View>
      {t ? <SalesCurve today={t.hourTotals} before={sales.before.data ? sales.before.data.hourTotals : null} now={sales.hour} beforeName={last} height={tall} /> : <Bone h={tall} r={R.md} />}
      <Line />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.lg }}>
        <Figure long={long} label="Live orders" value={sales.now.data ? orders.length : null} format={(n) => String(n)} sub={wait ? `${wait} not received` : orders.length ? 'All received' : 'None open'} tone={wait ? 'bad' : undefined} onPress={() => go('orders', 'main', { tab: 'live', at: Date.now() })} />
        <Figure long={long} label="Cash drawer" value={drawer} sub={cash.data && !cash.data.open ? 'Not open' : drawer < 0 ? 'Below zero: check today\'s entries' : 'Should be there'} tone={drawer < 0 ? 'bad' : undefined} onPress={() => go('money', 'main', { at: Date.now() })} />
        <Figure long={long} label="Paid online" value={online} sub="Goes to the bank" onPress={() => go('money', 'bank')} />
        <Figure long={long} label="Average order" value={t ? t.average : null} sub={t ? plural(t.orders, 'order') : ' '} />
      </View>
    </Card>
  );
}
const Key = ({ color, text, dotted }) => <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.sm }}>{dotted ? <View style={{ flexDirection: 'row', gap: S.xs }}>{[0, 1, 2].map((i) => <View key={i} style={{ width: 3, height: 3, borderRadius: R.pill, backgroundColor: color }} />)}</View> : <View style={{ width: 16, height: 3, borderRadius: R.pill, backgroundColor: color }} />}<Txt t="tiny" c="soft">{text}</Txt></View>;

/* ---------- live orders ---------- */
function Steps({ n, tone }) { const C = useC(); return <View style={{ flexDirection: 'row', gap: S.xs }}>{[1, 2, 3, 4].map((i) => <View key={i} style={{ flex: 1, height: 4, borderRadius: R.pill, backgroundColor: i <= n ? C[tone] : C.line }} />)}</View>; }
function LiveOrders({ live, list }) {
  const C = useC();
  const { go } = useNav();
  return (
    <Section title="Live orders" note={list.length ? undefined : 'Website, app and phone orders appear here the moment they come'} action={list.length ? 'See all' : undefined} onAction={() => go('orders', 'main', { tab: 'live', at: Date.now() })} testID="live-orders" bleed gap={S.sm}>
      <Load of={live} rows={2}>{() => (list.length ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: S.lg, gap: S.md }}>
          {list.slice(0, 12).map((o) => { const [name, tone, n] = STEP[o.status]; const stage = o.delivery && o.delivery.stage && o.delivery.stage.text; return (
            <Animated.View key={o.id} layout={settle} exiting={vanish}>
              <Press onPress={() => go('orders', 'order', { id: o.id })} label={`${o.name || o.id}, ${name}, ${rs(o.total)}`} style={{ width: 236, gap: S.sm, padding: S.md, borderRadius: R.md, backgroundColor: C.dark ? C.sunk : C.bg, borderWidth: StyleSheet.hairlineWidth, borderColor: C.line }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.sm }}><Txt t="strong" numberOfLines={1} style={{ flex: 1 }}>{o.tableNo ? `Table ${o.tableNo}` : o.name || 'Guest'}</Txt><Pill text={name} tone={tone} /></View>
                <Steps n={n} tone={tone} />
                <Txt t="small" c="soft" numberOfLines={2} style={{ minHeight: 38 }}>{lines(o.lines)}</Txt>
                <View style={{ flexDirection: 'row' }}><Txt t="tiny" c="faint" style={{ flex: 1 }} numberOfLines={1}>{stage || KIND[o.type] || o.type}, {ago(o.createdAt)}</Txt><Txt t="small" style={{ fontWeight: '600', fontVariant: ['tabular-nums'] }}>{rs(o.total)}</Txt></View>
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
        {(d) => { const top = d.best.slice(0, 5); const max = top[0].qty; return <View style={{ gap: S.md }}>{top.map((b, i) => <View key={b.name} accessible style={{ gap: S.sm }}><View style={{ flexDirection: 'row', gap: S.md, alignItems: 'baseline' }}><Txt t="small" c="faint" style={{ width: 16, fontVariant: ['tabular-nums'] }}>{i + 1}</Txt><Txt t="small" style={{ flex: 1, fontWeight: '600' }} numberOfLines={1}>{b.name}</Txt><Txt t="small" c="soft" style={{ fontVariant: ['tabular-nums'] }}>{b.qty} sold</Txt><Txt t="small" numberOfLines={1} style={{ minWidth: 80, textAlign: 'right', fontWeight: '600', fontVariant: ['tabular-nums'] }}>{rs(b.total)}</Txt></View><View style={{ marginLeft: 28 }}><Level value={b.qty / max} h={4} tone={i ? 'plain' : 'gold'} /></View></View>)}</View>; }}
      </Load>
    </Section>
  );
}

/* ---------- stock ---------- */
function Stock({ live }) {
  const C = useC();
  const { go } = useNav();
  return (
    <Section title="Low stock" action="Open" onAction={() => go('stock', 'shopping')} gap={S.md}>
      <Load of={live} rows={3}>{(d) => {
        const counted = d.items.filter((i) => i.left !== null); const low = lowOnes(d);
        if (!counted.length) return <Empty icon={I.Package} title="Nothing counted yet" text="Write how much is left of each thing, and the low ones show here." action="Count the stock" onAction={() => go('stock')} style={{ paddingVertical: S.lg }} />;
        if (!low.length) return <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.lg, paddingVertical: S.sm }}><Gauge value={1} size={84} tone="ok"><I.CircleCheck size={24} color={C.ok} /></Gauge><View style={{ flex: 1 }}><Txt t="strong">Enough of everything</Txt><Txt t="small" c="soft">{plural(counted.length, 'thing')} counted</Txt></View></View>;
        return <View style={{ gap: S.md }}>{low.slice(0, 5).map((i) => <View key={i.id} accessible style={{ gap: S.sm }}><View style={{ flexDirection: 'row', gap: S.sm }}><Txt t="small" style={{ flex: 1, fontWeight: '600' }} numberOfLines={1}>{i.name}</Txt><Txt t="small" c={i.out ? 'bad' : 'warn'}>{i.out ? 'None left' : `${i.left} ${i.unit} left`}{i.ordered ? ', ordered' : ''}</Txt></View><Level value={i.low ? i.left / (i.low * 2) : 0} tone={i.out ? 'bad' : 'warn'} h={4} /></View>)}{low.length > 5 ? <Txt t="small" c="faint">and {low.length - 5} more</Txt> : null}</View>;
      }}</Load>
    </Section>
  );
}

/* ---------- coming up, tasks, team ---------- */
function Coming() {
  const live = useLive('/api/team/coming-up', SLOW);
  const { go, width } = useNav();
  const openBooking = (r) => (width >= 880 ? go('bookings', 'main', { id: r.id, day: r.date, at: Date.now() }) : go('bookings', 'booking', { id: r.id }));
  return (
    <Section title="Coming up" note="Bookings, cakes and orders for later" gap={0}>
      <Load of={live} rows={2}>{(d) => (d.rows.length ? <View>{d.rows.slice(0, 5).map((r, i, a) => <Row key={`${r.kind}${r.id}`} icon={r.cake ? I.Cake : r.kind === 'booking' ? I.CalendarDays : I.Clock} title={`${r.name || 'No name'}${r.people ? `, ${r.people} people` : ''}`} sub={r.what} last={i === a.length - 1} right={<View style={{ alignItems: 'flex-end' }}><Txt t="small" style={{ fontWeight: '600' }}>{t12(r.time)}</Txt><Txt t="tiny" c="faint">{dayName(r.date)}</Txt></View>} onPress={() => (r.kind === 'booking' ? openBooking(r) : r.kind === 'order' ? go('orders', 'order', { id: r.id }) : go('billing'))} />)}</View> : <Empty icon={I.CalendarDays} title="Nothing booked ahead" text="Table bookings and cake orders show here, day by day." style={{ paddingVertical: S.lg }} />)}</Load>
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
  const live = useLive('/api/admin/team-now', CALM);
  return (
    <Section title="Team now" gap={0}>
      <Load of={live} rows={2}>{(d) => <View>{d.rows.filter((r) => r.role !== 'owner').map((r, i, a) => <Row key={r.id} last={i === a.length - 1} title={r.name} sub={WORK[r.role] || r.role} right={r.online ? <Pill tone="ok" text="In the app" /> : <Txt t="small" c="faint">{r.lastSeen ? ago(r.lastSeen) : 'Not opened yet'}</Txt>} />)}{d.rows.length < 2 ? <Txt t="small" c="faint">No staff logins yet.</Txt> : null}</View>}</Load>
    </Section>
  );
}

/* ---------- every part of the app, only where the list at the left is narrow ---------- */
function Everything() {
  const { go } = useNav();
  const { MODULES, GROUPS } = require('..'); // eslint-disable-line global-require
  const groups = GROUPS.map((g) => ({ ...g, list: MODULES.filter((m) => m.group === g.id && m.id !== 'home' && !m.hidden) })).filter((g) => g.list.length);
  const part = (list) => list.map((g) => <Section key={g.id} title={g.name || 'You'} gap={S.xs}><View>{g.list.map((m, i) => <Row key={m.id} icon={m.icon} title={m.name} sub={m.hint} lines={2} last={i === g.list.length - 1} onPress={() => go(m.id)} testID={`tile-${m.id}`} />)}</View></Section>);
  const left = []; const right = []; let a = 0; let b = 0;
  groups.forEach((g) => { if (a <= b) { left.push(g); a += g.list.length + 1; } else { right.push(g); b += g.list.length + 1; } });
  return (
    <View style={{ gap: S.md, paddingTop: S.lg }}>
      <Txt t="head" accessibilityRole="header">Everything in the cafe</Txt>
      <Columns at={680} share={1} left={<>{part(left)}</>} right={<>{part(right)}</>} />
    </View>
  );
}
