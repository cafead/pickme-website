import { ScanLine } from '../../ui/icons';
import { useLive } from '../../core/live';
import Main from './Main';
import Bill from './Bill';
import { SupplierPage } from './Supplier';
import { ThingPage } from './Prices';
import { P } from './data';

// Bills waiting to be checked, and bills that should have been paid by now.
function useCount() { const { data } = useLive(`${P}/count`, 90); return data ? (data.drafts || 0) + (data.late || 0) : 0; }

export default { id: 'supplierbills', name: 'Supplier bills', short: 'Suppliers', hint: 'Photograph a bill, see price changes', group: 'money', icon: ScanLine, screens: { main: Main, bill: Bill, supplier: SupplierPage, thing: ThingPage }, useCount };
