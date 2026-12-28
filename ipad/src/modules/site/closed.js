// The "closed" notice, by the same rule as the website: it ends by itself only when it has a last day.
import { adLabel, today } from '../../core/format';

export const closedNow = (k) => Boolean(k && k.on && !(k.until && today() > k.until));
export const closedText = (k) => (!closedNow(k) ? 'Open as usual' : k.until === today() ? 'Closed today' : k.until ? `Closed until ${adLabel(k.until)}` : 'Closed until you switch it off');
