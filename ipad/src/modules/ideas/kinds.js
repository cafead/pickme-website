import CupSoda from 'lucide-react-native/icons/cup-soda';
import CakeSlice from 'lucide-react-native/icons/cake-slice';
import PartyPopper from 'lucide-react-native/icons/party-popper';
import { Armchair, Lightbulb, Megaphone } from '../../ui/icons';

export const KINDS = {
  drink: { name: 'Drinks', one: 'Drink', icon: CupSoda },
  food: { name: 'Food and cakes', one: 'Food', icon: CakeSlice },
  design: { name: 'Cafe design', one: 'Cafe design', icon: Armchair },
  social: { name: 'Social media', one: 'Social media', icon: Megaphone },
  festival: { name: 'Festivals', one: 'Festival', icon: PartyPopper },
  own: { name: 'Mine', one: 'My idea', icon: Lightbulb },
};
export const EFFORT = { easy: 'Easy', some: 'Some work', big: 'Big job' };
export const FILTERS = [['all', 'All'], ...['drink', 'food', 'design', 'social', 'festival'].map((k) => [k, KINDS[k].name])];
// Where to look for more, with her own words or the idea's.
export const PLACES = [
  ['Instagram', (q) => `https://www.instagram.com/explore/search/keyword/?q=${q}`],
  ['TikTok', (q) => `https://www.tiktok.com/search?q=${q}`],
  ['Pinterest', (q) => `https://www.pinterest.com/search/pins/?q=${q}`],
  ['YouTube', (q) => `https://www.youtube.com/results?search_query=${q}`],
];
export const hostOf = (u) => { const m = /^https?:\/\/(?:www\.|m\.)?([^/?#]+)/i.exec(u || ''); return m ? m[1] : ''; };
