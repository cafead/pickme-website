// The change from one shot to the next: a still of every kind made with this reel's own two shots; a tap plays it on the
// picture itself.
import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { R, S, useC } from '../../core/theme';
import { Bones, Btn, Press, Txt, toast } from '../../ui';
import { Slider } from './Slider';
import { Thumb } from './Thumb';
import { call, tap } from './link';

export function Join({ i, onClose }) {
  const C = useC();
  const [d, setD] = useState(null);
  const [w, setW] = useState(0);
  useEffect(() => { let on = true; setD(null); call('joins', i).then((v) => on && setD(v)).catch((e) => toast(e.message, 'bad')); return () => { on = false; }; }, [i]);
  const cols = Math.max(3, Math.floor((w + S.sm) / (76 + S.sm))), each = Math.floor((w - S.sm * (cols - 1)) / cols);
  return (
    <View style={{ gap: S.md }} onLayout={(e) => setW(Math.floor(e.nativeEvent.layout.width))}>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}><Txt t="strong" style={{ flex: 1 }}>Change into shot {i + 1}</Txt><Btn small kind="quiet" title="Done" onPress={onClose} /></View>
      {!d || !w ? <Bones rows={3} /> : (
        <>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.sm }}>
            {d.list.map((x) => <Press key={x.v} label={`${x.name}. See it`} state={{ selected: d.now === x.v }} onPress={() => { setD({ ...d, now: x.v }); tap('join', i, { trans: x.v, show: true }); }} style={{ width: each, gap: 4 }}><View style={{ borderWidth: 2, borderColor: d.now === x.v ? C.gold : 'transparent', borderRadius: R.sm + 2 }}><Thumb uri={x.pic} style={{ width: '100%', aspectRatio: 0.75 }} /></View><Txt t="tiny" c={d.now === x.v ? 'goldText' : 'soft'} center numberOfLines={1}>{x.name}</Txt></Press>)}
          </View>
          {d.now !== 'cut' ? <Slider label="How long it takes" value={d.dur} min={0.2} max={Math.max(0.3, d.max)} step={0.1} unit=" s" onMove={(v) => tap('join', i, { dur: v })} onDone={() => tap('join', i, { show: true })} /> : null}
          <Btn title="Use for every change" onPress={() => { tap('join', i, { all: true }); toast('Every change in this reel is now the same.'); }} />
        </>
      )}
    </View>
  );
}
