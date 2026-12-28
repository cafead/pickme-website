// Small pieces the customers' pages share.
import React, { useState } from 'react';
import { Image, ScrollView, View } from 'react-native';
import { Btn, IconBtn, Icons as I, Press, Txt } from '../../ui';
import { R, S, useC } from '../../core/theme';
import { imageUrl } from '../../core/api';
import { rs } from '../../core/format';
import { dayChoices, slotText, timeChoices } from './logic';

// A photo that fills its place. `px` = about how wide it is shown, so a small copy is asked for.
export function Photo({ uri, px = 640, style, icon: Icon = I.Image, children }) {
  const C = useC();
  const [bad, setBad] = useState('');
  const w = [160, 320, 480, 640, 960, 1280, 1600].find((v) => v >= px) || 1600;
  const u = uri && /^https:\/\/images\.unsplash\.com/.test(uri) ? uri.replace(/([?&]w=)\d+/, `$1${w}`) : imageUrl(uri, w);
  return (
    <View style={[{ backgroundColor: C.sunk, overflow: 'hidden', borderRadius: R.lg, alignItems: 'center', justifyContent: 'center' }, style]}>
      {u && bad !== u ? <Image source={{ uri: u }} onError={() => setBad(u)} resizeMode="cover" accessibilityIgnoresInvertColors style={{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0, width: '100%', height: '100%' }} /> : children ? null : <Icon size={28} color={C.faint} strokeWidth={1.6} />}
      {children}
    </View>
  );
}
export function Heart({ on, name, onPress, style }) {
  const C = useC();
  return (
    <Press onPress={onPress} label={`${on ? 'Remove from' : 'Add to'} favourites: ${name}`} state={{ selected: on }} style={[{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }, style]}>
      <I.Heart size={20} color={on ? C.bad : C.faint} fill={on ? C.bad : 'none'} />
    </Press>
  );
}
export const Label = ({ children, right }) => <View style={{ flexDirection: 'row', alignItems: 'center' }}><Txt t="small" c="soft" style={{ flex: 1, fontWeight: '600' }}>{children}</Txt>{right}</View>;
export const Block = ({ label, right, children }) => <View style={{ gap: S.sm }}>{label ? <Label right={right}>{label}</Label> : null}{children}</View>;

// Choices with a second line (a size and its price, a day and its date).
export function Options({ list, value, onChange, many, min = 96 }) {
  const C = useC();
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.sm }}>
      {list.map((o) => {
        const on = many ? (value || []).includes(o.id) : value === o.id;
        return (
          <Press key={o.id} disabled={o.off} onPress={() => onChange(many ? (on ? value.filter((x) => x !== o.id) : [...(value || []), o.id]) : o.id)} label={[o.title, o.sub].filter(Boolean).join(', ')} role={many ? 'checkbox' : 'radio'} state={many ? { checked: on } : { selected: on }} testID={o.testID}
            style={{ minHeight: 44, minWidth: min, paddingHorizontal: S.md, paddingVertical: S.sm, borderRadius: R.md, justifyContent: 'center', backgroundColor: on ? C.goldSoft : C.card, borderWidth: 1, borderColor: on ? C.gold : C.line }}>
            <Txt t="strong" c={on ? 'goldText' : 'ink'}>{o.title}</Txt>
            {o.sub ? <Txt t="small" c="soft">{o.sub}</Txt> : null}
          </Press>
        );
      })}
    </View>
  );
}
// A strip that slides sideways to the edges of its page.
export const Strip = ({ children, gap = S.md, style }) => <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={[{ gap }, style]}>{children}</ScrollView>;

