import { FileText } from '../../ui/icons';
import { useLive } from '../../core/live';
import { today } from '../../core/format';
import Bills from './Bills';
import BillPage from './BillPage';
import Totals from './Totals';
import Setup from './setup';

// Bills nobody has paid yet, of any day.
const useCount = () => { const d = useLive(`/api/desk/bills?date=${today()}`, 60).data; return d ? d.summary.waiting.length : 0; };
export default { id: 'bills', name: 'Bills', hint: 'Every bill, day by day, and billing set-up', group: 'cafe', icon: FileText, screens: { main: Bills, bill: BillPage, totals: Totals, setup: Setup }, useCount };
