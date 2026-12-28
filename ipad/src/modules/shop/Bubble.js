// One message of the help chat: words, photos, a file, a voice message, a place, the quote and the ticks.
import React from 'react';
import { View } from 'react-native';
import { useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import { Icons as I, IconBtn, Press, Txt, act } from '../../ui';
import { R, S, useC } from '../../core/theme';
import { imageUrl } from '../../core/api';
import { maps, openUrl } from '../../core/out';
import { adLabel, dayOf, time } from '../../core/format';
import { Photo } from './parts';

// The server starts its short lines with a small picture; here the words are enough.
export const plain = (t) => String(t || '').replace(/^(🚫|🎤|📷|📄|📍)\s*/, '');
const TICK = { sent: 'Sent', got: 'Received', seen: 'Seen' };
const secs = (n) => `${Math.floor(n / 60)}:${String(Math.floor(n) % 60).padStart(2, '0')}`;

export function Bubble({ m, before, hit, max, onHold }) {
  const C = useC();
  const mine = m.from === 'customer';
  const day = dayOf(m.at);
  const reacts = (m.reacts || []).map((r) => r.e);
  return (
    <>
      {!before || dayOf(before.at) !== day ? <Txt t="tiny" c="faint" center style={{ paddingVertical: S.sm }}>{adLabel(day)}</Txt> : null}
      <Press still onPress={onHold} onLongPress={onHold} label={`${mine ? 'You' : m.by || 'The cafe'}: ${m.deleted ? 'deleted' : m.text || 'a file'}. Open for more`} testID={`msg-${m.id}`}
        style={{ alignSelf: mine ? 'flex-end' : 'flex-start', maxWidth: max, minWidth: 96, padding: S.md, gap: S.xs, borderRadius: R.lg, backgroundColor: mine ? C.goldSoft : C.card, borderWidth: 1, borderColor: hit ? C.gold : mine ? C.goldSoft : C.line }}>
        {mine ? null : <Txt t="tiny" c="goldText">{m.by}</Txt>}
        {m.reply ? <View style={{ borderLeftWidth: 3, borderLeftColor: C.gold, paddingLeft: S.sm }}><Txt t="tiny" c="goldText">{m.reply.mine ? 'You' : m.reply.name || 'Pick Me Cafe'}</Txt><Txt t="small" c="soft" numberOfLines={2}>{plain(m.reply.text)}</Txt></View> : null}
        {m.deleted ? <Txt t="small" c="faint">This message was deleted.</Txt> : null}
        {(m.photos || (m.photo ? [{ url: m.photo }] : [])).map((p, n) => (p.gone ? <Txt key={n} t="small" c="faint">Photo removed after 5 days</Txt> : <Press key={n} still onPress={() => act(() => openUrl(imageUrl(p.url)))} label="Open the photo"><Photo uri={p.url} px={480} style={{ width: 220, height: 220 * Math.min(1.3, (p.h || 1) / (p.w || 1)) }} /></Press>))}
        {m.photoGone ? <Txt t="small" c="faint">Photo removed after 5 days</Txt> : null}
        {m.file ? <Press onPress={() => (m.file.gone ? null : act(() => openUrl(imageUrl(m.file.url))))} label={`Open ${m.file.name}`} style={{ minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: S.sm }}><I.FileText size={20} color={C.goldText} /><Txt t="strong" numberOfLines={2} style={{ flexShrink: 1 }}>{m.file.name}{m.file.gone ? ', removed' : ''}</Txt></Press> : null}
        {m.voice ? (m.voice.gone ? <Txt t="small" c="faint">Voice message removed</Txt> : <Voice v={m.voice} />) : null}
        {m.loc ? <Press onPress={() => act(() => maps(m.loc.lat, m.loc.lng))} label="Open the place in Google Maps" style={{ minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: S.sm }}><I.MapPin size={20} color={C.goldText} /><Txt t="strong">{m.loc.label || 'A place on the map'}</Txt></Press> : null}
        {m.text && !m.deleted ? <Txt selectable>{m.text}</Txt> : null}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.sm, justifyContent: 'flex-end' }}>{reacts.length ? <Txt t="small" style={{ flex: 1 }}>{reacts.join(' ')}</Txt> : null}<Txt t="tiny" c="faint">{[m.pinned ? 'Pinned' : '', m.edited ? 'Changed' : '', time(m.at), mine ? TICK[m.tick] : ''].filter(Boolean).join(', ')}</Txt></View>
      </Press>
    </>
  );
}
function Voice({ v }) {
  const p = useAudioPlayer({ uri: imageUrl(v.url) });
  const s = useAudioPlayerStatus(p);
  const play = () => { if (s.playing) { p.pause(); return; } if (s.didJustFinish || (s.duration && s.currentTime >= s.duration - 0.1)) p.seekTo(0); p.play(); };
  return <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.xs }}><IconBtn icon={s.playing ? I.Pause : I.Play} label={s.playing ? 'Pause the voice message' : 'Play the voice message'} onPress={play} /><Txt t="small" style={{ fontVariant: ['tabular-nums'] }}>{secs(s.playing ? s.currentTime : v.dur)}</Txt></View>;
}
