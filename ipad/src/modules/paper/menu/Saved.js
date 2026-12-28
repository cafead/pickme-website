// The pictures of every saved paper menu (the 60 newest), for the print shop.
import React, { useState } from 'react';
import { Image, View } from 'react-native';
import { S, R, useC } from '../../../core/theme';
import { del } from '../../../core/api';
import { adLabel, dayOf, plural, time } from '../../../core/format';
import { shareFromServer } from '../../../core/out';
import { refresh, useLive } from '../../../core/live';
import { act, ask, Bone, Btn, Card, Empty, IconBtn, Load, Press, Screen, Txt, Icons as I } from '../../../ui';
import { dataUrl, useFile } from '../page/files';
import { pageHtml } from '../page/frame';
import { RATIO } from '../page/Preview';
import { printPaper } from '../page/print';
import { SAVED } from './picture';

const file = (x) => `${SAVED}/${x.id}.png`;
const small = (x) => dataUrl(`${SAVED}/${x.id}-thumb.jpg`).catch(() => dataUrl(file(x)));
const size = (b) => (b > 1e6 ? `${(b / 1e6).toFixed(1)} MB` : `${Math.round(b / 1e3)} KB`);
function One({ x }) {
  const C = useC();
  const pic = useFile(() => small(x), x.id);
  const [busy, setBusy] = useState(false);
  const day = adLabel(dayOf(x.at));
  const print = () => act(async () => { setBusy(true); try { await printPaper(pageHtml({ css: '.pic{display:block;width:100%;height:100%;object-fit:contain}', files: { pic: await dataUrl(file(x)) }, title: 'Pick Me Cafe menu' }, '<div class="sheet"><img class="pic" src="@@pic" alt=""></div>')); } finally { setBusy(false); } });
  const drop = async () => { if (await ask(`Delete the menu picture of ${day}?`, 'Only this picture goes. The paper menu itself stays.', 'Delete it')) act(async () => { await del(`${SAVED}/${x.id}`); await refresh(SAVED); }, 'Deleted'); };
  return (
    <Card pad={S.md} style={{ gap: S.sm, width: 220 }}>
      <Press label={`Share the menu of ${day}`} onPress={() => act(() => shareFromServer(file(x), `Pick Me menu ${String(x.at).slice(0, 10)}.png`))} style={{ borderRadius: R.sm, overflow: 'hidden', borderWidth: 1, borderColor: C.dark ? C.edge : C.line, backgroundColor: C.sunk, opacity: C.dark ? C.photo : 1 }}>
        {pic.data ? <Image source={{ uri: pic.data }} accessibilityLabel={`The paper menu of ${day}`} resizeMode="cover" style={{ width: '100%', aspectRatio: 1 / RATIO }} /> : <Bone h={280} r={0} />}
      </Press>
      <View><Txt t="strong">{day}, {time(x.at)}</Txt><Txt t="small" c="soft">{size(x.bytes)}, {x.w} by {x.h} dots</Txt></View>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}><IconBtn icon={I.Share} label={`Share the menu of ${day}`} onPress={() => act(() => shareFromServer(file(x), `Pick Me menu ${String(x.at).slice(0, 10)}.png`))} /><IconBtn icon={I.Printer} label={`Print the menu of ${day}`} disabled={busy} onPress={print} /><View style={{ flex: 1 }} /><IconBtn icon={I.Trash2} label={`Delete the menu of ${day}`} onPress={drop} /></View>
    </Card>
  );
}
export default function Saved({ back }) {
  const live = useLive(SAVED, 60);
  const [n, setN] = useState(12);
  const list = live.data || [];
  return (
    <Screen title="Saved menus" note={live.data ? `${plural(list.length, 'picture')}. A new one is kept each time you save; the 60 newest stay.` : undefined} back={back} live={live}>
      <Load of={live} rows={4}>
        {() => (<>{list.length ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.lg }}>{list.slice(0, n).map((x) => <One key={x.id} x={x} />)}</View> : <Empty icon={I.Image} title="No saved menus yet" text="Each time you save the print menu, a picture ready for the print shop is kept here." action="Open the print menu" onAction={back} />}
        {list.length > n ? <Btn title="Show more" onPress={() => setN(n + 12)} style={{ alignSelf: 'center' }} /> : null}</>)}
      </Load>
    </Screen>
  );
}
