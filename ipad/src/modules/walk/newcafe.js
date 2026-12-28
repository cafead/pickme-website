import { Store } from '../../ui/icons';
import { cafe, waits } from './Walk';

export default { id: 'newcafe', name: 'New cafe in 3D', hint: 'Walk through the plan of the new cafe', group: 'make', icon: Store, useCount: waits('/admin/new-cafe/'), screens: { main: cafe('/admin/new-cafe/', 'New cafe in 3D') } };
