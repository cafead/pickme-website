// Saved delivery addresses, each with a short name and, if wanted, a pin on the map.
import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { Btn, Card, Chips, Empty, Field, IconBtn, Icons as I, Row, Txt, act, ask } from '../../ui';
import { S } from '../../core/theme';
import { newId } from '../../core/format';
import { addressesOf, saveAddresses, set, useShop } from './store';
import { Page } from './Stage';
import { Block } from './parts';

export default function Addresses({ push, back }) {
  const s = useShop();
  const list = addressesOf(s);
  const [edit, setEdit] = useState(null);
  useEffect(() => { if (s.picked && s.picked.for === 'address') { const { pin } = s.picked; setEdit((e) => (e ? { ...e, lat: pin.lat, lng: pin.lng } : e)); set({ picked: null }); } }, [s.picked]);
  const save = () => act(async () => { const a = { ...edit, label: edit.label.trim(), text: edit.text.trim() }; await saveAddresses(list.some((x) => x.id === a.id) ? list.map((x) => (x.id === a.id ? a : x)) : [...list, a]); setEdit(null); }, 'Address saved');
  const drop = async (a) => { if (await ask('Delete this address?', a.text, 'Delete')) act(() => saveAddresses(list.filter((x) => x.id !== a.id)), 'Address deleted'); };
  const add = () => setEdit({ id: newId('a').slice(0, 20), label: list.length ? '' : 'Home', text: '' });
  return (
    <Page title="Delivery addresses" back={back} push={push}>
      {edit ? (
        <Card style={{ gap: S.lg }}>
          <Block label="Name"><Chips options={['Home', 'Office', 'Other']} value={edit.label} onChange={(label) => setEdit({ ...edit, label })} /></Block>
          <Field label="Or your own name for it" value={edit.label} onChangeText={(label) => setEdit({ ...edit, label })} maxLength={40} />
          <Field label="Address and landmark" value={edit.text} onChangeText={(text) => setEdit({ ...edit, text })} multiline maxLength={300} placeholder="Tole, landmark, ward" testID="addr-text" />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.sm, alignItems: 'center' }}>
            <Btn icon={I.MapPin} title={edit.lat ? 'Move the pin' : 'Pin it on the map'} onPress={() => push('map', { for: 'address', ...(edit.lat ? { lat: edit.lat, lng: edit.lng } : {}) })} testID="addr-pin" />
            {edit.lat ? <><Txt t="small" c="ok">Pinned on the map</Txt><Btn small kind="quiet" title="Take it off" onPress={() => setEdit({ id: edit.id, label: edit.label, text: edit.text })} /></> : null}
          </View>
          <View style={{ flexDirection: 'row', gap: S.sm }}><Btn title="Cancel" onPress={() => setEdit(null)} /><Btn kind="main" title="Save the address" disabled={!edit.text.trim()} onPress={save} testID="addr-save" /></View>
        </Card>
      ) : (
        <>
          {list.length ? <Card>{list.map((a, n) => <Row key={a.id} icon={I.MapPin} title={a.label || `Address ${n + 1}`} sub={`${a.text}${a.lat ? '\nPinned on the map' : ''}`} last={n === list.length - 1} right={<View style={{ flexDirection: 'row' }}><IconBtn icon={I.Pencil} label={`Change ${a.label || 'this address'}`} onPress={() => setEdit(a)} /><IconBtn icon={I.Trash2} label={`Delete ${a.label || 'this address'}`} onPress={() => drop(a)} /></View>} />)}</Card>
            : <Empty icon={I.MapPin} title="No saved addresses yet" text="Save home or the office once and choose it at checkout with one tap." action="Add an address" onAction={add} />}
          {list.length && list.length < 10 ? <Btn icon={I.Plus} title="Add an address" onPress={add} testID="addr-add" /> : null}
        </>
      )}
    </Page>
  );
}
