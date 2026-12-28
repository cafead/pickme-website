// Who brought whom. Points for a friend come by themselves; the owner can take them back with a reason.
import React, { useState } from 'react';
import { View } from 'react-native';
import { S } from '../../core/theme';
import { post } from '../../core/api';
import { refresh } from '../../core/live';
import { num } from '../../core/format';
import { useNav } from '../../nav/context';
import { act, Btn, Chips, Columns, Empty, Field, Icons as I, Load, Pill, Row, Section, Sheet, Txt } from '../../ui';
import { date, FRIENDS, LEDGER, PEOPLE, points, pointsPath, worth, useRules } from './data';
import { Figures, More, Rules, tell } from './bits';

const STATE = { waiting: ['Waiting', 'plain', 'The first order is not done yet'], paid: ['Points given', 'ok', ''], capped: ['Limit reached', 'warn', 'The friend was welcomed, no points for the referrer'], owed: ['No phone yet', 'warn', 'Points come when the referrer adds a phone'], taken: ['Taken back', 'bad', ''] };
const WHY = ['Same person with two accounts', 'Family members on one phone', 'The order was not real'];
export default function Referrals({ live, open }) {
  const { go } = useNav(); const rules = useRules();
  const [only, setOnly] = useState(''); const [take, setTake] = useState(null);
  return (
    <Load of={live} rows={6}>{(d) => {
      const R = d.rules; const rows = d.rows.filter((r) => !only || r.status === only);
      const have = ['waiting', 'paid', 'capped', 'owed', 'taken'].filter((s) => d.rows.some((r) => r.status === s));
      return (
        <>
          <Columns left={<>
            <Section title="Friends brought"><Figures min={104} items={[{ label: 'Friends', value: d.rows.length }, { label: 'First order done', value: d.rows.filter((r) => ['paid', 'capped', 'owed', 'taken'].includes(r.status)).length }, { label: 'Points given', value: d.pointsGiven, sub: `worth ${worth(d.pointsGiven, rules)}` }, { label: 'Welcomes used', value: d.welcomes }]} /></Section>
            {d.accounts.length ? <Section title="Who brings friends"><View>{d.accounts.map((a, i) => <Row key={a.id} last={i === d.accounts.length - 1} title={a.name || a.phone || 'Without a name'} sub={`${a.friends} brought, ${a.paid} with points${a.waiting ? `, ${a.waiting} waiting` : ''}`} value={num(a.points)} onPress={() => open({ id: a.id })} />)}</View></Section> : null}</>}
          right={<>
            <Rules title="The rules now" onDoor={() => go('site', 'main', { panel: 'referral', stamp: Date.now() })} lines={R.on ? [`A friend gets Rs ${num(R.welcome)} off the first order.`, `The referrer gets ${points(R.reward)} when that order is done.`, `At most ${points(R.cap)} for one account in all, its own welcome counted.`] : ['Referrals are switched off on the website.']} />
          </>} />
          <Section title="Every referral">
            {d.rows.length ? <>
              {have.length > 1 ? <Chips options={[['', 'All'], ...have.map((s) => [s, STATE[s][0]])]} value={only} onChange={setOnly} /> : null}
              <More key={only} list={rows} what="older referrals">{(r, i, last) => {
                const [word, tone, why] = STATE[r.status] || [r.status, 'plain', ''];
                return <Row key={r.id} last={last} icon={I.UserPlus} title={`${r.byName} brought ${r.friendName}`} sub={[date(r.at), r.status === 'paid' ? points(r.points) : r.status === 'taken' ? r.reason : why].filter(Boolean).join('. ')} lines={3}
                  right={<View style={{ alignItems: 'flex-end', gap: S.xs }}><Pill text={word} tone={tone} />{r.status === 'paid' ? <Btn small kind="quiet" title="Take back" label={`Take back the referral of ${r.friendName}`} onPress={() => setTake(r)} testID={`take-${r.id}`} /> : null}</View>} />;
              }}</More></> : <Empty icon={I.UserPlus} title="No referrals yet" text="Every account has a code to share. The first one shows here when a friend uses it." />}
          </Section>
          <Take r={take} onClose={() => setTake(null)} />
        </>
      );
    }}</Load>
  );
}
function Take({ r, onClose }) {
  const [why, setWhy] = useState(''); const [tried, setTried] = useState(false); const [busy, setBusy] = useState(false);
  React.useEffect(() => { if (r) { setWhy(''); setTried(false); } }, [r]);
  const go = async () => {
    setTried(true); if (!why.trim()) return;
    setBusy(true); const ok = await act(() => post(`/api/admin/referrals/${r.id}/take`, { reason: why.trim() })); setBusy(false);
    if (ok) { refresh(FRIENDS, PEOPLE, LEDGER, ...(r.byPhone ? [pointsPath(r.byPhone)] : [])); onClose(); tell('Referral taken back'); }
  };
  return (
    <Sheet open={Boolean(r)} onClose={onClose} title="Take a referral back" action="Take back" onAction={go} busy={busy}>
      {r ? <>
        <Txt>{r.byName} brought {r.friendName}. {points(r.points)} go back from {r.byName}, or as many as are left. It cannot be undone, but you can give points by hand later.</Txt>
        <Field label="Reason" value={why} onChangeText={setWhy} autoFocus maxLength={200} error={tried && !why.trim() && 'Write a short reason.'} hint="Kept with the referral." testID="take-why" />
        <Chips options={WHY} value={why} onChange={setWhy} />
      </> : null}
    </Sheet>
  );
}
