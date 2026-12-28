// The small words the panels are written with (panels/*.js). One line is one box on the screen:
//   text('hero.title', 'Big title', { hint: '…', half: true })
// k = the spot in the website's content, l = its label. Extras: hint, half (two beside each other), words (more words the search
// finds it by), when(item, content), see (a page of the website that shows it; false = none does).
import { setAt } from './path';

const make = (type) => (k, l, x) => ({ k, l, type, ...x });
export const text = make('text');
export const area = make('area');
export const link = make('link');
export const num = make('num'); // min, max, unit, step (0.5 = decimals)
export const slide = make('slide'); // min, max, step, say(value), normal
export const yes = make('yes'); // def: what it is while never set (true); now: saved the moment it is pressed (fields.js Quick)
export const pick = make('pick'); // options: [[value, 'Name'], …] or (content) => …
export const ticks = make('ticks');
export const color = make('color');
export const photo = make('photo'); // ratio (width / height of its frame), keep (a logo or QR: stays a sharp PNG), max
export const time = make('time');
export const date = make('date');
export const range = make('range'); // k = first day, to = the key of the last day
export const span = make('span'); // k = first day, days = the key of the number of days
export const lines = make('lines'); // one thing a line, shown as a list to write in
// title(item), sub(item), thumb (key of its photo), show (key of its on/off), add: 'Add a card', blank(), fields or blocks, fixed
export const list = make('list');
export const part = (id, l, x) => ({ k: '', id, l, type: 'part', ...x }); // shows or hides a section of the page
export const own = (Piece, x) => ({ k: '', l: '', type: 'own', Piece, ...x }); // a piece made for one place
export const block = (title, fields, note) => ({ title, fields, note });

// A switch that also stands under Quick switches (Start.js): saved at once in both places, with the same words.
export const way = (k, name) => ({ change: (c, on) => setAt(c, k, on), said: (on) => [`${name} ${on ? 'on' : 'off'}`, `${name} is ${on ? 'on' : 'off'}`] });

// Delivery is on when both of its settings are: "Delivery is available" and delivery as a way to order. Every switch of it does the same.
const say = way('', 'Delivery').said;
export const delivery = {
  value: (c) => c.delivery.on !== false && c.ordering.delivery !== false,
  change: (c, on) => (on ? setAt(setAt(c, 'delivery.on', true), 'ordering.delivery', true) : setAt(c, 'delivery.on', false)),
  said: (on) => say(on),
  note: (c, flags) => (flags.deliveryOff && delivery.value(c) ? 'Off for now: the rider is on leave' : ''),
};
export const uid = (p) => `${p}-${Math.random().toString(36).slice(2, 8)}`;
export const blocksOf = (d) => d.blocks || (d.fields ? [{ fields: d.fields }] : []);
export const fieldsOf = (d) => blocksOf(d).flatMap((b) => b.fields);
