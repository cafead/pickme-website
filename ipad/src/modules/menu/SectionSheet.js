// One section of the menu: its name, note, hours, hidden or not, deleting it. Also the small sheet to add one, and (on half a
// screen) the list to put the sections in order.
import React, { useState } from 'react';
import { ask, Btn, Field, Sheet, Toggle, Icons as I } from '../../ui';
import { plural } from '../../core/format';
import { edit } from './draft';
import { catOf, cats, uid } from './items';
import { Hours } from './parts';

export default function SectionSheet({ c, open, onClose, onAdded, children }) {
  const [name, setName] = useState('');
  if (open && open.fresh) {
    const add = () => { const id = uid('group'); edit((d) => { d.menu.categories = [...cats(d), { id, name: name.trim(), note: '', hidden: false, items: [] }]; }); setName(''); onAdded(id); onClose(); };
    return <Sheet open onClose={() => { setName(''); onClose(); }} title="New section" action="Add it" actionOff={!name.trim()} onAction={add}><Field label="Name of the section" value={name} onChangeText={setName} autoFocus maxLength={60} hint="It becomes a tab of the menu, for example Breakfast." onSubmitEditing={() => { if (name.trim()) add(); }} testID="section-name" /></Sheet>;
  }
  if (open && open.all) return <Sheet open onClose={onClose} title="Order of the sections">{children}</Sheet>;
  const g = open && catOf(c, open.id);
  if (!g) return <Sheet open={false} onClose={onClose} title="" />;
  const put = (x, key) => edit((d) => Object.assign(catOf(d, g.id), x), key && `${key}:${g.id}`);
  const n = (g.items || []).length;
  const drop = async () => { if (await ask(`Delete ${g.name || 'this section'}?`, n ? `The ${plural(n, 'item')} in it go too. You can undo it until you save, and after that the website's history still has them.` : 'The section is empty.', 'Delete the section')) { edit((d) => { d.menu.categories = cats(d).filter((x) => x.id !== g.id); }); onClose(); } };
  return (
    <Sheet open onClose={onClose} title="Section" keeps>
      <Field label="Name" value={g.name} onChangeText={(v) => put({ name: v }, 'gname')} error={g.name.trim() ? '' : 'Give the section a name.'} maxLength={60} testID="section-name" />
      <Field label="Note above the items (optional)" value={g.note || ''} onChangeText={(v) => put({ note: v }, 'gnote')} maxLength={200} testID="section-note" />
      <Hours from={g.timeFrom} to={g.timeTo} what="these items" onChange={(x) => put(x)} />
      <Toggle title="Hide the whole section" note="Customers do not see it; nothing is deleted" value={g.hidden === true} onChange={(v) => put({ hidden: v })} last />
      <Btn kind="bad" icon={I.Trash2} title="Delete the section" onPress={drop} style={{ alignSelf: 'flex-start' }} testID="delete-section" />
    </Sheet>
  );
}
