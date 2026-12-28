// The frame of every page here: "Looking" or "Order for real", as on a phone or the full iPad, and the basket.
import React, { createContext, useContext, useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';
import Smartphone from 'lucide-react-native/icons/smartphone';
import Tablet from 'lucide-react-native/icons/tablet';
import { Bones, Btn, Dim, Empty, IconBtn, Icons as I, Pill, Screen, Seg, Txt, ask } from '../../ui';
import { Daylight, R, S, useC } from '../../core/theme';
import { useNav } from '../../nav/context';
import { useSession } from '../../core/session';
import { loadContent, set, setReal, useFresh, useShop } from './store';
import { findItem } from './logic';
import { XmasTop, XmasSnow } from './Xmas';

const PHONE = 390; // points across on the customers' most common phones
const Ctx = createContext({ w: 800, phone: false });
export const useStage = () => useContext(Ctx);

async function choose(v) {
  if (v === 'look') { setReal(false); return; }
  const yes = await ask('Order for real?', 'Orders, bookings, reviews and messages you send from here go to the cafe: the phones ring and the money counts, the same as from a customer.', 'Order for real', { bad: false, no: 'Only look' });
  if (yes) setReal(true);
}

// The guest's page itself, in the customers' own colours; the owner's dark look only makes it dimmer, as every preview.
function Glass({ phone, width, children }) {
  const C = useC();
  return <View style={[{ flex: 1, backgroundColor: C.bg }, phone && { width, borderRadius: 46, borderWidth: 8, borderColor: C.ink, overflow: 'hidden', paddingTop: S.lg }]}>{children}</View>;
}
const Foot = ({ room, children }) => { const C = useC(); return <View style={{ paddingHorizontal: room, paddingVertical: S.md, borderTopWidth: 1, borderTopColor: C.line, backgroundColor: C.card }}><View style={{ width: '100%', maxWidth: 1132, alignSelf: 'center' }}>{children}</View></View>; };

// children = the page, or a function of the website's content: (c) => …
export function Page({ title, back, push, children, foot, tabs, scroll = true, wide }) {
  const s = useShop();
  const nav = useNav();
  const [w, setW] = useState(0);
  useFresh();
  const phone = s.frame === 'phone';
  const count = s.cart.reduce((n, l) => n + l.qty, 0);
  const room = phone ? S.lg : S.xl;
  const inside = typeof children !== 'function' ? children : s.content ? children(s.content)
    : s.fault ? <Empty icon={s.offline ? I.WifiOff : I.TriangleAlert} title={s.offline ? 'No internet connection' : 'The website could not be read'} text={s.fault} action="Try again" onAction={loadContent} /> : <Bones rows={6} />;
  const body = scroll
    ? <ScrollView style={{ flex: 1 }} contentContainerStyle={{ width: '100%', maxWidth: wide || phone ? undefined : 1180, alignSelf: 'center', padding: room, paddingTop: S.md, paddingBottom: S.xxxl, gap: S.lg }} keyboardShouldPersistTaps="handled" keyboardDismissMode="interactive">{inside}</ScrollView>
    : <View style={{ flex: 1, paddingHorizontal: room, paddingTop: S.md }}>{inside}</View>;
  const stage = (
    <View onLayout={(e) => setW(Math.floor(e.nativeEvent.layout.width))} style={{ flex: 1 }}>
      {w ? (
        <Ctx.Provider value={{ w: w - room * 2, phone }}>
          <XmasTop />
          {tabs && !phone ? <View style={{ paddingHorizontal: room }}>{tabs}</View> : null}
          <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
            {body}
            {foot ? <Foot room={room}>{foot}</Foot> : null}
          </KeyboardAvoidingView>
          {tabs && phone ? tabs : null}
          <XmasSnow />
        </Ctx.Provider>
      ) : null}
    </View>
  );
  return (
    <Screen title={title} back={back} scroll={false} padded={false} note={s.real ? undefined : 'Looking: try everything, nothing is sent.'}
      actions={<>
        {s.real ? <View><Pill tone="warn" icon={I.TriangleAlert} text="Orders go to the cafe" /></View> : null}
        <Seg small options={[['look', 'Looking'], ['real', 'Order for real']]} value={s.real ? 'real' : 'look'} onChange={choose} />
        <View style={{ flexDirection: 'row' }}>
          <IconBtn icon={Smartphone} label="Show it as on a phone" on={phone} onPress={() => set({ frame: 'phone' })} testID="frame-phone" />
          <IconBtn icon={Tablet} label="Show it on the full iPad" on={!phone} onPress={() => set({ frame: 'full' })} testID="frame-full" />
        </View>
        <IconBtn icon={I.ShoppingBasket} label={count ? `The basket, ${count} inside` : 'The basket, empty'} dot={count > 0} onPress={() => push('basket')} testID="basket" />
      </>}>
      {phone ? (
        <View style={{ flex: 1, alignItems: 'center', paddingBottom: S.lg }}>
          <Dim style={{ flex: 1, maxHeight: 860, borderRadius: 46, borderWidth: 0 }}><Daylight><Glass phone width={Math.min(PHONE + 16, nav.width - S.lg)}>{stage}</Glass></Daylight></Dim>
        </View>
      ) : <Dim style={{ flex: 1, marginHorizontal: S.xl, marginBottom: S.lg, borderRadius: R.lg }}><Daylight><Glass>{stage}</Glass></Daylight></Dim>}
    </Screen>
  );
}

// "Change this": opens the right editor of the app, `to` being [part, page, params].
const useOpen = ([part, page, params]) => { const nav = useNav(); return () => nav.go(part, page, { ...params, stamp: Date.now() }); };
export function Change({ to, what }) {
  return <Btn small kind="quiet" icon={I.Pencil} title="Change this" label={`Change this: ${what}`} onPress={useOpen(to)} />;
}
// The same, small, where a word in every card would be too much.
export function ChangeIcon({ to, what }) {
  return <IconBtn icon={I.Pencil} label={`Change this: ${what}`} onPress={useOpen(to)} />;
}
export const site = (panel, what) => <Change to={['site', 'main', { panel }]} what={what} />;
export const menu = (page, what, params) => <Change to={['menu', page, params]} what={what} />;
// A special of an event is changed with its event, everything else on the menu page.
export const itemDoor = (c, id) => { const hit = findItem(c, id); return hit && hit.g.special ? ['site', 'main', { panel: 'events' }] : ['menu', 'item', { id }]; };

// A heading inside the page: the website's small line, the title and "Change this".
export function Head({ script, title, text, change }) {
  return (
    <View style={{ gap: S.xs }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.sm, minHeight: 34 }}>
        <View style={{ flex: 1 }}>{script ? <Txt t="small" c="goldText">{script}</Txt> : null}<Txt t="figure" accessibilityRole="header">{title}</Txt></View>
        {change}
      </View>
      {text ? <Txt c="soft" style={{ maxWidth: 720 }}>{text}</Txt> : null}
    </View>
  );
}

