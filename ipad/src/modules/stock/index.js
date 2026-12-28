import { Package } from '../../ui/icons';
import Stock from './Stock';
import Item from './Item';
import Count from './Count';
import Shopping from './Shopping';
import { shopping, useSupplies } from './data';

export default { id: 'stock', name: 'Stock and shopping', hint: 'What is left, sold out and to buy', group: 'money', icon: Package, screens: { main: Stock, item: Item, count: Count, shopping: Shopping }, useCount: () => shopping(useSupplies(120).data).all.length };
