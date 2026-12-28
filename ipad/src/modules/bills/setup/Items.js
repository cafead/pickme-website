// Things sold only at the counter (candles, party items, cigarettes): they are in Billing, never on the website.
import React, { useMemo, useState } from 'react';
import { View } from 'react-native';
import { S } from '../../../core/theme';
import { del, post, upload } from '../../../core/api';
import { refresh } from '../../../core/live';
import { blobOf, choosePhoto } from '../../../core/photo';
import { plural, rs } from '../../../core/format';
import { act, ask, Btn, Chips, Empty, Field, Pic, Row, SearchBox, Section, Sheet, toast, Txt, Icons as I } from '../../../ui';
import { SETUP } from '../data';
import { saveItems } from './draft';

const NEW = { id: '', name: '', price: '', group: '' };
export default function ItemsSetup({ setup }) {
  const [q, setQ] = useState('');
  const [on, setOn] = useState(null);
  const list = setup.items || [];
  const found = list.filter((it) => `${it.name} ${it.group}`.toLowerCase().includes(q.trim().toLowerCase()));
  const groups = useMemo(() => [...new Set(found.map((it) => it.group || 'Other'))].sort(), [found]);
  return (
    <>
      <Section title="Counter-only items" note={list.length ? `${plural(list.length, 'item')}, never on the website` : 'In Billing, never on the website'} right={<Btn icon={I.Plus} title="Add an item" onPress={() => setOn(NEW)} testID="item-add" />}>
        {list.length > 8 ? <SearchBox value={q} onChange={setQ} placeholder="Name or group" /> : null}
        {!list.length ? <Empty icon={I.Tag} title="No counter-only items yet" text="Candles, party decorations, water, cigarettes: things a guest buys here that are not on the website's menu." /> : !found.length ? <Empty icon={I.Search} title="Nothing found" text="Try fewer letters." action="Show all items" onAction={() => setQ('')} /> : groups.map((g) => {
          const rows = found.filter((it) => (it.group || 'Other') === g);
          return <View key={g} style={{ marginTop: S.xs }}><Txt t="small" c="soft" style={{ fontWeight: '600' }} accessibilityRole="header">{g}</Txt>{rows.map((it, i) => <Row key={it.id} image={it.image || ''} title={it.name} sub={it.by ? `Added by ${it.by}` : undefined} value={rs(it.price)} onPress={() => setOn(it)} last={i === rows.length - 1} testID={`item-${it.id}`} />)}</View>;
        })}
      </Section>
      <Edit it={on} groups={[...new Set(list.map((v) => v.group || 'Other'))]} onClose={() => setOn(null)} />
    </>
  );
}
function Edit({ it, groups, onClose }) {
  return <Sheet open={Boolean(it)} onClose={onClose} title={it && it.id ? 'Counter-only item' : 'Add an item'}>{it ? <Form key={it.id || 'new'} it={it} groups={groups} onClose={onClose} /> : null}</Sheet>;
}
function Form({ it, groups, onClose }) {
  const [v, setV] = useState({ name: it.name, price: String(it.price), group: it.group || '' });
  const [pic, setPic] = useState(it.image || ''); // what is shown
  const [photo, setPhoto] = useState(undefined); // undefined = left alone, null = taken off, else the new picture
  const [bad, setBad] = useState({});
  const put = (k) => (x) => { setV({ ...v, [k]: x }); setBad({ ...bad, [k]: '' }); };
  const take = (camera) => act(async () => { const p = await choosePhoto({ camera, side: 900, edit: true }); if (p) { setPhoto(p); setPic(p.uri); } return true; });
  const save = async () => {
    const price = Number(String(v.price).replace(/,/g, '')); const name = v.name.trim(); const group = v.group.trim() || 'Other';
    const miss = { name: name ? '' : 'What is it called?', price: String(v.price).trim() && price >= 0 && price <= 1e6 ? '' : 'What does one cost?' };
    if (miss.name || miss.price) { setBad(miss); return; }
    const done = await act(async () => {
      let { id } = it;
      if (!id) { const r = await post('/api/desk/items', { name, price, group }); if (r.existed) throw new Error(`${r.item.name} is already in the list, for ${rs(r.item.price)}.`); id = r.item.id; }
      else await saveItems((list) => { if (!list.some((x) => x.id === id)) throw new Error('Someone removed this item meanwhile.'); return list.map((x) => (x.id === id ? { ...x, name, price, group } : x)); });
      if (photo) await upload(`/api/desk/items/${id}/photo`, await blobOf(photo), photo.type || 'image/jpeg');
      if (photo === null && it.image) await del(`/api/desk/items/${id}/photo`);
      return true;
    }, it.id ? `${name} is saved.` : `${name} is in Billing now.`);
    refresh(SETUP); if (done) onClose();
  };
  const remove = async () => {
    if (!await ask(`Remove ${it.name}?`, 'It can no longer be put on a bill. Bills that have it stay as they are.', 'Remove it')) return;
    if (await act(() => saveItems((list) => list.filter((x) => x.id !== it.id)))) { toast(`${it.name} is removed.`); onClose(); }
  };
  return (
    <>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.lg }}>
        <Pic uri={pic} size={96} />
        <View style={{ flex: 1, gap: S.sm, alignItems: 'flex-start' }}><Btn small icon={I.Image} title="Choose a picture" onPress={() => take(false)} /><Btn small icon={I.Camera} title="Take a photo" onPress={() => take(true)} />{pic ? <Btn small kind="quiet" title="Take the picture off" onPress={() => { setPic(''); setPhoto(null); }} /> : null}</View>
      </View>
      <Field label="Name" value={v.name} onChangeText={put('name')} error={bad.name} maxLength={80} testID="item-name" />
      <Field label="Price, Rs" value={v.price} onChangeText={put('price')} error={bad.price} keyboardType="decimal-pad" testID="item-price" />
      <View style={{ gap: S.sm }}><Field label="Group" value={v.group} onChangeText={put('group')} maxLength={40} placeholder="For example Party items" testID="item-group" />{groups.length ? <Chips options={groups} value={v.group} onChange={put('group')} /> : null}</View>
      <Btn kind="main" icon={I.Check} title={it.id ? 'Save the item' : 'Add the item'} onPress={save} testID="item-save" />
      {it.id ? <Btn kind="bad" icon={I.Trash2} title="Remove the item" onPress={remove} testID="item-remove" /> : null}
    </>
  );
}
