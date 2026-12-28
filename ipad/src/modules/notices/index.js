import { Bell } from '../../ui/icons';
import { useLive } from '../../core/live';
import Notices from './Notices';

const useCount = () => { const { data } = useLive('/api/desk/notices', 30); return data ? data.unread : 0; };
export default { id: 'notices', name: 'Notifications', hint: 'Everything the bell has rung for', group: 'you', icon: Bell, hidden: true, useCount, screens: { main: Notices } };
