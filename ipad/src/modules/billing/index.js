import { Printer } from '../../ui/icons';
import { useLive } from '../../core/live';
import Billing from './Billing';
import Order from './Order';
import Pay from './Pay';
import Receipt from './Receipt';
import Till from './Till';

// The number beside "Billing": tables with an order that is not paid yet.
function useCount() { const { data } = useLive('/api/desk/tabs', 20); return (data || []).filter((t) => t.kind === 'table' && !t.paid).length; }
export default { id: 'billing', name: 'Billing', hint: 'Tables, new bills and taking payment', group: 'cafe', icon: Printer, useCount, screens: { main: Billing, till: Till, order: Order, pay: Pay, receipt: Receipt } };
