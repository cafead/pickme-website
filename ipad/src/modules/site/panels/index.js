// Every panel of the website, in the order of the list. A new one: a definition in one of these files (f.js has the words).
import home from './home';
import cafe from './cafe';
import looks from './looks';
import orders from './orders';
import customers from './customers';
import school from './school';

export const GROUPS = [
  ['The home page', home], ['Cafe and contact', cafe], ['Looks', looks], ['Ordering and delivery', orders], ['Customers and app', customers], ['Barista School', school],
];
export const PANELS = GROUPS.flatMap(([, list]) => list);
export const panelOf = (id) => PANELS.find((p) => p.id === id);
