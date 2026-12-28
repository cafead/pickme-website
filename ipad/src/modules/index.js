// Every part of the app. To add one later: make a folder here with an index.js like the others (DESIGN.md, "A new part"), add
// one line below, and it appears in the list at the left and among "Everything in the cafe" on the homepage.
import home from './home';
import notes from './notes';
import orders from './orders';
import billing from './billing';
import bills from './bills';
import bookings from './bookings';
import chats from './chats';
import money from './money';
import sales from './sales';
import profit from './profit';
import stock from './stock';
import supplierbills from './supplierbills';
import watch from './watch';
import menu from './menu';
import site from './site';
import customers from './customers';
import offers from './offers';
import shop from './shop';
import ask from './ask';
import photos from './photos';
import studio from './studio';
import ideas from './ideas';
import paper from './paper';
import walk from './walk';
import newcafe from './walk/newcafe';
import team from './team';
import notices from './notices';
import safety from './safety';
import requests from './requests';
import settings from './settings';

export const GROUPS = [
  { id: 'top', name: '' },
  { id: 'cafe', name: 'The cafe' },
  { id: 'money', name: 'Money and stock' },
  { id: 'web', name: 'Website and customers' },
  { id: 'make', name: 'Make and plan' },
  { id: 'you', name: 'Team and app' },
];
export const MODULES = [
  home, notes, orders, billing, bills, bookings, chats,
  money, sales, profit, stock, supplierbills, watch,
  menu, site, customers, offers, shop,
  ask, photos, studio, ideas, paper, walk, newcafe,
  team, notices, safety, requests, settings,
];
