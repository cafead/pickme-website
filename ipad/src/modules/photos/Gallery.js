import React, { useState } from 'react';
import { View } from 'react-native';
import { S, R, useC } from '../../core/theme';
import { Bone, Btn, Empty, IconBtn, Icons, Press, SearchBox, Section, Txt } from '../../ui';
import { BACKGROUND, SEASON, STYLE, WHAT, nameOf, ratioOf, titleOf } from './choices';
import Shot from './Shot';

const STEP = 24;
const wordsOf = (r) => [r.words, r.text, nameOf(WHAT, r.choices.what), nameOf(STYLE, r.choices.style), nameOf(BACKGROUND, r.choices.background), nameOf(SEASON, r.choices.season)].join(' ').toLowerCase();

// Pictures of different shapes side by side: each goes into the column that is shortest so far.
function columns(items, n) {
  const cols = Array.from({ length: n }, () => ({ h: 0, list: [] }));
  for (const it of items) { const c = cols.reduce((a, b) => (b.h < a.h - 0.01 ? b : a)); c.list.push(it); c.h += 1 / ratioOf(it); }
  return cols;
}
function Fault({ job, onClose }) {
  const C = useC();
  return <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.sm, backgroundColor: C.warnSoft, borderRadius: R.md, paddingLeft: S.md }}><Icons.TriangleAlert size={18} color={C.warn} /><Txt t="small" c="warn" style={{ flex: 1, paddingVertical: S.sm }}>{job.done ? `${job.done} of ${job.many} made. ` : ''}{job.error}</Txt><IconBtn icon={Icons.X} size={18} color={C.warn} label="Close this message" onPress={onClose} /></View>;
}

export default function Gallery({ d, open }) {
  const [w, setW] = useState(0);
  const [find, setFind] = useState('');
  const [show, setShow] = useState(STEP);
  const [read, setRead] = useState([]);
  const words = find.toLowerCase().split(/\s+/).filter(Boolean);
  const rows = d.rows.filter((r) => words.every((q) => wordsOf(r).includes(q)));
  const waiting = d.jobs.filter((j) => !j.ended).flatMap((j) => Array.from({ length: Math.max(0, j.many - j.done - j.failed) }, (_, i) => ({ id: `${j.id}${i}`, waiting: true, shape: j.shape })));
  const faults = d.jobs.filter((j) => j.ended && j.failed && j.error && !read.includes(j.id));
  const n = Math.max(2, Math.floor((w + S.md) / (190 + S.md)));
  return (
    <Section title="Your pictures" note={d.rows.length ? `${d.rows.length} kept, only you can see them` : undefined}>
      <View onLayout={(e) => setW(e.nativeEvent.layout.width)} style={{ gap: S.md }}>
        {d.rows.length > 8 ? <SearchBox value={find} onChange={setFind} placeholder="Search your pictures" /> : null}
        {faults.map((j) => <Fault key={j.id} job={j} onClose={() => setRead([...read, j.id])} />)}
        {waiting.length ? <Txt t="small" c="soft" accessibilityLiveRegion="polite">Being made. You can go on working elsewhere.</Txt> : null}
        {!rows.length && !waiting.length ? (find ? <Empty icon={Icons.Search} title="No picture with these words" action="Show all pictures" onAction={() => setFind('')} /> : <Empty icon={Icons.Image} title="Your pictures will be here" text="Write a few words, or start from a photo of your own cake, and press the gold button." />) : null}
        {w ? (
          <View style={{ flexDirection: 'row', gap: S.md }}>
            {columns([...(find ? [] : waiting), ...rows.slice(0, show)], n).map((c, i) => (
              <View key={i} style={{ flex: 1, gap: S.md }}>
                {c.list.map((r) => (r.waiting
                  ? <View key={r.id} style={{ aspectRatio: ratioOf(r) }}><Bone h="100%" r={R.md} /></View>
                  : <Press key={r.id} label={`Picture: ${titleOf(r)}`} testID="photo-tile" onPress={() => open(r.id)}><Shot url={r.small} ratio={ratioOf(r)} style={{ borderRadius: R.md }} /></Press>))}
              </View>
            ))}
          </View>
        ) : null}
        {rows.length > show ? <Btn title="Show more pictures" onPress={() => setShow(show + STEP * 2)} /> : null}
      </View>
    </Section>
  );
}
