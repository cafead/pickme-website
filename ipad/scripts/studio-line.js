/* The line between the drawing page and the iPad app. It is the page's first script (see studio-bundle.js).
   Page to app:  PM.emit(type, data)          news: state, a message to show, a list of settings
                 await PM.ask(type, data)     a question the app answers (a name, yes or no, "piece received")
   App to page:  window.PM_IN({ id, name, args })  runs a function of studio-bridge.js; the answer goes back as 'done' */
(function () {
  'use strict';
  const app = window.ReactNativeWebView;
  // In a browser (for testing) the page sits in an iframe of the app's own address.
  const send = (m) => (app ? app.postMessage(JSON.stringify(m)) : window.parent.postMessage({ pmStudio: m }, window.origin));
  const waiting = new Map();
  let n = 0;
  const PM = window.PM = {
    app: Boolean(app), run: null,
    emit: (type, data) => send({ type, data }),
    ask: (type, data) => new Promise((ok) => { n += 1; waiting.set(n, ok); send({ type, data, ask: n }); }),
    // The studio's own window.prompt and window.confirm, asked by the app.
    prompt: (text, value) => PM.ask('prompt', { text, value }),
    confirm: (text) => PM.ask('confirm', { text }),
    painted: () => {}, time: () => {}, panelSoon: () => {},
  };
  window.PM_IN = async (m) => {
    if (m.answer) { const ok = waiting.get(m.answer); waiting.delete(m.answer); if (ok) ok(m.value); return; }
    try { send({ type: 'done', id: m.id, value: await PM.run(m.name, m.args || []) }); } catch (e) { send({ type: 'done', id: m.id, error: (e && e.message) || 'That did not work. Please try again.' }); }
  };
  window.addEventListener('error', (e) => PM.emit('fault', { text: `${e.message} (${e.lineno}:${e.colno})` }));
  window.addEventListener('unhandledrejection', (e) => PM.emit('fault', { text: String((e.reason && e.reason.stack) || e.reason).slice(0, 400) }));
}());
