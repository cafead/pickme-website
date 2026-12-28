import { Users } from '../../ui/icons';
import Customers from './Customers';
import CustomerPage from './Person';

// go('customers', 'customer', { id }) or { phone } opens one customer from anywhere (an order, a bill, a chat).
export default { id: 'customers', name: 'Customers and points', hint: 'Accounts, points, birthdays and referrals', group: 'web', icon: Users, screens: { main: Customers, customer: CustomerPage } };
