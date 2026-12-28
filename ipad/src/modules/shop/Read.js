// Pages to read or set: questions and answers, the app's own settings, and the privacy text.
import React, { useState } from 'react';
import { View } from 'react-native';
import { Btn, Card, Empty, Icons as I, Press, Seg, Toggle, Txt } from '../../ui';
import { S, useC } from '../../core/theme';
import { adLabel } from '../../core/format';
import { set, useShop } from './store';
import { faqOf } from './rules';
import { Head, Notice, Page, site } from './Stage';
import { Block } from './parts';

export function Questions({ list, open: first }) {
  const C = useC();
  const [open, setOpen] = useState(first);
  return <Card pad={S.md}>{list.map((q, n) => { const on = open === n; return (
    <Press key={q.q} still onPress={() => setOpen(on ? -1 : n)} label={q.q} state={{ expanded: on }} style={{ paddingVertical: S.md, gap: S.xs }}>
      <View style={{ flexDirection: 'row', gap: S.sm, alignItems: 'center' }}><Txt t="strong" style={{ flex: 1 }}>{q.q}</Txt>{on ? <I.Minus size={18} color={C.goldText} /> : <I.Plus size={18} color={C.goldText} />}</View>
      {on ? <Txt c="soft">{q.a}</Txt> : null}
    </Press>); })}</Card>;
}
export function Faq({ push, back }) {
  return (
    <Page title="Questions and answers" back={back} push={push}>
      {(c) => { const list = faqOf(c); return (
        <>
          <Head title={(c.faq || {}).title || 'Questions and answers'} change={site('faq', 'the questions and answers')} />
          {list.length ? <Questions list={list} open={0} /> : <Empty icon={I.Info} title="No questions here yet" text="Write the first one in the website part." />}
          <View style={{ flexDirection: 'row' }}><Btn icon={I.MessageCircle} title="Ask in the chat" onPress={() => push('help')} /></View>
        </>); }}
    </Page>
  );
}

export function Settings({ push, back }) {
  const s = useShop();
  return (
    <Page title="App settings" back={back} push={push}>
      {(c) => (
        <>
          <Notice text="Customers find these switches in their app. Vibration, notifications and updates belong to their phone, so they are shown in words here." />
          <Card><Toggle title="Offers and news" note="At most 2 a week, and only after the customer says yes. On this iPad it only shows how the switch looks." value={s.offers} onChange={(offers) => set({ offers })} last /></Card>
          <Card style={{ gap: S.md }}>
            <Block label="Christmas look here" right={site('christmas', 'the Christmas look of the website and app')}><Seg options={[['auto', 'As customers have it'], ['on', 'Show it'], ['off', 'Hide it']]} value={s.xmas} onChange={(xmas) => set({ xmas })} /></Block>
            <Txt t="small" c="soft">{(c.christmas || {}).on ? `It is switched on for customers from ${adLabel(c.christmas.from)} to ${adLabel(c.christmas.to)}.` : 'It is switched off for customers.'} This choice changes only this page on your iPad.</Txt>
          </Card>
          <Card style={{ gap: S.sm }}>{['Order updates: a message when the order is received, on the way and at the door.', 'Vibration on every tap.', 'Text size: the app follows the size set on the phone.', 'Check for updates.'].map((t) => <Txt key={t} t="small" c="soft">{t}</Txt>)}</Card>
        </>
      )}
    </Page>
  );
}

const TEXT = (b) => [
  ['What we collect', ['Only what you type when you order, pre-order a cake, book a table, leave a review or send us a message: your name (optional), phone number, delivery address for deliveries, table number, your order and notes, and a payment screenshot or transaction code if you choose to pay by eSewa or Fonepay. A cake design photo, if you add one.', 'If you choose to make an account (it is optional): your email address or phone number, a login ID if you choose one, your password (stored only in a scrambled form we cannot read), and, if you add them, your name, delivery address, birthday (month and day) and whether you want to hear about offers.', 'Loyalty points: the points each order earns or uses, kept with the phone number given with the order.', 'Your phone or browser keeps a random number and the numbers of your orders, so it can show your orders and their status. It does not identify you to anyone else.']],
  ['Why', ['To make and deliver your order, confirm payments and bookings, call or message you about them, show you your past orders, and keep your loyalty points. The phone app also keeps your order numbers on your phone so it can show their status and notify you. We use your email or phone only to send you sign-in codes, and offers only if you ticked that you want them.']],
  ['What we do not do', ['We do not sell or share your details with advertisers.', 'We do not use tracking or advertising cookies. The website uses small sign-in cookies only: one for your account if you sign in, one for cafe staff.', 'We never see your eSewa, Fonepay or bank login. Payments happen in those apps.']],
  ['Who sees it', ['Only the cafe owner and staff, on the cafe\'s order screen. The website is hosted by a cloud provider that stores the data for us, and sign-in codes are sent by an email (or SMS) service.']],
  ['How long, and deleting your account', ['Orders and bookings are kept for the cafe\'s records. Points run out after the time shown on the website. You can delete your account at any time in Settings: your login, details and points are removed, and your past orders stay in the cafe\'s records without your account. You can also ask us and we will delete your details.']],
  ['Contact', [`${b.name}, ${b.address || ''}. Phone or WhatsApp: ${b.phone || ''}.`]],
];
export function Privacy({ push, back }) {
  return <Page title="Privacy policy" back={back} push={push}>{(c) => <View style={{ maxWidth: 720, gap: S.lg }}><Txt t="small" c="soft">For the {(c.brand || {}).name} website and phone app. Last updated 27 November 2026.</Txt>{TEXT(c.brand || {}).map(([t, list]) => <View key={t} style={{ gap: S.sm }}><Txt t="head">{t}</Txt>{list.map((x) => <Txt key={x} c="soft">{x}</Txt>)}</View>)}</View>}</Page>;
}
