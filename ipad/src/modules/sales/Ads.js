// Who came through the two Facebook ads: the website's page (/welcome) and the app's link (/app). Numbers only, no names.
import React, { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { S, useC } from '../../core/theme';
import { useLive } from '../../core/live';
import { adLabel, num, plural, weekday } from '../../core/format';
import { Btn, Empty, Grid, Load, Section, Txt, Icons as I } from '../../ui';
import { Figure } from './pieces';

const TAPS = ['cake', 'item', 'menu', 'call', 'whatsapp', 'map', 'app'];
const COLS = [['Ad page', (r) => r.welcome.view], ['Taps', (r) => TAPS.reduce((n, k) => n + (r.welcome[k] || 0), 0)], ['Orders', (r) => r.welcome.order], ['Android', (r) => r.app.android], ['iPhone', (r) => r.app.ios]];

export function Ads({ from, to }) {
  const C = useC(); const [all, setAll] = useState(false); const live = useLive(`/api/admin/visits?from=${from}&to=${to}`, 300);
  return (
    <Section title="Facebook ads" note="Visits and taps from the two ad links. Android and iPhone are the app's ad.">
      <Load of={live} rows={2} empty={(d) => (d.rows.length ? null : <Empty icon={I.Megaphone} title="Nobody came through the ads" text="Visits to pickmecafe.com.np/welcome and /app in these days show here." />)}>
        {(d) => {
          const sum = (part, ...keys) => d.rows.reduce((n, r) => n + keys.reduce((m, k) => m + (Number(r[part][k]) || 0), 0), 0); const views = sum('welcome', 'view'); const orders = sum('welcome', 'order');
          return (
            <View style={{ gap: S.lg }}>
              <Grid min={130} gap={S.md}>
                <Figure label="Visits to the ad page" value={num(views)} />
                <Figure label="Went on to the menu" value={num(sum('welcome', 'cake', 'item', 'menu'))} note="or to a cake" />
                <Figure label="Contacted the cafe" value={num(sum('welcome', 'call', 'whatsapp', 'map'))} note="call, WhatsApp, directions" />
                <Figure label="Ordered" value={num(orders)} note={views ? `${Math.round((orders / views) * 1000) / 10} of 100 visits` : ''} />
                <Figure label="Sent to the app stores" value={num(sum('app', 'android', 'ios'))} note={`${num(sum('app', 'android'))} Google Play, ${num(sum('app', 'ios'))} App Store`} />
              </Grid>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ flexGrow: 1 }}>
                <View style={{ flexGrow: 1, minWidth: 360 }}>
                  <Cells first="Day" cells={COLS.map(([n]) => n)} head />
                  {(all ? d.rows : d.rows.slice(0, 7)).map((r) => <View key={r.day} style={{ borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.line }}><Cells first={`${weekday(r.day).slice(0, 3)}, ${adLabel(r.day)}`} cells={COLS.map(([, f]) => num(f(r)))} /></View>)}
                </View>
              </ScrollView>
              {d.rows.length > 7 ? <Btn kind="quiet" title={all ? 'Show only the last 7' : `Show all ${plural(d.rows.length, 'day')}`} onPress={() => setAll(!all)} style={{ alignSelf: 'flex-start' }} /> : null}
            </View>
          );
        }}
      </Load>
    </Section>
  );
}
const Cells = ({ first, cells, head }) => <View accessible style={{ flexDirection: 'row', minHeight: 36, alignItems: 'center' }}><Txt t="small" c={head ? 'faint' : 'ink'} style={{ flex: 1.4 }}>{first}</Txt>{cells.map((v, i) => <Txt key={COLS[i][0]} t="small" c={head ? 'faint' : 'ink'} style={{ flex: 1, textAlign: 'right', fontVariant: ['tabular-nums'] }}>{v}</Txt>)}</View>;
