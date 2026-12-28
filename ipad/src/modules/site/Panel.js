// One panel, or one entry inside it (a card, an event, a slide), drawn from its definition.
import React from 'react';
import { View } from 'react-native';
import { BASE } from '../../core/api';
import { openUrl } from '../../core/out';
import { S } from '../../core/theme';
import { act, ask, Btn, Empty, IconBtn, Rise, Txt, Icons as I } from '../../ui';
import { changedAt, edit, now } from './draft';
import Fields from './fields';
import { fieldsOf } from './f';
import { moveIn, titleOf } from './List';
import { getAt, join } from './path';
import { panelOf, PANELS } from './panels';

// at = the way into the panel's lists: [{ k: 'events.items', s: '@christmas' }, { k: 'photos', s: '0' }]
export function resolve(id, at, c) {
  let def = panelOf(id); let path = ''; let list = ''; const trail = [def.name];
  for (const { k, s } of at) {
    const f = fieldsOf(def).find((x) => x.k === k);
    list = join(path, k); path = join(list, s);
    const item = getAt(c, path);
    if (!f || item === undefined || item === null) return null;
    def = f; trail.push(titleOf(f, item, c));
  }
  return { def, path, list, trail, title: trail[trail.length - 1] };
}
// The name on the screen of a box the merge names by its keys: ['school', 'faq', { x: the entry }, 'a'].
export function nameAt(way) {
  const seek = (def, at) => {
    const cut = at.findIndex((s) => typeof s === 'object'); const keys = (cut < 0 ? at : at.slice(0, cut)).join('.');
    const f = fieldsOf(def).find((x) => x.k && (x.k === keys || x.to === keys || (cut < 0 && keys.startsWith(`${x.k}.`))));
    return !f ? '' : cut < 0 ? f.l || def.name || '' : seek(f, at.slice(cut + 1));
  };
  for (const p of PANELS) { const l = seek(p, way); if (l) return l.charAt(0).toLowerCase() + l.slice(1); }
  return '';
}
const touched = (f) => (f.type === 'part' ? changedAt(`sections.@${f.id}`) : Boolean(f.k) && (changedAt(f.k) || Boolean(f.to && changedAt(f.to))));
export const changedPanels = () => PANELS.filter((p) => fieldsOf(p).some(touched) || (p.keys || []).some(changedAt));
export const seeSite = (path = '/') => act(() => openUrl(BASE + path));

export default function Panel({ id, at, focus, c, open, moved, up, heading = true }) {
  const p = panelOf(id);
  const here = resolve(id, at, c);
  if (!here) return <Empty title="This is not on the website any more" text="It was deleted on another device, or by your last step back." action={`Back to ${p.name}`} onAction={() => open(id, [])} />;
  const { def, path, list, trail, title } = here;
  const Top = def.top;
  const deep = at.length > 0;
  const items = deep ? getAt(c, list) : [];
  const i = deep ? items.indexOf(getAt(c, path)) : 0;
  const remove = async () => {
    if (!(await ask(`Delete "${title}"?`, `${def.gone || 'It leaves the website when you save.'} Undo brings it back until then.`, 'Delete'))) return;
    up();
    edit(list, now(list).filter((x, n) => n !== i));
  };
  // An entry without an id is found by its place, so its page follows it when it moves.
  const shift = (to) => { moveIn(list, i, to); if (!at[at.length - 1].s.startsWith('@')) moved([...at.slice(0, -1), { ...at[at.length - 1], s: String(to) }]); };
  return (
    <View style={{ gap: S.lg }} key={`${id}/${path}`}>
      {heading || deep ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.sm }}>
          {deep && heading ? <IconBtn icon={I.ChevronLeft} size={24} label={`Back to ${trail[trail.length - 2]}`} onPress={up} testID="up" style={{ marginLeft: -S.md }} /> : null}
          <View style={{ flex: 1 }}>{deep ? <Txt t="small" c="faint" numberOfLines={1}>{trail.slice(0, -1).join(' › ')}</Txt> : null}{heading ? <Txt t="head" accessibilityRole="header" numberOfLines={2} style={{ fontSize: 20, lineHeight: 26 }}>{title}</Txt> : null}</View>
          {heading && p.see !== false ? <Btn small kind="quiet" icon={I.ExternalLink} title="See it" label={`See ${p.name} on the website`} onPress={() => seeSite(p.see)} /> : null}
        </View>
      ) : null}
      {!deep && def.note ? <Txt t="small" c="soft">{def.note}</Txt> : null}
      {Top ? <Rise><Top c={c} item={deep ? getAt(c, path) : c} at={path} open={open} /></Rise> : null}
      <Fields def={def} at={path} c={c} open={(steps, other) => open(other || id, other ? steps : [...at, ...steps])} focus={focus} />
      {deep && !def.fixed ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.sm }}>
          {items.length > 1 ? <><Btn small icon={I.ArrowUp} title="Move up" disabled={i <= 0} onPress={() => shift(i - 1)} /><Btn small icon={I.ArrowDown} title="Move down" disabled={i >= items.length - 1} onPress={() => shift(i + 1)} /></> : null}
          <View style={{ flex: 1 }} />
          <Btn small kind="bad" icon={I.Trash2} title="Delete" label={`Delete ${title}`} onPress={remove} testID="delete-entry" />
        </View>
      ) : null}
    </View>
  );
}
