// Small pictures of how a panel will look on the website, drawn from the draft. They follow every letter she types.
import React from 'react';
import { Text, View } from 'react-native';
import { rs, t12 } from '../../core/format';
import { maps, openUrl } from '../../core/out';
import { R, S, T, useC } from '../../core/theme';
import { act, Btn, Card, Notice, Pic, Pill, Row, Txt, Icons as I } from '../../ui';
import { useNav } from '../../nav/context';
import { staleDelivery } from './stale';
import { closedNow, closedText } from './closed';
import { eventState, spanText } from './events';
import Framed from './Framed';
import { FontName } from './Picks';
import { getAt } from './path';

// The website's own colours: the page is always light, so in the dark version it is a little dimmer, with an edge.
const dim = (C) => (C.dark ? { opacity: C.paper, borderWidth: 1, borderColor: C.edge } : null);
const Page = ({ c, children, style }) => <View accessibilityLabel="How it looks on the website" style={[{ backgroundColor: c.theme.bg, borderRadius: R.lg, padding: S.lg, gap: S.sm, overflow: 'hidden' }, dim(useC()), style]}>{children}</View>;
const W = ({ c, kind = 'ink', size = 15, bold, children, center }) => <Text style={{ color: c.theme[kind], fontSize: size, lineHeight: Math.round(size * 1.4), fontWeight: bold ? '600' : '400', textAlign: center ? 'center' : 'left' }} maxFontSizeMultiplier={1.3}>{children}</Text>;
const Pressy = ({ c, title, line }) => (title ? <View style={{ backgroundColor: line ? 'transparent' : c.theme.button, borderWidth: 1, borderColor: line ? c.theme.gold : c.theme.button, borderRadius: Math.min(22, c.theme.radius + 4), paddingHorizontal: 14, paddingVertical: 8 }}><Text style={{ color: line ? c.theme.ink : '#FFFFFF', fontSize: 13, fontWeight: '600' }} maxFontSizeMultiplier={1.2}>{title}</Text></View> : null);

