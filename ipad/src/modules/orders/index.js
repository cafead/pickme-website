import { Receipt } from '../../ui/icons';
import Orders from './Orders';
import OrderPage from './OrderPage';
import Riders from './Riders';
import NewDelivery from './NewDelivery';
import { useOrders } from './data';

const useCount = () => (useOrders().data || []).filter((o) => o.status === 'pending').length;

export default { id: 'orders', name: 'Orders and riders', hint: 'Live orders, riders, payments to check', group: 'cafe', icon: Receipt, screens: { main: Orders, order: OrderPage, riders: Riders, delivery: NewDelivery }, useCount };
