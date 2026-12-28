import { WandSparkles } from '../../ui/icons';
import Photos from './Photos';
import Picture from './Picture';

export default { id: 'photos', name: 'Photo maker', short: 'Photos', hint: 'Make a picture from a few words', group: 'make', icon: WandSparkles, screens: { main: Photos, picture: Picture } };