export function HeroPreview({ c }) {
  const h = c.hero;
  const side = h.layout !== 'full';
  const words = (
    <View style={{ flex: 1, gap: 6, justifyContent: 'center' }}>
      {h.script ? <Text style={{ fontFamily: 'CormorantGaramond_500Medium_Italic', fontSize: 20, color: c.theme.accent }}>{h.script}</Text> : null}
      <W c={c} size={28} bold>{h.title}</W><W c={c} kind="muted">{h.line}</W>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 4 }}><Pressy c={c} title={h.button3} /><Pressy c={c} title={h.button} line /></View>
    </View>
  );
  const pic = <View style={side ? { flex: 1.1 } : { opacity: 0.35, position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 }}><Framed uri={h.image} crop={(c.crops || {})[h.image]} ratio={1.45} radius={side ? 14 : 0} />{h.glass !== false && side ? <View style={{ position: 'absolute', left: '18%', top: '38%', borderRadius: 30, paddingHorizontal: 16, paddingVertical: 8, backgroundColor: 'rgba(255,255,255,0.45)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.8)' }}><Text style={{ color: '#2A211A', fontSize: 14, fontWeight: '600' }}>{h.glassText || c.brand.name}</Text></View> : null}</View>;
  return <Page c={c} style={{ flexDirection: h.layout === 'left' ? 'row-reverse' : 'row', gap: S.lg, minHeight: 200 }}>{side ? <>{words}{pic}</> : <>{pic}{words}</>}</Page>;
}
export function BrandPreview({ c }) {
  const b = c.brand; const shut = closedNow(c.closure);
  return (
    <Page c={c} style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: S.lg }}>
      {b.logo ? <Pic uri={b.logo} size={64} style={{ backgroundColor: 'transparent' }} /> : null}
      <View style={{ flexGrow: 1, flexShrink: 1, flexBasis: 180 }}><W c={c} size={20} bold>{b.name}</W><W c={c} kind="muted">{b.address}</W><W c={c} kind="muted">{b.hoursText} · {b.phone}</W></View>
      <Pill text={shut ? closedText(c.closure) : `Orders ${t12(b.open)} to ${t12(b.close)}`} tone={shut ? 'bad' : 'ok'} />
    </Page>
  );
}
export function ClosedPreview({ c }) {
  const k = c.closure; const on = closedNow(k);
  return (
    <View style={{ gap: S.sm }}>
      <Pill text={closedText(k)} tone={on ? 'bad' : 'ok'} />
      <View accessibilityLabel="The bar on the website" style={{ backgroundColor: '#8E2A1E', borderRadius: R.md, paddingHorizontal: S.lg, paddingVertical: S.md, opacity: on ? 1 : 0.5 }}><Text style={{ color: '#FFFFFF', fontSize: 14, lineHeight: 20 }}><Text style={{ fontWeight: '700' }}>{k.title}</Text> {k.text}</Text></View>
    </View>
  );
}
export function ThemePreview({ c }) {
  const t = c.theme;
  return (
    <Page c={c} style={{ gap: S.md }}>
      <FontName name={t.fontScript} color={t.accent} height={34 * (t.headingScale || 1)} />
      <FontName name={t.fontDisplay} color={t.accent} height={48 * (t.headingScale || 1)} />
      <View style={{ backgroundColor: t.surface, borderRadius: Math.min(40, t.radius), borderWidth: 1, borderColor: t.gold, padding: S.lg, gap: S.sm }}>
        <FontName name={t.fontBody} color={t.ink} height={(t.bodySize || 16) * 1.9} />
        <W c={c} kind="muted" size={t.bodySize}>Soft text on a card, like the description of a cake.</W>
        <View style={{ flexDirection: 'row', gap: S.sm }}><Pressy c={c} title="Order now" /><Pressy c={c} title="See more" line /></View>
      </View>
    </Page>
  );
}
export const EventState = (e) => { const s = eventState(e); return <Pill text={s.text.replace('Showing, ', '')} tone={{ showing: 'ok', starting: 'blue', off: 'plain', none: 'warn', ended: 'plain' }[s.key]} style={{ alignSelf: 'center' }} />; };
export function EventPreview({ c, item: e }) {
  const s = eventState(e);
  return (
    <Page c={c} style={{ flexDirection: 'row', gap: S.lg, alignItems: 'center' }}>
      <View style={{ flex: 1, gap: 6 }}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>{e.tag ? <Pill text={e.tag} tone="gold" /> : null}<Pill text={s.text} tone={s.key === 'showing' ? 'ok' : s.key === 'starting' ? 'blue' : 'plain'} /></View>
        <W c={c} size={22} bold>{e.title}</W><W c={c} kind="muted">{e.text}</W><W c={c} kind="accent" size={13}>{spanText(e.start, e.days)}</W>
        <View style={{ flexDirection: 'row' }}><Pressy c={c} title={e.button} /></View>
      </View>
      <View style={{ width: '42%' }}><Framed uri={e.image} crop={(c.crops || {})[e.image]} ratio={1.2} /></View>
    </Page>
  );
}
export function GooglePreview({ c }) {
  const C = useC(); const s = c.seo;
  const cut = (t, n) => (t && t.length > n ? `${t.slice(0, n).trim()}…` : t);
  return (
    <Card style={{ gap: S.xs }}>
      <Txt t="small" c="faint">In Google</Txt>
      <Txt t="small" c="soft">pickmecafe.com.np</Txt><Text style={[T.head, { color: C.blue }]}>{cut(s.title, 62)}</Text><Txt t="small" c="soft">{cut(s.description, 158)}</Txt>
      <Txt t="small" c="faint" style={{ marginTop: S.sm }}>As a shared link</Txt>
      <View style={{ flexDirection: 'row', gap: S.md, backgroundColor: C.sunk, borderRadius: R.md, padding: S.sm, alignItems: 'center' }}><Pic uri={s.image || c.hero.image} size={64} /><View style={{ flex: 1 }}><Txt t="strong" numberOfLines={2}>{s.title}</Txt><Txt t="tiny" c="faint">pickmecafe.com.np</Txt></View></View>
    </Card>
  );
}
export function DeliveryPreview({ c, open }) {
  const { go } = useNav();
  const old = staleDelivery(c);
  return (
    <View style={{ gap: S.md }}>
      <DeliveryNow c={c} />
      {old.length ? (
        <Notice title={old.length === 1 ? 'A text on the website names another charge or distance' : `${old.length} texts on the website name another charge or distance`} text="The words are typed by hand and do not follow the numbers below. Correct them too.">
          {old.map((x, i) => <Row key={i} title={x.where} sub={x.says} lines={3} onPress={x.to ? () => (x.to.part ? go(x.to.part, x.to.page) : open(x.to.id, x.to.at || [])) : undefined} last={i === old.length - 1} testID={`stale-${i}`} />)}
        </Notice>) : null}
    </View>
  );
}
function DeliveryNow({ c }) {
  const p = c.payment; const d = c.delivery;
  if (d.on === false || c.ordering.delivery === false) return <Says icon={I.Bike} tone="warn" text="Customers cannot choose delivery now." />;
  return <Says icon={I.Bike} text={Number(p.farKm) < Number(d.radiusKm) && p.farFee !== p.deliveryFee ? `${rs(p.deliveryFee)} up to ${p.farKm} km, ${rs(p.farFee)} up to ${d.radiusKm} km. Further away is refused.` : `${rs(p.deliveryFee)} up to ${d.radiusKm} km. Further away is refused.`} />;
}
export function LoyaltyPreview({ c }) {
  const l = c.loyalty; const got = Math.floor((1000 * l.percent) / 100);
  if (c.features.points === false) return <Says icon={I.Star} tone="warn" text="Points are switched off. Nobody collects or uses them." />;
  return <Says icon={I.Star} text={`An order of ${rs(1000)} gives ${got} points, worth ${rs(got * l.rupeesPerPoint)}. They can be used from ${l.minSpend} points on, for ${l.expiryMonths} months.`} />;
}
function Says({ icon: Icon, text, tone }) {
  const C = useC();
  return <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.md, backgroundColor: tone ? C.warnSoft : C.goldSoft, borderRadius: R.lg, padding: S.lg }}><Icon size={22} color={tone ? C.warn : C.goldText} strokeWidth={1.8} /><Txt style={{ flex: 1 }}>{text}</Txt></View>;
}
// To check two long numbers, or a link, with the eyes.
const Check = ({ go }) => <Btn small icon={I.MapPin} title="Check it on the map" onPress={() => act(go)} style={{ alignSelf: 'flex-start' }} />;
export const SpotOnMap = ({ f, c }) => { const at = getAt(c, f.k); return <Check go={() => maps(at.lat, at.lng)} />; };
export const OpenMapLink = ({ value }) => (value ? <Check go={() => openUrl(value)} /> : null);
