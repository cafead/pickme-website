// A picture for each group of supplies. A group she makes herself gets the box.
import Coffee from 'lucide-react-native/icons/coffee';
import Milk from 'lucide-react-native/icons/milk';
import CupSoda from 'lucide-react-native/icons/cup-soda';
import FlaskConical from 'lucide-react-native/icons/flask-conical';
import Wheat from 'lucide-react-native/icons/wheat';
import Apple from 'lucide-react-native/icons/apple';
import ShoppingBag from 'lucide-react-native/icons/shopping-bag';
import SprayCan from 'lucide-react-native/icons/spray-can';
import { Package } from '../../ui/icons';

const RULES = [[/clean|soap|other/i, SprayCan], [/milk|dairy/i, Milk], [/syrup|sauce/i, FlaskConical], [/coffee|tea/i, Coffee], [/drink|juice|water/i, CupSoda], [/dry|flour|grain|bak/i, Wheat], [/fruit|fresh|veg/i, Apple], [/pack|cup|box|bag/i, ShoppingBag]];
export const groupIcon = (name) => (name === 'Other' ? Package : (RULES.find(([re]) => re.test(name)) || [0, Package])[1]);
export const groupsOf = (items) => { const out = []; items.forEach((i) => { let g = out.find((x) => x.name === i.group); if (!g) { g = { name: i.group, data: [] }; out.push(g); } g.data.push(i); }); return out; };
