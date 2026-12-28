import { CircleX, Clock, History, Pencil, Percent, Receipt, RefreshCw, Scissors, Trash2, Undo2, Wallet } from '../../ui/icons';

// What the server lists (server/owner/watch-rules.js), in the order it is shown.
export const KINDS = {
  cancelled: { name: 'Cancelled bills', one: 'Cancelled bill', icon: CircleX },
  changed: { name: 'Changed after printing', one: 'Changed after printing', icon: RefreshCw },
  discount: { name: 'Discounts', one: 'Discount', icon: Percent },
  again: { name: 'Repeated', one: 'Repeated', icon: History },
  off: { name: 'Items taken off', one: 'Item taken off', icon: Scissors },
  deleted: { name: 'Deleted orders', one: 'Deleted order', icon: Trash2 },
  order: { name: 'Cancelled online orders', one: 'Cancelled online order', icon: Receipt },
  refund: { name: 'Money given back', one: 'Money given back', icon: Undo2 },
  money: { name: 'Money entries changed', one: 'Money entry changed', icon: Pencil },
  cash: { name: 'Cash differences', one: 'Cash difference', icon: Wallet },
  closed: { name: 'Outside opening hours', one: 'Outside opening hours', icon: Clock },
};
export const kindOf = (k) => KINDS[k] || { name: k, one: k, icon: Receipt };
