// Fonepay bank apps (9 Dec 2026, owner: "list only the apps on my phone"). Android 11+ and iPhone let an app ask
// whether another app is installed only for apps it declares. Android: <queries> with each bank's link scheme and
// package, and eSewa's package. iPhone: LSApplicationQueriesSchemes with each bank's link scheme (Apple allows 50).
const { withAndroidManifest, withInfoPlist } = require('expo/config-plugins');
const list = require('../src/fonepay-banks.json');

module.exports = function withBankQueries(config) {
  config = withAndroidManifest(config, (c) => {
    const m = c.modResults.manifest;
    const queries = m.queries && m.queries[0] ? m.queries[0] : {};
    queries.package = [...(queries.package || []), ...[list.esewa, ...list.banks.map((b) => b[1])].map((p) => ({ $: { 'android:name': p } }))];
    queries.intent = [...(queries.intent || []), ...list.banks.map((b) => ({ action: [{ $: { 'android:name': 'android.intent.action.VIEW' } }], data: [{ $: { 'android:scheme': b[2] } }] }))];
    m.queries = [queries];
    return c;
  });
  config = withInfoPlist(config, (c) => {
    const have = c.modResults.LSApplicationQueriesSchemes || [];
    c.modResults.LSApplicationQueriesSchemes = [...new Set([...have, ...list.banks.map((b) => b[2])])].slice(0, 50);
    return c;
  });
  return config;
};
