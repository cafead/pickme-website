import { Gift } from '../../ui/icons';
import { useLive } from '../../core/live';
import { SPIN } from './data';
import Offers from './Offers';
import Compose from './Compose';

// The number beside the name: cashback the owner still has to give by hand.
function useCount() { const w = useLive(SPIN, 600); return w.data ? w.data.rows.filter((r) => r.owed && !r.reversed).length : 0; }
export default { id: 'offers', name: 'Offers and wheel', hint: 'Offers to phones and Santa\'s wheel', group: 'web', icon: Gift, screens: { main: Offers, compose: Compose }, useCount };
