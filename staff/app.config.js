// "Pick Me Cafe Staff": the cafe team's app (counter staff, the delivery driver, the owner). Android: an APK built on
// GitHub. iPhone (version 1.6, TestFlight only, not in the App Store): built with EAS from the owner's Mac (staff/eas.json;
// its BUILD_NUMBER gives the version shown in the app).
// Built on GitHub (.github/workflows/staff-apk.yml) on every push that changes staff/. The build number is the
// GitHub run number, so a new APK installs over the old one and the app can tell that a newer one exists.
const fs = require('fs');
const path = require('path');
// Push uses the cafe's Firebase project (pick-me-cafe). Its file is not a secret (it is inside every APK).
const googleServices = fs.existsSync(path.join(__dirname, 'google-services.json')) ? './google-services.json' : undefined;
// Test builds only (EXPO_PUBLIC_PM_SERVER is set by the emulator test workflow): the test server is plain http on the
// build machine, which Android refuses unless the app says it may. Real builds never get this.
const { withAndroidManifest } = require('expo/config-plugins');
const withCleartext = (cfg) => withAndroidManifest(cfg, (c) => {
  const app = c.modResults.manifest.application && c.modResults.manifest.application[0];
  if (app) app.$['android:usesCleartextTraffic'] = 'true';
  return c;
});
const { v2From, names = {} } = require('./version.json');
const label = (b) => names[String(b)] || (b >= v2From ? `2.${b - v2From}` : `1.${b}`);
module.exports = ({ config }) => {
  const build = Number(process.env.BUILD_NUMBER) || 0;
  const test = /^http:\/\//.test(process.env.EXPO_PUBLIC_PM_SERVER || '');
  // Google Play build (owner, 5 Dec 2026: staff app on Play internal testing). Play updates the app itself, and Play does
  // not allow an app to install other APKs: no install permissions, and the app's own updater stays quiet (dist 'play').
  const play = process.env.PLAY_STORE === '1';
  const noInstall = ['REQUEST_INSTALL_PACKAGES', 'UPDATE_PACKAGES_WITHOUT_USER_ACTION'];
  const playAndroid = play ? {
    permissions: ((config.android || {}).permissions || []).filter((x) => !noInstall.includes(String(x).replace('android.permission.', ''))),
    blockedPermissions: [...(((config.android || {}).blockedPermissions) || []), ...noInstall.map((x) => `android.permission.${x}`)],
  } : {};
  return {
    ...config,
    // The number staff see (More > App) and the owner tracks: 1.<build> before version 2.0, then 2.<build - v2From>.
    // A name that already has three parts (2.0.1) stays as it is: iPhones take at most three numbers.
    version: build ? (label(build).split('.').length >= 3 ? label(build) : `${label(build)}.0`) : '1.0.0',
    // Test builds for the iPhone simulator talk to a plain-http test server on the test machine; real builds never get this.
    ios: { ...config.ios, ...(test ? { infoPlist: { ...((config.ios || {}).infoPlist || {}), NSAppTransportSecurity: { NSAllowsArbitraryLoads: true, NSAllowsLocalNetworking: true } } } : {}) },
    android: { ...config.android, ...(build ? { versionCode: build } : {}), ...(googleServices ? { googleServicesFile: googleServices } : {}), ...playAndroid },
    extra: { ...(config.extra || {}), build, ...(play ? { dist: 'play' } : {}) },
    ...(test ? { plugins: [...(config.plugins || []), withCleartext] } : {}),
  };
};
