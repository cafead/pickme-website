// Test builds for the GitHub emulator / simulator tests only: EXPO_PUBLIC_PM_SERVER is a plain-http test server on
// the test machine. Such a build may use plain http and never takes over-the-air updates (they would bring the live
// app's code). Real builds have no EXPO_PUBLIC_PM_SERVER and are not changed at all.
const { withAndroidManifest } = require('expo/config-plugins');

const withCleartext = (cfg) => withAndroidManifest(cfg, (c) => {
  const app = c.modResults.manifest.application && c.modResults.manifest.application[0];
  if (app) app.$['android:usesCleartextTraffic'] = 'true';
  return c;
});

module.exports = (cfg) => {
  if (!/^http:\/\//.test(process.env.EXPO_PUBLIC_PM_SERVER || '')) return cfg;
  return {
    ...cfg,
    ios: { ...cfg.ios, infoPlist: { ...((cfg.ios || {}).infoPlist || {}), NSAppTransportSecurity: { NSAllowsArbitraryLoads: true, NSAllowsLocalNetworking: true } } },
    updates: { ...(cfg.updates || {}), enabled: false },
    plugins: [...(cfg.plugins || []), withCleartext],
  };
};
