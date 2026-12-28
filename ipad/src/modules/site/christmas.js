// The Christmas looks and when they show.
import { addDays, adLabel, today } from '../../core/format';

// [id, name, note, [page, main colour, second, gold]] : colours as in the website's app.js (XMAS_LOOKS)
export const LOOKS = [
  ['velvetroyal', 'Velvet green and royal red', 'With Pick Me gold', ['#FBF3E6', '#1E5C3F', '#9E1B22', '#C9A04E']],
  ['velvet', 'Velvet green', '', ['#F8F3E8', '#1E5C3F', '#1F2A22', '#C9A04E']],
  ['royal', 'Royal red', '', ['#FBF1EA', '#8E1620', '#3A1A14', '#C9A04E']],
  ['frost', 'Winter white', 'Frost and red', ['#FAF8F4', '#A3121B', '#24324A', '#B89A5A']],
  ['noel', 'Noel', 'Keeps your own colours. Santa\'s sleigh, snowmen and reindeer that move', null],
];
export const lookName = (id) => (LOOKS.find(([v]) => v === (id || 'velvetroyal')) || [id, id])[1];
export const showing = (x) => Boolean(x && x.on) && (!x.from || today() >= x.from) && (!x.to || today() <= x.to);
export const looksNow = (x) => (showing(x) ? `${lookName(x.look)}, until ${adLabel(x.to || today())}` : x && x.on && x.from > today() ? `Starts ${adLabel(x.from)}` : x && x.on ? 'Its days are over' : 'Off');
// On: from today when it would only start later, and for three weeks when its last day has passed.
export const switchXmas = { change: (c, on) => ({ ...c, christmas: turn(c.christmas, on) }), said: (on) => [`Christmas look ${on ? 'on' : 'off'}`, on ? 'The Christmas look is on for everyone' : 'The Christmas look is off'] };
export const turn = (x, on) => ({ ...x, on, ...(on ? { from: !x.from || today() < x.from ? today() : x.from, to: !x.to || today() > x.to ? addDays(today(), 21) : x.to } : {}) });
