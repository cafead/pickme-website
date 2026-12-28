// Writing one offer: the words, who gets it, what a tap opens and when. Nothing leaves before the summary is confirmed.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import DateTimePicker from '@react-native-community/datetimepicker';
import { S, useC } from '../../core/theme';
import { get, post } from '../../core/api';
import { refresh, useLive } from '../../core/live';
import { useContent } from '../../core/content';
import { done } from '../../core/haptic';
import { Btn, Card, Chips, Columns, Field, Icons as I, Load, Press, Row, Screen, SearchBox, Section, Sheet, toast, Txt } from '../../ui';
import { itemsOf, late, lower, moment, nextFree, OFFERS, opens, phones, presets, presetTime, tooMany, WHO, WHO_NOTE } from './data';
import { tell } from '../customers/bits';
import Preview from './Preview';

const KEY = 'draft:offer';
const FRESH = { title: '', body: '', audience: 'all', page: '', item: '', when: 'now', other: '' };
export default function Compose({ params, back }) {
  const C = useC();
  const live = useLive(OFFERS, 60); const content = useContent(600);
  const items = useMemo(() => itemsOf(content.data), [content.data]);
  const [first] = useState({ ...FRESH, ...params.from }); const [f, setF] = useState(first); const [ready, setReady] = useState(Boolean(params.from));
  const [tried, setTried] = useState(false); const [pick, setPick] = useState(false); const [sum, setSum] = useState(false); const [busy, setBusy] = useState(false); const [android, setAndroid] = useState(false);
  const sentOff = useRef(false);
  const put = (x) => setF((o) => ({ ...o, ...x }));
  // A half-written offer waits here until it is sent or cleared.
  useEffect(() => { if (!params.from) AsyncStorage.getItem(KEY).then((raw) => { if (raw) setF({ ...FRESH, ...JSON.parse(raw), when: 'now', other: '' }); }).catch(() => {}).finally(() => setReady(true)); }, [params.from]);
  useEffect(() => { if (ready && f !== first && !sentOff.current) AsyncStorage.setItem(KEY, JSON.stringify(f)).catch(() => {}); }, [f, first, ready]);
  const d = live.data; const offers = d ? d.offers : [];
  const iso = f.when === 'now' ? null : f.when === 'other' ? f.other : presetTime(f.when);
  const n = d ? d.audiences[f.audience] : 0; const full = d && tooMany(offers, iso ? Date.parse(iso) : Date.now()); const free = full ? nextFree(offers) : null;
  const wrong = {
    title: f.title.trim() ? '' : 'Write a short title.', body: f.body.trim() ? '' : 'Write the message.',
    when: full ? `Two offers already go out in those 7 days.${free ? ` The next free time is ${lower(moment(free))}.` : ''}` : f.when === 'now' && !n ? 'No phone is in this group now. Choose another group, or a later time.' : f.when !== 'now' && (!iso || Date.parse(iso) < Date.now()) ? 'Choose a time from now on.' : '',
  };
  const check = () => { setTried(true); if (!wrong.title && !wrong.body && !wrong.when) setSum(true); };
  const leave = (text) => { sentOff.current = true; AsyncStorage.removeItem(KEY).catch(() => {}); refresh(OFFERS); done(); setSum(false); back(); tell(text); };
  const send = async () => {
    const title = f.title.trim(); const body = f.body.trim(); setBusy(true); const began = Date.now();
    try {
      const r = await post(OFFERS, { title, body, audience: f.audience, page: f.page, item: f.item, ...(iso ? { at: iso } : {}) });
      leave(r.sent ? `Sent to ${phones(r.reached)}` : `Planned for ${lower(moment(iso))}`);
    } catch (e) {
      // Without an answer it may have gone out all the same: the list knows, so she never sends it twice.
      const now = e.offline ? await get(OFFERS).catch(() => null) : null;
      const there = now && now.offers.find((o) => o.title === title && o.body === body && Date.parse(o.sentAt || o.at) >= began - 60e3);
      if (there) leave(there.sentAt ? `Sent to ${phones(there.reached)}` : `Planned for ${lower(moment(there.at))}`);
      else toast(e.offline && !now ? 'The internet stopped while sending. Look at the list of offers before you send it again.' : `Not sent. ${e.message}`, 'bad');
    } finally { setBusy(false); }
  };
  const clear = () => { setF(FRESH); setTried(false); };
  const chosen = items[f.item];
  const go = f.when === 'now' ? `Send to ${phones(n)}` : 'Plan the offer';
  return (
    <Screen title="Write an offer" note="It is kept here until you send it." back={back} live={live} actions={f.title || f.body ? <Btn kind="quiet" title="Clear" onPress={clear} /> : null}>
      <Load of={live} rows={5}>{() => (
        <Columns left={<>
          <Section title="The words">
            <Field label="Title" value={f.title} onChangeText={(title) => put({ title })} maxLength={60} placeholder="Momo Monday" error={tried && wrong.title} hint={`${60 - f.title.length} letters left. Short titles are read whole.`} testID="offer-title" />
            <Field label="Message" value={f.body} onChangeText={(body) => put({ body })} maxLength={160} multiline placeholder="20% off every momo today until 7 PM." error={tried && wrong.body} hint={`${160 - f.body.length} letters left`} testID="offer-body" />
          </Section>
          <Section title="Who gets it">
            <View accessibilityRole="radiogroup">{Object.keys(WHO).map((k, i) => (
              <Press key={k} still role="radio" state={{ checked: f.audience === k }} label={`${WHO[k][0]}, ${phones(d.audiences[k])}`} onPress={() => put({ audience: k })} testID={`who-${k}`} style={{ flexDirection: 'row', alignItems: 'center', gap: S.md, minHeight: 60, paddingVertical: S.sm, borderBottomWidth: i < 2 ? 1 : 0, borderBottomColor: C.line }}>
                {f.audience === k ? <I.CircleCheck size={22} color={C.goldText} /> : <I.Circle size={22} color={C.faint} />}
                <View style={{ flex: 1 }}><Txt t="strong">{WHO[k][0]}</Txt><Txt t="small" c="soft">{WHO_NOTE[k]}</Txt></View><Txt t="strong" c={d.audiences[k] ? 'ink' : 'faint'}>{phones(d.audiences[k])}</Txt>
              </Press>))}</View>
          </Section>
          <Section title="A tap opens">
            <Chips options={[['', 'The home page'], ['menu', 'The menu'], ['cake', 'Cake pre-order'], ['item', 'One item']]} value={f.item ? 'item' : f.page} onChange={(v) => (v === 'item' ? setPick(true) : put({ page: v, item: '' }))} />
            {f.item ? <Row last image={chosen ? chosen.image || null : null} title={chosen ? chosen.name : 'This item is no longer on the menu'} sub={chosen && chosen.group} right={<Btn small kind="quiet" title="Change" label="Choose another item" onPress={() => setPick(true)} />} /> : null}
          </Section>
          <Section title="When">
            <Chips options={presets()} value={f.when} onChange={(when) => put({ when, ...(when === 'other' && !f.other ? { other: free || nextFree(offers) || presetTime('next10') } : {}) })} />
            {f.when === 'other' ? <DateTimePicker value={new Date(f.other || Date.now())} mode="datetime" display="compact" minuteInterval={5} minimumDate={new Date()} maximumDate={new Date(Date.now() + 90 * 864e5)} timeZoneName="Asia/Kathmandu" accentColor={C.gold} themeVariant={C.dark ? 'dark' : 'light'} onChange={(e, v) => { if (v) put({ other: v.toISOString() }); }} style={{ alignSelf: 'flex-start' }} /> : null}
            {iso ? <Txt c="soft">Goes out {lower(moment(iso))}, Nepal time.</Txt> : null}
            {wrong.when && (tried || full) ? <Txt t="small" c="bad" accessibilityLiveRegion="polite">{wrong.when}</Txt> : late(iso) ? <Txt t="small" c="warn">That is late at night or early in the morning. People turn notifications off when they are woken.</Txt> : null}
          </Section>
        </>}
        right={<>
          <Card style={{ gap: S.md }}>
            <View style={{ flexDirection: 'row', alignItems: 'center' }}><Txt t="head" style={{ flex: 1 }}>On the phone</Txt><Btn small kind="quiet" title={android ? 'Show iPhone' : 'Show Android'} onPress={() => setAndroid(!android)} /></View>
            <Preview title={f.title.trim()} body={f.body.trim()} android={android} />
          </Card>
          <Card style={{ gap: S.md }}>
            <Txt c="soft">{d.left ? `You can send ${d.left === 1 ? 'one more offer' : `${d.left} offers`} in these 7 days.` : `The two offers of these 7 days are used.${nextFree(offers) ? ` The next one can go out from ${lower(moment(nextFree(offers)))}.` : ''}`}</Txt>
            <Btn kind="main" title="Look it over" onPress={check} testID="offer-check" />
            {tried && (wrong.title || wrong.body || wrong.when) ? <Txt t="small" c="bad" accessibilityLiveRegion="polite">{[wrong.title, wrong.body, wrong.when].filter(Boolean)[0]}</Txt> : null}
          </Card>
        </>} />
      )}</Load>
      <ItemSheet open={pick} onClose={() => setPick(false)} items={items} content={content} onPick={(item) => { put({ item, page: 'menu' }); setPick(false); }} />
      <Sheet open={sum} onClose={() => setSum(false)} title={f.when === 'now' ? 'Send this offer?' : 'Plan this offer?'}>
        <Preview title={f.title.trim()} body={f.body.trim()} android={android} />
        <Card>
          <Row title="Who" sub={WHO[f.audience][0]} right={<Txt t="strong">{phones(n)}{f.when === 'now' ? '' : ' today'}</Txt>} />
          <Row title="When" sub={f.when === 'now' ? 'As soon as you press the button below' : iso ? moment(iso) : ''} />
          <Row title="A tap opens" sub={opens(f, items)} last />
        </Card>
        <Txt c="soft">{f.when === 'now' ? `It goes to ${n === 1 ? 'a real customer' : 'real customers'} at once and cannot be called back.` : 'You can cancel it until then. Who gets it is counted at that moment.'}</Txt>
        <Btn kind="main" icon={f.when === 'now' ? I.Send : I.Clock} title={go} onPress={send} busy={busy} testID="offer-send" />
      </Sheet>
    </Screen>
  );
}
function ItemSheet({ open, onClose, items, content, onPick }) {
  const [q, setQ] = useState('');
  useEffect(() => { if (open) setQ(''); }, [open]);
  const t = q.trim().toLowerCase(); const list = Object.values(items).filter((x) => !t || `${x.name} ${x.group}`.toLowerCase().includes(t));
  return (
    <Sheet open={open} onClose={onClose} title="Which item?">
      <SearchBox value={q} onChange={setQ} placeholder="Search the menu" />
      <Load of={content}>{() => <View>{list.slice(0, 60).map((x, i) => <Row key={x.id} image={x.image || null} title={x.name} sub={x.group} last={i === Math.min(list.length, 60) - 1} onPress={() => onPick(x.id)} testID={`item-${x.id}`} />)}{list.length ? null : <Txt c="soft">Nothing on the menu has that name.</Txt>}{list.length > 60 ? <Txt t="small" c="faint">Type to see the other {list.length - 60}.</Txt> : null}</View>}</Load>
    </Sheet>
  );
}
