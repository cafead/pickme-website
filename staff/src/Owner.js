// The owner's dashboard (version 1.5): everything the website's admin does except the design editor (colours, fonts,
// section order), plus what staff have. Each tile opens that tool of the website inside the app, already logged in.
// In the editing tools a swipe to the right shows the website with the changes before they are saved, and a swipe
// to the left comes back to the same place.
import React, { useState } from 'react';
import { View, Text, ScrollView, StyleSheet } from 'react-native';
import * as api from './api';
import { useApp } from './store';
import { C, rs, shadow, themed } from './theme';
import { Top, Card, Btn, Rise, Small, H2, Press, Sheet, Pulse, Field, useToast } from './ui';
import TeamNow from './TeamNow';

const ed = (titles) => `/admin#edit=${encodeURIComponent(titles)}`;
const vw = (name) => `/admin#view=${name}`;
const GROUPS = [
  // Build of 9 Dec 2026: supplies (milk, coffee, cups...) that are low or asked for.
  ['Today', [
    ['🛒', 'Shopping list', 'Supplies that are low or asked for', '/bill#supplies', 'Supplies'],
    ['📦', 'Supplies', 'Milk, coffee, cups: what is left', '/bill#supplies', 'Supplies'],
  ]],
  ['Menu and what customers see', [
    ['🍰', 'Menu and prices', 'Items, prices, sizes, each item\'s photo', ed('Menu, prices'), 'Menu and prices'],
    ['🎉', 'Events', 'Add and edit events and their photos', ed('Events and specials|Event calendar'), 'Events'],
    ['🖼', 'Photo gallery', 'Gallery photos, today\'s photo', ed('Gallery photos'), 'Photo gallery'],
    ['📸', 'Guest moments', 'Albums of guests\' photos', ed('Guest moments'), 'Guest moments'],
    ['⭐', 'Reviews shown', 'Choose the reviews on the website', ed('Reviews section'), 'Reviews on the website'],
    ['🚪', 'Closed notice', 'Holiday or emergency notice', ed('Closed notice'), 'Closed notice'],
    ['📱', 'Payment QR codes', 'Fonepay picture, delivery charge', ed('Payment QR'), 'Payment QR codes'],
    ['🔗', 'Social media', 'The round buttons next to WhatsApp', ed('Social media'), 'Social media buttons'],
  ]],
  ['Ordering rules', [
    ['🕖', 'Hours and cafe details', 'Opening hours, phone, address, logo', ed('Cafe details'), 'Cafe details'],
    ['🛵', 'Delivery', 'On or off, area, riders', ed('Delivery area'), 'Delivery'],
    ['🥤', 'Drink extras', 'Less sugar, extra shot and their rules', ed('Drink extras|Goes well with'), 'Drink extras'],
    ['🎂', 'Cake pre-order', 'Notice hours and cake options', ed('Cake pre-order'), 'Cake pre-order'],
    ['📅', 'Table booking', 'What the booking form asks', ed('Table booking'), 'Table booking'],
    ['🎁', 'Points rules', 'Percent back, minimum, birthday points', ed('Loyalty points'), 'Points rules'],
    ['🎚', 'Feature switches', 'Accounts, points, cash on delivery, map pin', ed('New features'), 'Feature switches'],
    ['📶', 'Table Wi-Fi and buttons', 'What guests see at their table', ed('Table buttons'), 'Table Wi-Fi'],
  ]],
  ['Money and reports', [
    ['📊', 'Sales report', 'Totals, best sellers, busiest hours', vw('sales'), 'Sales'],
    ['🧾', 'Bills', 'Any day\'s bills, cancel a bill, cash drawer', '/bill#bills', 'Bills'],
    ['🛒', 'Expenses', 'What was bought for the cafe; add a purchase you paid online (Fonepay, bank)', '/bill#expense', 'Expenses'],
    ['💵', 'Cash, deposit and bank', 'Morning and evening cash, the deposit, cash handed to you, online money seen in the bank', '/bill#cash', 'Cash and deposit'],
    ['🛠', 'Billing set-up', 'Bill text, payment types, tables, discount limit', '/bill#setup', 'Billing set-up'],
    ['📋', 'Daily summary', 'Any day: sales, cancellations, discounts', 'summary', ''],
    ['⭐', 'Customers and points', 'Accounts, add or take points', vw('customers'), 'Customers and points'],
    ['🤝', 'Referrals', 'Who referred whom, points given, take back', vw('referrals'), 'Referrals'],
  ]],
  ['Bring customers back', [
    ['📣', 'Offer notifications', 'Send an offer to customers\' phones; Google review asks', vw('offers'), 'Offer notifications'],
    ['🤝', 'Refer friends rules', 'Rs off for the friend, points, the most per customer', ed('Refer friends'), 'Refer friends rules'],
  ]],
  ['Run the cafe', [
    ['🧾', 'All orders', 'Past orders, cancel a paid order', vw('orders'), 'Orders'],
    ['🪑', 'Bookings', 'Confirm, seat, decline', vw('bookings'), 'Bookings'],
    ['💬', 'Customer reviews', 'Approve or hide reviews', vw('reviews'), 'Reviews'],
    ['✉️', 'Website messages', 'Messages sent from the website', vw('messages'), 'Messages'],
    ['📦', 'Update inventory', 'Count what is left of cakes, pastries, ramen', '/bill#stock', 'Update inventory'],
    ['📞', 'Which phone rings first', 'The cafe phone rings first for online orders; the others after a minute', '/bill#setup', 'Billing set-up'],
    ['🚫', 'Sold out today', 'Hide an item for today', '/counter#soldout', 'Sold out today'],
    ['⭐', 'Points lookup', 'A guest\'s points by phone number', '/counter#points', 'Points lookup'],
    ['🔳', 'Table QR codes', 'A QR code for every table', vw('tables'), 'Table QR codes'],
    ['📄', 'Print menu', 'The paper menu, A4 view', '/admin/print-menu', 'Print menu'],
  ]],
  ['Safety', [
    ['📱', 'Phones and versions', 'Which app version each staff member uses; release a new version after testing', '/bill#phones', 'Phones and versions'],
    ['👥', 'Staff and passwords', 'Staff logins, drivers, your password, sign out all', vw('security'), 'Staff and security'],
    ['🗂', 'History and backup', 'Backups, deleted items, activity log', vw('history'), 'History and backup'],
  ]],
];
const np = (ms) => new Date(ms + 345 * 60e3).toISOString().slice(0, 10);

