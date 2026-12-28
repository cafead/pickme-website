// The backups the server makes by itself each night, and making a file of one's own.
import React from 'react';
import { View } from 'react-native';
import { S } from '../../core/theme';
import { post } from '../../core/api';
import { refresh, useLive } from '../../core/live';
import { shareFromServer } from '../../core/out';
import { ago, dayName, plural, today } from '../../core/format';
import { act, Btn, Empty, Icons as I, Load, Row, Screen, Section, Sheet, Txt } from '../../ui';
import { AUTO, LOG, size } from './data';

export default function Backups({ back }) {
  const live = useLive(AUTO, 60);
  const now = () => act(async () => { await post(`${AUTO}/now`); await refresh(AUTO, LOG); }, 'The backup is made');
  return (
    <Screen title="Nightly backups" note="Made every night, kept for a month" back={back} live={live} testID="backups" actions={<Btn icon={I.Archive} title="Make one now" onPress={now} testID="backup-now" />}>
      <Load of={live} rows={5}>{(d) => (
        <Section title={d.files.length ? plural(d.files.length, 'backup') : 'Backups'} note={`Menu, texts, orders, bills, bookings and accounts, without the photos.${d.email ? ' On Sundays, and when you make one now, it is emailed too.' : ''}`} gap={S.xs}>
          {d.files.length ? <View>{d.files.map((f, i) => { const day = f.file.slice(5, 15); return <Row key={f.file} icon={I.Archive} title={dayName(day)} sub={[size(f.bytes), d.last && d.last.file === f.file ? `made ${ago(d.last.at)}` : '', d.last && d.last.file === f.file && d.last.emailed ? 'emailed' : ''].filter(Boolean).join(', ')} last={i === d.files.length - 1} right={<Btn small icon={I.Share} title="Share" label={`Share the backup of ${dayName(day)}`} onPress={() => act(() => shareFromServer(`${AUTO}/${f.file}`, `pick-me-${f.file}`))} />} />; })}</View>
            : <Empty icon={I.Archive} title="No backup is kept yet" text="The first one is made tonight. You can also make one now." />}
        </Section>)}</Load>
    </Screen>
  );
}

// The website alone, or everything. The file goes to Files, AirDrop, Drive or wherever she sends it.
export function MakeSheet({ open, onClose }) {
  const make = (full) => act(async () => { await shareFromServer(`/api/admin/backup${full ? '?full=1' : ''}`, `pick-me-${full ? 'full' : 'website'}-backup-${today()}.zip`); refresh(LOG); });
  return (
    <Sheet open={open} onClose={onClose} title="Make a backup file">
      <Section title="The website">
        <Txt t="body" c="soft">Menu, prices, texts, settings and all photos. Enough to bring the website back as it is today.</Txt>
        <Btn icon={I.Download} title="Make the website file" onPress={() => make(false)} style={{ alignSelf: 'flex-start' }} testID="make-light" />
      </Section>
      <Section title="Everything">
        <Txt t="body" c="soft">The website, and also orders, bills, cash, bookings, reviews, messages, customers and points.</Txt>
        <Txt t="small" c="warn">It holds customers' names and phone numbers. Keep this file to yourself.</Txt>
        <Btn icon={I.Download} title="Make the full file" onPress={() => make(true)} style={{ alignSelf: 'flex-start' }} testID="make-full" />
      </Section>
      <Txt t="small" c="soft">With many photos it can take a few minutes. Then choose where to keep it, for example Save to Files. Passwords and staff logins are never in a backup.</Txt>
    </Sheet>
  );
}
