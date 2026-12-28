import { Store } from '../../ui/icons';
import { cafe } from './Walk';

export default { id: 'newcafe', name: 'New cafe in 3D', hint: 'Walk through the plan of the new cafe', group: 'make', icon: Store, screens: { main: cafe('/admin/new-cafe/', 'New cafe in 3D') } };
