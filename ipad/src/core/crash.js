// Bug reports by themselves (owner: "report bug(auto)"). An error anywhere in the app is sent to the owners' list with where
// it happened. No names, numbers or what was typed: the server cleans the text again (server/ipad.js).
import React from 'react';
import { put } from './outbox';
import { VERSION } from './version';

let where = 'start';
export const setWhere = (w) => { where = w; };
const lately = new Map();
export function report(error, place) {
  const text = String((error && error.message) || error || 'Unknown error');
  if (error && (error.offline || error.status)) return; // no internet, or the server said no: not a fault of the app
  if (Date.now() - (lately.get(text) || 0) < 60000) return;
  lately.set(text, Date.now());
  put('/api/admin/ipad/reports', { kind: 'crash', text, stack: String((error && error.stack) || '').slice(0, 4000), where: place || where, version: VERSION }).catch(() => {});
}
export function watch() {
  const g = globalThis;
  if (g.ErrorUtils && g.ErrorUtils.setGlobalHandler) {
    const before = g.ErrorUtils.getGlobalHandler && g.ErrorUtils.getGlobalHandler();
    g.ErrorUtils.setGlobalHandler((e, fatal) => { report(e); if (before) setTimeout(() => before(e, fatal), fatal ? 400 : 0); }); // a moment to write it down first
  }
  if (g.HermesInternal && g.HermesInternal.enablePromiseRejectionTracker) {
    g.HermesInternal.enablePromiseRejectionTracker({ allRejections: true, onUnhandled: (id, e) => report(e) });
  } else if (g.addEventListener && g.document) {
    g.addEventListener('error', (e) => report(e.error || e.message)); g.addEventListener('unhandledrejection', (e) => report(e.reason));
  }
}
// One broken part never takes the whole app down.
export class Guard extends React.Component {
  state = { broken: false };

  static getDerivedStateFromError() { return { broken: true }; }

  componentDidCatch(e) { report(e, this.props.where); }

  render() { return this.state.broken ? this.props.fallback(() => this.setState({ broken: false })) : this.props.children; }
}
