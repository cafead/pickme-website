// Everyone who works with the cafe's apps. What waits for her answer is on top; on a wide page the chosen person opens beside
// the list, on a narrow one on a page of its own.
import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { R, S, useC } from '../../core/theme';
import { post } from '../../core/api';
import { change, refresh, useLive } from '../../core/live';
import { useContent } from '../../core/content';
import { ago, plural, rs, t12 } from '../../core/format';
import { useNav } from '../../nav/context';
import { act, Badge, Btn, Columns, Empty, Icons as I, Load, Pill, Row, Screen, Section, toast, Txt } from '../../ui';
import { ASKS, IPADS, RIDERS, ROLE, RING, standing, useAsks, usePeople, useProblems, VERSIONS } from './data';
import { PersonCards } from './Person';
import AddPerson from './AddPerson';

export default function Team({ params, push }) {
  const { width } = useNav();
  const wide = width >= 880;
  const people = usePeople();
  const [picked, setPicked] = useState('');
  useEffect(() => { if (params.id) setPicked(params.id); }, [params]); // opened on one person from another part; the list still works after that
  const [adding, setAdding] = useState(false);
  const chosen = (picked && people.find(picked)) || people.team[0] || (people.staff.data ? people.heads[0] : null);
  const open = (p) => (wide ? setPicked(p.id) : push('person', { id: p.id }));
  const row = (p, i, list) => <PersonRow key={p.id} p={p} on={wide && chosen && chosen.id === p.id} last={i === list.length - 1} onPress={() => open(p)} />;
  const online = people.now.data ? people.now.data.online : 0;
  const list = (
    <>
      <Section title="Staff and riders" gap={S.xs} testID="people">
        <Load of={people.staff} rows={3} empty={(d) => (d.length ? null : <Empty icon={I.UserPlus} title="No staff logins yet" text="Each person gets a login of their own, so bills and orders carry their name." action="Add a person" onAction={() => setAdding(true)} />)}>{() => <View>{people.team.map(row)}</View>}</Load>
      </Section>
      <Section title="Owners" note="Owner logins can see and change everything" gap={S.xs}>
        <Load of={people.owners} rows={2}>{() => <View>{people.heads.map(row)}</View>}</Load>
      </Section>
      <Doors push={push} />
    </>
  );
  return (
    <Screen title="Team" note={people.now.data ? `${online ? plural(online, 'person', 'people') : 'Nobody'} using the cafe's apps right now` : 'Who works here, and their phones'} live={people.lives} testID="team"
      actions={<Btn kind="main" icon={I.UserPlus} title="Add a person" onPress={() => setAdding(true)} testID="add-person" />}>
      <Asks />
      {wide ? <Columns share={1.05} left={list} right={chosen ? <PersonCards p={chosen} push={push} gone={() => setPicked('')} /> : null} /> : list}
      <AddPerson open={adding} onClose={() => setAdding(false)} made={(p) => { if (wide) setPicked(p.id); }} />
    </Screen>
  );
}

const ICON = { staff: I.User, driver: I.Bike, owner: I.ShieldCheck };
function PersonRow({ p, on, last, onPress }) {
  const C = useC();
  const [words, tone] = standing(p);
  return (
    <Row {...(p.photo ? { image: p.photo } : { icon: ICON[p.role] })} last={last || on} onPress={onPress} testID={`person-${p.username || p.id}`}
      title={p.name} sub={ROLE[p.role]} right={tone === 'plain' ? <Txt t="small" c="soft">{words}</Txt> : <Pill text={words} tone={tone} style={{ alignSelf: 'center' }} />}
      style={{ marginHorizontal: -S.sm, paddingHorizontal: S.sm, ...(on ? { backgroundColor: C.goldSoft, borderRadius: R.md } : {}) }} />
  );
}