// Discount requests waiting for the owner's answer. Shown on top of the Counter (owner's login) and of the dashboard.
export function Approvals() {
  const { data, refresh } = useApp();
  const toast = useToast();
  const answer = async (a, ok) => { try { await api.approve(a.id, ok); toast(ok ? 'Discount approved' : 'Discount refused'); } catch (e) { toast(e.message, 'bad'); } refresh(); };
  return (data.approvals || []).map((a) => (
    <Rise key={a.id}><Card style={{ backgroundColor: C.badSoft }} accent={C.bad}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}><Pulse /><H2 style={{ flex: 1 }}>{a.by} asks for {a.percent}% off</H2></View>
      <Small style={{ marginTop: 4 }}>{a.what ? `${a.what} · ` : ''}{rs(a.amount)} off a bill of {rs(a.total)}</Small>
      <View style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>
        <Btn small kind="ok" title="Approve" style={{ flex: 1 }} onPress={() => answer(a, true)} />
        <Btn small kind="line" title="Refuse" style={{ flex: 1 }} onPress={() => answer(a, false)} />
      </View>
    </Card></Rise>
  ));
}

// Cash that staff handed to the owner and that waits for her "Received" (version 1.14). On top of the owner's Counter
// and of the dashboard. "Other amount" is for when the cash she got is not what was entered.
export function Handovers() {
  const { data, refresh } = useApp();
  const toast = useToast();
  const [other, setOther] = useState(null);
  const [amount, setAmount] = useState('');
  const rows = ((data.duties || {}).handover || {}).waiting || [];
  const [busy, setBusy] = useState('');
  const got = async (h, v) => { if (busy) return; setBusy(h.id); try { await api.handReceived(h.id, v); setOther(null); toast('Marked as received'); } catch (e) { toast(e.message, 'bad'); } await refresh(); setBusy(''); };
  return (
    <>
      {rows.map((h) => (
        <Rise key={h.id}><Card style={{ backgroundColor: C.goldSoft }} accent={C.gold}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}><Pulse color={C.gold} /><H2 style={{ flex: 1 }} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>{rs(h.amount)} from {String(h.name || 'staff').split(' ')[0]}</H2></View>
          <Small style={{ marginTop: 2 }}>Cash handed to you{h.note ? ` · ${h.note}` : ''}. Tap Received when you have it.</Small>
          <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
            <Btn small kind="ok" title="Received" style={{ flex: 1 }} busy={busy === h.id} onPress={() => got(h)} />
            <Btn small kind="line" title="Other amount" style={{ flex: 1 }} onPress={() => { setAmount(''); setOther(h); }} />
          </View>
        </Card></Rise>
      ))}
      <Sheet open={Boolean(other)} onClose={() => setOther(null)} title="How much did you receive?" footer={<Btn title="Save" disabled={!(Number(amount) >= 0) || amount === ''} onPress={() => got(other, Number(amount))} />}>
        <Small style={{ marginBottom: 10 }}>{other ? `${other.name} entered ${rs(other.amount)}. Type the cash you really got; the difference goes in the log.` : ''}</Small>
        <Field testID="hand-amount" label="Rupees received" value={amount} onChangeText={setAmount} keyboardType="numeric" placeholder="e.g. 650" autoFocus />
      </Sheet>
    </>
  );
}

