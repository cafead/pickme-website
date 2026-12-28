import { ChartLine } from '../../ui/icons';
import Sales from './Sales';
import Items from './Items';
import Item from './ItemDetail';

export default { id: 'sales', name: 'Sales', hint: 'What sold, when and through what', group: 'money', icon: ChartLine, screens: { main: Sales, items: Items, item: Item } };
