// A card under an answer. A change: what it is now, what it would be, Yes or No (the server does it only then), and Take it back.
// A draft (an offer, a reply): only words to copy; nothing is ever sent from here.
import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import ArrowRight from 'lucide-react-native/icons/arrow-right';
import { S, R, useC } from '../../core/theme';
import { done, wrong } from '../../core/haptic';
import { shareText } from '../../core/out';
import { useNav } from '../../nav/context';
import { Btn, Card, Pill, toast, Txt, Icons as I } from '../../ui';
import { answerCard } from './data';

const YES = { propose_note: 'Yes, write it down', propose_shopping: 'Yes, add it', propose_closed_notice: 'Yes, do it' };
const DONE = { propose_note: 'Written down', propose_shopping: 'On the shopping list' };
const PLACE = { offer: ['offers', 'Open Offers'], review: ['bookings', 'Open reviews'], message: ['bookings', 'Open messages'], chat: ['chats', 'Open Chats'] };

export default function Change({ chat, card, offline }) {
  const [busy, setBusy] = useState('');
  const press = async (what) => {
    setBusy(what);
    try { await answerCard(chat, card.id, what); if (what !== 'no') done(); } catch (e) { wrong(); toast(e.message, 'bad'); } finally { setBusy(''); }
  };
  if (card.draft) return <Draft card={card} />;
  const state = { yes: [DONE[card.kind] || 'Changed', 'ok'], no: ['Not changed', 'plain'], undone: ['Taken back', 'plain'] }[card.state];
  return (
    <Card style={{ gap: S.md }} testID={`card-${card.kind}`}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.sm }}>
        <Txt t="strong" style={{ flex: 1 }}>{card.title}</Txt>
        {state ? <Pill text={state[0]} tone={state[1]} icon={card.state === 'yes' ? I.Check : undefined} /> : <Pill text="Waiting for you" tone="warn" />}
      </View>
      <BeforeAfter before={card.before} after={card.after} changed={card.state === 'yes'} off={card.state === 'no' || card.state === 'undone'} />
      {card.fault ? <Txt t="small" c="bad" accessibilityLiveRegion="polite">{card.fault}</Txt> : null}
      {card.state === 'open' ? (
        <View style={{ flexDirection: 'row', gap: S.sm }}>
          <Btn kind="main" icon={I.Check} title={YES[card.kind] || 'Yes, change it'} busy={busy === 'yes'} disabled={Boolean(busy) || offline} onPress={() => press('yes')} testID="card-yes" />
          <Btn title="No" busy={busy === 'no'} disabled={Boolean(busy) || offline} onPress={() => press('no')} label={`No, leave ${card.title} as it is`} testID="card-no" />
        </View>
      ) : card.canUndo ? <Btn small icon={I.Undo2} title="Take it back" busy={busy === 'undo'} disabled={offline} onPress={() => press('undo')} style={{ alignSelf: 'flex-start' }} testID="card-undo" /> : null}
    </Card>
  );
}

// Short values side by side with an arrow; longer words one under the other. A change she refused or took back is struck through.
function BeforeAfter({ before, after, changed, off }) {
  const C = useC();
  const cut = off ? { textDecorationLine: 'line-through' } : undefined;
  const box = { borderRadius: R.md, paddingHorizontal: S.md, paddingVertical: S.sm, gap: S.xxs };
  if (!before) return <View style={[box, { backgroundColor: C.sunk }]}><Txt selectable c={off ? 'faint' : 'ink'} style={cut}>{after}</Txt></View>;
  if (before.length < 26 && after.length < 26 && !/\n/.test(before + after)) {
    return (
      <View accessible accessibilityLabel={off ? `Still ${before}` : `${before}, then ${after}`} style={{ flexDirection: 'row', alignItems: 'center', gap: S.md, flexWrap: 'wrap' }}>
        <Txt t="figure" c={off ? 'ink' : 'faint'} style={off ? undefined : { fontWeight: '500' }}>{before}</Txt><ArrowRight size={20} color={C.faint} /><Txt t="figure" c={off ? 'faint' : 'ink'} style={cut}>{after}</Txt>
      </View>
    );
  }
  return (
    <View style={{ gap: S.sm }}>
      <View style={[box, { borderWidth: StyleSheet.hairlineWidth, borderColor: C.line }]}><Txt t="tiny" c="faint">{changed ? 'Before' : 'Now'}</Txt><Txt t="small" c="soft">{before}</Txt></View>
      <View style={[box, { backgroundColor: off ? C.sunk : C.goldSoft }]}><Txt t="tiny" c={off ? 'faint' : 'goldText'} style={{ fontWeight: '600' }}>{changed ? 'Now' : 'After your yes'}</Txt><Txt c={off ? 'faint' : 'ink'} style={cut}>{after}</Txt></View>
    </View>
  );
}

function Draft({ card }) {
  const C = useC();
  const { go } = useNav();
  const words = card.subject ? `${card.subject}\n${card.after}` : card.after;
  const [part, name] = PLACE[card.draft] || [];
  return (
    <Card style={{ gap: S.md }} testID="card-draft">
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.sm }}><Txt t="strong" style={{ flex: 1 }}>{card.title}</Txt><Pill text="Draft, not sent" tone="blue" /></View>
      {card.before ? <View style={{ borderLeftWidth: 3, borderLeftColor: C.line, paddingLeft: S.md }}><Txt t="small" c="soft">{card.before}</Txt></View> : null}
      <View style={{ backgroundColor: C.sunk, borderRadius: R.md, padding: S.md, gap: S.xs }}>{card.subject ? <Txt t="strong" selectable>{card.subject}</Txt> : null}<Txt selectable>{card.after}</Txt></View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.sm }}>
        <Btn icon={I.Copy} title="Copy" onPress={async () => { await Clipboard.setStringAsync(words); toast('Copied'); }} testID="draft-copy" />
        <Btn icon={I.Share} title="Share" onPress={() => { shareText(words).catch(() => {}); }} />
        {part ? <Btn kind="quiet" title={name} onPress={() => go(part)} /> : null}
      </View>
    </Card>
  );
}