// Since 1.14 the dashboard is opened from More ("Owner dashboard"), not from the bottom bar: `onBack` goes back to More.
export default function Owner({ openWeb, onBack }) {
  const { session } = useApp();
  const [sum, setSum] = useState(null);
  const [day, setDay] = useState(0); // days back
  const load = async (back) => { setDay(back); setSum('Loading…'); try { setSum(await api.summaryText(np(Date.now() - back * 86400e3))); } catch (e) { setSum('Could not load the summary. Check the internet.'); } };
  let n = 0;
  return (
    <View style={{ flex: 1 }}>
      <Top sub="Pick Me Cafe" title={session && session.second ? 'Owner dashboard' : "Arpana's dashboard"} right={onBack ? <Btn small kind="soft" title="‹ More" onPress={onBack} /> : null} />
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 16, paddingBottom: 120 }}>
        <Approvals />
        <Handovers />
        <TeamNow />
        <Small style={{ marginBottom: 12 }}>In Menu, Events and the other editing tools: swipe right to see the website with your changes before saving, swipe left to come back.</Small>
        {GROUPS.map(([title, tiles]) => (
          <View key={title} style={{ marginBottom: 6 }}>
            <Text style={s.group}>{title}</Text>
            <View style={s.grid}>
              {tiles.map(([icon, name, sub, path, head]) => (
                <Rise key={name} delay={Math.min(n++, 10) * 30} style={{ width: '48%' }}>
                  <Press scale={0.95} style={s.tile} onPress={() => openWeb(path === 'summary' ? '/bill#summary' : path, path === 'summary' ? 'Summary' : head)}>
                    <Text style={{ fontSize: 24 }}>{icon}</Text>
                    <Text style={s.tileT}>{name}</Text>
                    <Text style={s.tileS} numberOfLines={2}>{sub}</Text>
                  </Press>
                </Rise>
              ))}
            </View>
          </View>
        ))}
      </ScrollView>
      <Sheet open={sum !== null} onClose={() => setSum(null)} title="Daily summary" tall footer={(
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Btn small kind="line" title="‹ Day before" style={{ flex: 1 }} onPress={() => load(day + 1)} />
          <Btn small kind="line" title="Day after ›" style={{ flex: 1 }} disabled={day === 0} onPress={() => load(Math.max(0, day - 1))} />
        </View>
      )}>
        <Text style={{ color: C.ink, fontSize: 14, lineHeight: 21 }} selectable>{sum}</Text>
      </Sheet>
    </View>
  );
}
const s = themed(() => ({
  group: { color: C.muted, fontSize: 13, fontWeight: '800', letterSpacing: 0.6, textTransform: 'uppercase', marginBottom: 8, marginTop: 6 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 10, marginBottom: 10 },
  tile: { flex: 1, height: '100%', backgroundColor: C.card, borderRadius: 20, padding: 14, minHeight: 112, ...shadow }, // flex 1: both tiles of a row are the same height (10 Dec 2026)
  tileT: { color: C.ink, fontWeight: '800', fontSize: 15, marginTop: 6 },
  tileS: { color: C.muted, fontSize: 12, marginTop: 2, lineHeight: 16 },
}));
