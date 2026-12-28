// Which thing in the cafe's supplies (or which ingredient of the dishes) a line on a bill is.
import React, { useState } from 'react';
import { View } from 'react-native';
import { Btn, Empty, Row, SearchBox, Section, Sheet, Icons as I } from '../../ui';

// list: [{ id, name, unit, group }]. none: words for "none of these".
export default function Pick({ open, title, list, value, onPick, onClose, start = '', none }) {
  return <Sheet open={open} title={title} onClose={onClose}><Body list={list} value={value} start={start} none={none} onPick={(x) => { onPick(x); onClose(); }} /></Sheet>;
}
function Body({ list, value, onPick, start, none }) {
  const words = (t) => t.toLowerCase().split(/\s+/).filter((w) => w.length > 2);
  const near = list.filter((x) => words(start).some((w) => x.name.toLowerCase().includes(w))); // likely ones first
  const [q, setQ] = useState(''); const find = q.trim().toLowerCase(); const hits = find ? list.filter((x) => `${x.name} ${x.group || ''}`.toLowerCase().includes(find)) : list;
  const groups = [...new Set(hits.map((x) => x.group || 'All'))];
  const rows = (l) => <View>{l.map((x, i) => <Row key={x.id} title={x.name} sub={x.unit} onPress={() => onPick(x)} right={x.id === value ? <I.Check size={18} /> : null} last={i === l.length - 1} testID={`pick-${x.name}`} />)}</View>;
  return (
    <>
      <SearchBox value={q} onChange={setQ} placeholder="Search" />
      {none ? <Btn title={none} onPress={() => onPick(null)} testID="pick-none" /> : null}
      {!find && near.length ? <Section title="Is it one of these?">{rows(near)}</Section> : null}
      {hits.length ? groups.map((g) => <Section key={g} title={g}>{rows(hits.filter((x) => (x.group || 'All') === g))}</Section>) : <Empty icon={I.Search} title="Nothing with this name" text="A new thing is added in Stock and supplies." />}
    </>
  );
}