// Day and time, thirty days ahead; times that are too soon are left out, the same as in the customers' app.
export function When({ c, lead = 0, date, time, onChange, days = 30, error }) {
  const list = dayChoices(days);
  const times = date ? timeChoices(c, date, lead).filter((x) => x.ok) : [];
  return (
    <View style={{ gap: S.md }}>
      <Block label="Day" right={date ? <Txt t="small" c="faint">{(list.find((d) => d.ad === date) || {}).bs}</Txt> : null}>
        <Strip gap={S.sm}><DayRow list={list} value={date} onChange={(ad) => onChange(ad, '')} /></Strip>
      </Block>
      {date ? <Block label="Time">{times.length ? <Options min={86} list={times.map((t) => ({ id: t.t, title: t.label }))} value={time} onChange={(t) => onChange(date, t)} /> : <Txt t="small" c="warn">No time is left on this day. Choose another day.</Txt>}</Block> : null}
      {error && !(date && time) ? <Txt t="small" c="bad" accessibilityLiveRegion="polite">{date ? 'Choose a time.' : 'Choose a day and a time.'}</Txt> : null}
      {date && time ? <Txt t="small" c="goldText">{slotText(date, time)}</Txt> : null}
    </View>
  );
}
function DayRow({ list, value, onChange }) {
  const C = useC();
  return list.map((d) => {
    const on = d.ad === value;
    return (
      <Press key={d.ad} onPress={() => onChange(d.ad)} label={`${d.top}, ${d.bs}`} state={{ selected: on }} role="radio" style={{ width: 92, paddingVertical: S.sm, borderRadius: R.md, alignItems: 'center', backgroundColor: on ? C.goldSoft : C.card, borderWidth: 1, borderColor: on ? C.gold : C.line }}>
        <Txt t="tiny" c="faint">{d.top}</Txt><Txt t="strong" c={on ? 'goldText' : 'ink'}>{d.mid}</Txt><Txt t="tiny" c="faint">{d.sub}</Txt>
      </Press>
    );
  });
}
// Photos full size, one at a time.
export function Album({ photos, at, onClose }) {
  const [i, setI] = useState(at);
  const p = photos[i];
  if (!p) return null;
  return (
    <View style={{ gap: S.md }}>
      <Photo uri={p.image} px={1280} style={{ width: '100%', aspectRatio: 4 / 3 }} />
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <IconBtn icon={I.ChevronLeft} label="Photo before" disabled={i === 0} onPress={() => setI(i - 1)} />
        <View style={{ flex: 1 }}><Txt t="strong" center>{p.caption || p.tag || `Photo ${i + 1} of ${photos.length}`}</Txt>{p.text ? <Txt t="small" c="soft" center>{p.text}</Txt> : null}</View>
        <IconBtn icon={I.ChevronRight} label="Next photo" disabled={i === photos.length - 1} onPress={() => setI(i + 1)} />
      </View>
      {onClose ? <Btn title="Back to all photos" onPress={onClose} /> : null}
    </View>
  );
}
export const Stars = ({ n, size = 16, onChange }) => {
  const C = useC();
  return <View accessibilityLabel={`${n} of 5 stars`} style={{ flexDirection: 'row' }}>{[1, 2, 3, 4, 5].map((k) => (onChange
    ? <Press key={k} label={`${k} ${k === 1 ? 'star' : 'stars'}`} state={{ selected: k === n }} onPress={() => onChange(k)} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}><I.Star size={size} color={C.gold} fill={k <= n ? C.gold : 'none'} /></Press>
    : <I.Star key={k} size={size} color={C.gold} fill={k <= n ? C.gold : 'none'} />))}</View>;
};
export function Ticks({ list }) {
  const C = useC();
  return <View style={{ gap: S.sm }}>{list.map((t) => <View key={t} style={{ flexDirection: 'row', gap: S.sm }}><View style={{ paddingTop: S.xxs }}><I.Check size={18} color={C.goldText} /></View><Txt style={{ flex: 1 }}>{t}</Txt></View>)}</View>;
}
// The sums that make a total: what was ordered, the delivery and everything that came off. The same lines before and after ordering.
export function SumLines({ of: x }) {
  const lines = [['Food and drinks', x.food], ['Delivery', x.fee], ["A friend's welcome", -x.welcome], ['Points', -x.points], [x.percent ? `Santa's wheel ${x.percent}%` : 'Santa\'s wheel', -x.wheel]].filter(([, v], n) => v || !n);
  return lines.map(([t, v]) => <View key={t} style={{ flexDirection: 'row' }}><Txt t="small" c="soft" style={{ flex: 1 }}>{t}</Txt><Txt t="small" style={{ fontVariant: ['tabular-nums'] }}>{v < 0 ? `- ${rs(-v)}` : rs(v)}</Txt></View>);
}
