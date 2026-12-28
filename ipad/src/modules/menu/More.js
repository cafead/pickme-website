// The buttons that do not fit in a page's heading (more than three): one "More" button that opens them as a list.
//   <More items={[['Extras', I.Plus, () => push('extras'), 'to-extras', 'What guests can add']]} />
import React, { useState } from 'react';
import { View } from 'react-native';
import { Btn, Row, Sheet, Icons as I } from '../../ui';

export default function More({ items, title = 'More', testID = 'more', busy }) {
  const [open, setOpen] = useState(false);
  const list = items.filter(Boolean);
  if (!list.length) return null;
  return (
    <>
      <Btn icon={I.Ellipsis} title={title} busy={busy} onPress={() => setOpen(true)} testID={testID} />
      <Sheet open={open} onClose={() => setOpen(false)} title={title}>
        <View>{list.map(([name, icon, run, id, note], i) => <Row key={name} icon={icon} title={name} sub={note} onPress={() => { setOpen(false); run(); }} last={i === list.length - 1} testID={id} />)}</View>
      </Sheet>
    </>
  );
}
