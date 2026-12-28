// Everything on the design, the top one first. Tap to choose; hide, lock, or move one step up or down.
import React from 'react';
import { View } from 'react-native';
import { R, S, useC } from '../../core/theme';
import { Btn, Empty, IconBtn, Press, Txt, Icons as I } from '../../ui';
import { tap } from './link';

const ICON = { image: I.Image, text: I.Type, qr: I.QrCode, glass: I.Sparkles, logo: I.Star, icon: I.Heart, line: I.Minus };
function One({ l, on, alone, inside }) {
  const C = useC();
  const Icon = ICON[l.type] || I.Box;
  return (
    <View style={{ marginLeft: inside ? S.md : 0, borderRadius: R.md, backgroundColor: on ? C.goldSoft : 'transparent' }}>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <Press still onPress={() => tap('select', l.id)} label={`${l.name}${l.hidden ? ', hidden' : ''}${l.locked ? ', locked' : ''}`} state={{ selected: on }} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: S.sm, minHeight: 48, paddingLeft: S.sm }}>
          <Icon size={18} color={on ? C.goldText : C.faint} /><View style={{ flex: 1 }}><Txt t="small" c={l.hidden ? 'faint' : 'ink'} numberOfLines={1} style={{ fontWeight: '600' }}>{l.name}</Txt>{l.when ? <Txt t="tiny" c="faint" numberOfLines={1}>{l.when}</Txt> : null}</View>
        </Press>
        <IconBtn size={17} icon={l.locked ? I.Lock : I.Pin} label={l.locked ? `Unlock ${l.name}` : `Lock ${l.name} in its place`} on={l.locked} onPress={() => tap('lock', l.id)} style={{ width: 40 }} />
        <IconBtn size={17} icon={l.hidden ? I.EyeOff : I.Eye} label={l.hidden ? `Show ${l.name}` : `Hide ${l.name}`} onPress={() => tap('hide', [l.id])} style={{ width: 40 }} />
      </View>
      {on && alone ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', paddingBottom: S.xs }}>
          <IconBtn size={18} icon={I.ArrowUp} label="One step up" onPress={() => tap('order', l.id, 'up')} /><IconBtn size={18} icon={I.ArrowDown} label="One step down" onPress={() => tap('order', l.id, 'down')} />
          <IconBtn size={18} icon={I.Copy} label="Make a copy" onPress={() => tap('copyItem', l.id)} /><IconBtn size={18} icon={I.Trash2} color={C.bad} label={`Delete ${l.name}`} onPress={() => tap('remove', l.id)} />
        </View>
      ) : null}
    </View>
  );
}
export function Layers({ state }) {
  const C = useC();
  const out = [], done = new Set();
  const alone = state.sels.length < 2; // several chosen: what can be done with all of them is in Settings
  const chosen = (l) => state.sel === l.id || state.sels.includes(l.id);
  state.layers.forEach((l) => {
    const block = l.group === 'frame' ? 'frame' : l.gid;
    if (!block) { out.push(<One key={l.id} l={l} on={chosen(l)} alone={alone} />); return; }
    if (done.has(block)) return;
    done.add(block);
    const all = state.layers.filter((x) => (block === 'frame' ? x.group === 'frame' : x.gid === block)), gone = all.every((x) => x.hidden);
    out.push(
      <View key={block} style={{ gap: S.xxs }}>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <Press still onPress={() => tap('block', block)} label={`${block === 'frame' ? 'Frame' : 'Block'}, ${all.length} items`} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: S.sm, minHeight: 48, paddingLeft: S.sm }}><I.Layers size={18} color={C.faint} /><Txt t="small" style={{ fontWeight: '600' }}>{block === 'frame' ? 'Frame around the reel' : 'Block'}</Txt><Txt t="tiny" c="faint">{all.length} items</Txt></Press>
          {block === 'frame' ? <Btn small kind="bad" title="Remove" onPress={() => { tap('unframe'); }} /> : <IconBtn size={17} icon={gone ? I.EyeOff : I.Eye} label={gone ? 'Show the block' : 'Hide the block'} onPress={() => tap('hide', all.map((x) => x.id))} style={{ width: 40 }} />}
        </View>
        {block === 'frame' ? null : all.map((x) => <One key={x.id} l={x} on={chosen(x)} alone={alone} inside />)}
      </View>,
    );
  });
  if (!out.length) return <Empty icon={I.Layers} title="Nothing on the page yet" text="Add a photo, words or a shape." />;
  return <View style={{ gap: S.xxs }}>{out}</View>;
}
