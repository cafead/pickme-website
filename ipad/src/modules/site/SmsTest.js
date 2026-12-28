// Is SMS on, how many were sent, the last ones, and a test to a phone.
import React, { useState } from 'react';
import { View } from 'react-native';
import { post } from '../../core/api';
import { ago } from '../../core/format';
import { refresh, useLive } from '../../core/live';
import { S } from '../../core/theme';
import { act, Btn, Field, Level, Load, Pill, Row, Txt } from '../../ui';

export default function SmsTest() {
  const live = useLive('/api/admin/sms', 60);
  const [phone, setPhone] = useState('');
  const good = /^(\+?977)?9[678]\d{8}$/.test(phone.replace(/[\s-]/g, ''));
  const send = () => act(async () => { await post('/api/admin/sms/test', { phone }); refresh('/api/admin/sms'); }, 'Test SMS sent');
  return (
    <Load of={live} rows={3}>
      {(d) => (
        <View style={{ gap: S.lg }}>
          <View style={{ gap: S.sm }}>
            <Pill text={d.on ? (d.test ? 'On, in test mode' : 'SMS is on') : 'SMS is off'} tone={d.on ? 'ok' : 'plain'} />
            <Txt t="small" c="soft">{d.on ? `Sent today: ${d.sentToday} of ${d.dailyMax}.` : 'The Sparrow SMS details are not set up on the server yet.'}</Txt>
            {d.month ? <Level value={d.month.used / d.month.max} tone={d.month.used >= d.month.max * 0.8 ? 'warn' : 'gold'} /> : null}
            {d.month ? <Txt t="small" c="faint">{d.month.used} of {d.month.max} SMS used this month. Sign-in codes come first. SMS about orders stop at {d.month.orders}. It starts again on the 1st.</Txt> : null}
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end', gap: S.md }}>
            <Field label="Phone for the test" value={phone} onChangeText={setPhone} keyboardType="phone-pad" placeholder="98XXXXXXXX" maxLength={15} style={{ width: 220 }} />
            <Btn title="Send a test SMS" onPress={send} disabled={!good || !d.on} testID="sms-send" />
          </View>
          <View>
            <Txt t="strong">Last messages</Txt>
            {d.log.length ? d.log.map((l, i) => <Row key={`${l.at}${i}`} title={[l.order, l.ev].filter(Boolean).join(' · ') || 'Test'} sub={l.ok ? `Sent to ${l.to}` : `Not sent: ${l.error}`} right={<Txt t="small" c={l.ok ? 'faint' : 'bad'}>{ago(l.at)}</Txt>} last={i === d.log.length - 1} />) : <Txt t="small" c="faint">None since the server last started.</Txt>}
          </View>
        </View>
      )}
    </Load>
  );
}
