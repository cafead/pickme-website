// The buttons that do not fit in a page's heading (more than three): the app's own small "More" menu, written shortly.
//   <More items={[['Extras', I.Plus, () => push('extras'), 'to-extras']]} />
import React from 'react';
import { MoreBtn } from '../../ui';

export default function More({ items, testID = 'more' }) {
  return <MoreBtn testID={testID} items={items.filter(Boolean).map(([title, icon, onPress, id]) => ({ title, icon, onPress, testID: id }))} />;
}
