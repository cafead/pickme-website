import { Rotate3d } from '../../ui/icons';
import { cafe, waits } from './Walk';

export default { id: 'walk', name: 'Pick Me in 3D', hint: 'Walk through the cafe and garden', group: 'make', icon: Rotate3d, useCount: waits('/admin/walk/'), screens: { main: cafe('/admin/walk/', 'Pick Me in 3D') } };