// The last button of anything that would reach the cafe. `would` = what it does, a list of short sentences.
//   check() gives '' or what is still missing; onSend() sends it. A change of `form` takes the old answer away.
export function SendBtn({ form, title, looking, would = [], check, onSend, icon, disabled, testID }) {
  const { real } = useShop();
  const { name } = useSession();
  const [seen, setSeen] = useState(false);
  const [err, setErr] = useState('');
  const typed = JSON.stringify(form);
  useEffect(() => { setErr(''); setSeen(false); }, [typed]);
  const go = async () => {
    const miss = check ? check() : '';
    setErr(miss || ''); setSeen(false);
    if (miss) return;
    if (!real) { setSeen(true); return; }
    try { await onSend(name || 'Arpana'); } catch (e) { setErr(e.message); }
  };
  return (
    <View style={{ gap: S.sm }}>
      {err ? <Notice tone="bad" text={err} /> : null}
      {seen && !real ? <Notice tone="blue" title="Nothing was sent. For real, this would:" list={would} /> : null}
      <Btn kind="main" icon={real ? icon : I.Eye} title={real ? title : looking || `Would ${title.charAt(0).toLowerCase()}${title.slice(1)}`} onPress={go} disabled={disabled} testID={testID || 'send'} />
    </View>
  );
}
export function Notice({ tone = 'gold', title, text, list, children }) {
  const C = useC();
  const [bg, fg, Icon] = { gold: [C.goldSoft, C.goldText, I.Info], bad: [C.badSoft, C.bad, I.TriangleAlert], warn: [C.warnSoft, C.warn, I.TriangleAlert], ok: [C.okSoft, C.ok, I.CircleCheck], blue: [C.blueSoft, C.blue, I.Eye] }[tone];
  return (
    <View accessibilityLiveRegion="polite" style={{ flexDirection: 'row', gap: S.md, backgroundColor: bg, borderRadius: R.md, padding: S.md }}>
      <View style={{ paddingTop: S.xxs }}><Icon size={18} color={fg} /></View>
      <View style={{ flex: 1, gap: S.xs }}>
        {title ? <Txt t="strong">{title}</Txt> : null}
        {text ? <Txt t="small">{text}</Txt> : null}
        {(list || []).filter(Boolean).map((x) => <Txt key={x} t="small">{'\u2022'} {x}</Txt>)}
        {children}
      </View>
    </View>
  );
}
