// The empty page: questions that fit the time of day and what is going on in the cafe right now. One tap asks it.
import React, { useMemo } from 'react';
import { View } from 'react-native';
import PenLine from 'lucide-react-native/icons/pen-line';
import { S, useC } from '../../core/theme';
import { useLive } from '../../core/live';
import { useNav } from '../../nav/context';
import { addDays, hourNow, plural, today } from '../../core/format';
import { Card, Grid, Rise, Section, Txt, Icons as I } from '../../ui';

// [icon, question, small line, fill = put it in the box for her to finish]
function starters({ low, tomorrow, chats }) {
  const h = hourNow();
  const buy = [I.ShoppingBasket, low ? 'What should I buy?' : 'What will run out first this week?', low ? `${plural(low, 'thing runs', 'things run')} low` : 'From the counted supplies'];
  const next = [I.CalendarDays, h < 15 ? 'What is coming up today and tomorrow?' : 'What do we have to prepare for tomorrow?', tomorrow ? `${plural(tomorrow, 'booking or order', 'bookings and orders')} for tomorrow` : 'Bookings, cakes and later orders'];
  const day = [I.ChartLine, 'How is today going?', 'Sales, open orders and what waits for you'];
  const week = [I.ChartLine, 'How was this week compared with last week?', 'With a graph'];
  const chat = [I.MessageCircle, 'What do customers write to us?', chats ? `${plural(chats, 'message')} not read yet` : 'Reviews, chats and messages'];
  if (h < 11) return [[I.ChartLine, 'How was yesterday?', 'Sales, best sellers and money'], next, buy, week];
  if (h < 16) return [day, buy, chat, week];
  return [day, [I.Wallet, 'Does the cash match today?', 'Drawer, deposit and expenses'], next, low ? buy : week];
}
const OTHER = [
  [PenLine, 'Write a caption for ', 'A post in English and Nepali', true],
  [I.Gift, 'Write an offer for a quiet afternoon', 'A draft; nothing is sent'],
  [I.Star, 'Write a reply to our newest review', 'Ready to copy'],
  [I.Coffee, 'Give me an idea for a warm winter drink, with the recipe', 'With what we already have'],
];

export default function Start({ onAsk, onFill, off, never }) {
  const sup = useLive('/api/desk/supplies', 120);
  const soon = useLive('/api/team/coming-up', 120);
  const chats = useLive('/api/desk/chats', 60);
  const low = sup.data ? sup.data.items.filter((i) => i.lowNow || i.out).length : 0;
  const tomorrow = soon.data ? soon.data.rows.filter((r) => r.date === addDays(today(), 1)).length : 0;
  const unread = chats.data ? chats.data.unread : 0;
  const list = useMemo(() => starters({ low, tomorrow, chats: unread }), [low, tomorrow, unread]);
  const show = (rows, from) => <Grid min={230} gap={S.md}>{rows.map((r, i) => <Rise key={r[1]} n={from + i}><Starter row={r} off={off} onPress={() => (r[3] ? onFill(r[1]) : onAsk(r[1]))} /></Rise>)}</Grid>;
  // While Claude is off nothing can be pressed, so there are no buttons: only what it will be good for.
  if (never) {
    return (
      <Section title="What you can ask later">
        <View style={{ gap: S.sm }}>{['How was this week compared with last week?', 'What should I buy?', 'Write a reply to our newest review'].map((t) => <Txt key={t} c="soft">{t}</Txt>)}</View>
      </Section>);
  }
  return (
    <View style={{ gap: S.lg }}>
      <Txt t="head" accessibilityRole="header">About the cafe</Txt>
      {show(list, 0)}
      <Txt t="head" accessibilityRole="header" style={{ marginTop: S.sm }}>Something else</Txt>
      {show(OTHER, 4)}
      <Txt t="small" c="faint">Claude reads the cafe's real figures. It never gets phone numbers or addresses, and it changes something only after you press Yes. It can be wrong: check what matters.</Txt>
    </View>
  );
}
function Starter({ row: [Icon, title, sub], onPress, off }) {
  const C = useC();
  const { width } = useNav();
  return (
    <Card onPress={off ? undefined : onPress} label={`${title}. ${sub}`} style={{ minHeight: width > 600 ? 98 : 0, flexDirection: 'row', gap: S.md, alignItems: 'flex-start', opacity: off ? 0.55 : 1 }} testID="starter">
      <Icon size={20} color={C.goldText} strokeWidth={1.8} style={{ marginTop: 1 }} />
      <View style={{ flex: 1, gap: S.xxs }}><Txt t="strong">{title.trim()}{title.endsWith(' ') ? ' …' : ''}</Txt><Txt t="small" c="soft">{sub}</Txt></View>
    </Card>
  );
}