/* ---------- discounts above what staff may give ---------- */
function Asks() {
  const narrow = useNav().width < 640; // the two answers go under the words
  const { live, list } = useAsks();
  if (!list.length) return null;
  const answer = (a, ok) => act(async () => {
    change(ASKS, (d) => d.map((x) => (x.id === a.id ? { ...x, status: ok ? 'approved' : 'refused' } : x)));
    // The other owner may have been first: say what it is now, not what was tapped.
    try { const r = await post(`/api/admin/approvals/${a.id}`, { ok }); const yes = r.status !== 'refused';
      toast(yes !== ok ? `It was already ${yes ? 'approved' : 'refused'} on another phone` : ok ? 'Approved. The bill can be saved at the counter.' : 'Refused'); } finally { refresh(ASKS); }
  });
  return (
    <Section title="Asking for your yes" note="A discount above what staff may give. A request lasts 30 minutes." right={<Badge n={list.length} tone="bad" />} gap={S.xs} testID="asks">
      {live.data ? list.map((a, i) => {
        const answers = <View style={{ flexDirection: 'row', gap: S.sm }}><Btn title="Refuse" onPress={() => answer(a, false)} testID="refuse" /><Btn title="Approve" icon={I.Check} onPress={() => answer(a, true)} testID="approve" /></View>;
        return (
          <View key={a.id}>
            <Row icon={I.Percent} tone="bad" lines={3} last={narrow || i === list.length - 1} title={`${a.by} asks for ${a.percent}% off: ${rs(a.amount)} of ${rs(a.total)}`} sub={[a.what, ago(new Date(a.at).toISOString())].filter(Boolean).join(', ')} right={narrow ? null : answers} />
            {narrow ? answers : null}
          </View>
        );
      }) : null}
    </Section>
  );
}

/* ---------- the other pages of this part, each with how it stands ---------- */
function Doors({ push }) {
  const riders = useLive(RIDERS, 60); const ring = useLive(RING, 120); const ver = useLive(VERSIONS, 300); const pads = useLive(IPADS, 300); const web = useContent();
  const problems = useProblems();
  const away = riders.data ? riders.data.drivers.filter((d) => d.leave) : [];
  const first = ring.data && ring.data.staffId ? (ring.data.logins.find((l) => l.id === ring.data.staffId) || {}).name : '';
  const testing = ver.data && ver.data.testing; const behind = ver.data ? ver.data.phones.filter((p) => p.behind).length : 0;
  const brand = web.data && web.data.brand;
  return (
    <Section title="Phones and safety" gap={S.xs}>
      <Row icon={I.Bike} title="Riders" sub={!riders.data ? ' ' : !riders.data.drivers.length ? 'No rider login yet' : away.length ? `${away.map((d) => d.name).join(' and ')} on leave today` : 'Deliveries, kilometres, cash and leave'} onPress={() => push('record')} testID="door-record" />
      <Row icon={I.Clock} title="Working hours and ringing" sub={[brand ? `${t12(brand.open)} to ${t12(brand.close)}` : '', first ? `${first} rings first` : ring.data ? 'Every phone rings at once' : ''].filter(Boolean).join('. ') || ' '} onPress={() => push('ringing')} testID="door-ringing" />
      <Row icon={I.Phone} title="Phones and versions" sub={!ver.data ? ' ' : testing ? `Version ${testing.version} is waiting for your test` : behind ? `${plural(behind, 'phone')} on an older version` : `Version ${ver.data.released.version} for everyone`} right={testing ? <Pill text="To test" tone="blue" /> : null} onPress={() => push('phones')} testID="door-phones" />
      <Row icon={I.Bug} title="Problems staff reported" sub={problems.live.data ? (problems.live.data.length ? `Last one ${ago(problems.live.data[0].at)}` : 'None so far') : ' '} right={<Badge n={problems.fresh.length} tone="bad" />} onPress={() => push('problems')} testID="door-problems" />
      <Row icon={I.Lock} title="Your password and safety" sub={pads.data ? `${plural(pads.data.rows.length, 'iPad')} signed in` : ' '} onPress={() => push('security')} last testID="door-security" />
    </Section>
  );
}
