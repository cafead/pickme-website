import { Eye } from '../../ui/icons';
import { useLive } from '../../core/live';
import Watch from './Watch';
import EntryPage from './Entry';
import { COUNT } from './data';

const useCount = () => { const { data } = useLive(COUNT, 60); return (data && data.count) || 0; };
export default { id: 'watch', name: 'Watch', hint: 'Cancelled bills and unusual discounts', group: 'money', icon: Eye, screens: { main: Watch, entry: EntryPage }, useCount };
