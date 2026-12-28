import { Utensils } from '../../ui/icons';
import { changed, useDraftState } from './draft';
import Main from './Main';
import Item from './Item';
import Photo from './Photo';
import Prices from './Prices';
import Today from './Today';
import Look from './Look';
import Extras from './Extras';
import Cakes from './Cakes';
import Gallery from './Gallery';

export default {
  id: 'menu', name: 'Menu and photos', short: 'Menu', hint: 'Items, prices, cakes and pictures', group: 'web', icon: Utensils,
  screens: { main: Main, item: Item, photo: Photo, prices: Prices, today: Today, look: Look, extras: Extras, cakes: Cakes, gallery: Gallery },
  useCount: () => { const s = useDraftState(); return changed(s) ? 1 : 0; }, // something is not saved yet
};
