import React, { useState } from 'react';
import { View, useWindowDimensions } from 'react-native';
import { S, R } from '../../core/theme';
import { del } from '../../core/api';
import { change, refresh } from '../../core/live';
import { ago, dayName, dayOf } from '../../core/format';
import { useNav } from '../../nav/context';
import { Btn, Card, Columns, Empty, IconBtn, Icons, Line, Load, Pill, Press, Screen, Section, Txt, act, ask } from '../../ui';
import { BACKGROUND, QUALITY, SEASON, SHAPE, STYLE, WHAT, nameOf, ratioOf, titleOf } from './choices';
import { PATH, make, share, useFor, usePictures } from './data';
import Shot from './Shot';
import Viewer from './Viewer';

// One picture: big, and what can be done with it.
export default function Picture({ params, back }) {
  const live = usePictures();
  const { go } = useNav();
  const { height } = useWindowDimensions();
  const [id, setId] = useState(params.id);
  const [big, setBig] = useState(false);
  const rows = (live.data && live.data.rows) || [];
  const at = rows.findIndex((r) => r.id === id);
  const r = rows[at];
  const step = (n) => { const next = rows[at + n]; if (next) setId(next.id); };

  if (!r) return <Screen title="Picture" back={back} live={live}><Load of={live}>{() => <Empty icon={Icons.Image} title="This picture was deleted" action="Back to the pictures" onAction={back} />}</Load></Screen>;
  const use = (part, extra) => act(async () => { const photo = await useFor(r.id, part); go(part, 'main', { photo, at: Date.now(), ...extra }); });
  const onMenu = async () => {
    if (await ask('Is it close to your real dish?', 'Guests expect to get what the picture shows, and this one was made by a computer. A photo of your own plate is always better. Use this one only until you have it.', 'Use it on the menu', { bad: false, no: 'Not now' })) await use('menu', { name: titleOf(r) });
  };
  const again = () => act(async () => { await make({ ...r.choices, words: r.words, quality: r.quality, start: r.start, many: 1 }); back(); }, 'Another one is being made');
  const drop = async () => {
    if (!(await ask('Delete this picture?', 'It cannot be brought back. Where you already used it, it stays.', 'Delete the picture'))) return;
    const next = rows[at + 1] || rows[at - 1];
    const gone = await act(() => del(`${PATH}/pictures/${r.id}`), 'Picture deleted');
    if (!gone) return;
    change(PATH, (d) => ({ ...d, rows: d.rows.filter((q) => q.id !== r.id) })); refresh(PATH);
    if (next) setId(next.id); else back();
  };
  const c = r.choices;
  const ratio = ratioOf(r);
  const most = Math.max(320, height - 190); // the whole picture is seen without scrolling
  const pills = [nameOf(WHAT, c.what), nameOf(STYLE, c.style), nameOf(BACKGROUND, c.background), nameOf(SEASON, c.season), nameOf(SHAPE, c.shape), nameOf(QUALITY, r.quality)].filter(Boolean);
  const made = Date.now() - Date.parse(r.at) < 864e5 ? ago(r.at) : dayName(dayOf(r.at));
  return (
    <Screen title="Picture" note={`Made ${made}`} back={back} live={live} actions={<><IconBtn icon={Icons.ChevronLeft} label="Newer picture" disabled={at < 1} onPress={() => step(-1)} /><IconBtn icon={Icons.ChevronRight} label="Older picture" disabled={at >= rows.length - 1} onPress={() => step(1)} /></>}>
      <Columns at={640} share={1.5} left={(
        <Card pad={S.sm} style={{ alignItems: 'center' }}>
          <Press still label="Open the picture large" onPress={() => setBig(true)} testID="photo-big" style={{ width: '100%', maxWidth: most * ratio }}><Shot url={r.url} ratio={ratio} style={{ borderRadius: R.md }} label={titleOf(r)} /></Press>
        </Card>
      )} right={(
        <>
          <Section title="Use it" gap={S.sm}>
            <Btn kind="main" icon={Icons.Palette} title="Use it in a design" onPress={() => use('studio')} testID="photo-studio" />
            <Btn icon={Icons.Utensils} title="Use it on the menu" onPress={onMenu} testID="photo-menu" />
            <Btn icon={Icons.Send} title="Share or save" onPress={() => act(() => share(r))} testID="photo-share" />
          </Section>
          <Section gap={S.md}>
            <Txt t="body">{titleOf(r)}</Txt>
            {r.text ? <Txt t="small" c="soft">In English: {r.text}</Txt> : null}
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.xs + 2 }}>{pills.map((p) => <Pill key={p} text={p} />)}</View>
            {r.startUrl ? <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.md }}><Shot url={r.startUrl} style={{ width: 52, height: 52, borderRadius: R.sm }} /><Txt t="small" c="soft" style={{ flex: 1 }}>Started from this photo</Txt></View> : null}
            <Line />
            <Btn icon={Icons.RefreshCw} title="Make another like it" disabled={!live.data.on} onPress={again} testID="photo-again" />
            <Btn icon={Icons.Pencil} title="Change something in it" onPress={() => go('photos', 'main', { change: r.id, startUrl: r.small, shape: c.shape, at: Date.now() })} testID="photo-change" />
            <Btn kind="bad" icon={Icons.Trash2} title="Delete the picture" onPress={drop} testID="photo-delete" />
          </Section>
        </>
      )} />
      <Viewer open={big} onClose={() => setBig(false)} rows={rows} at={at} onStep={step} />
    </Screen>
  );
}
