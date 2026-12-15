// Store builds (EAS) are version 2.0.0 since 1 Dec 2026 (customers only: staff and the driver have their own app); their build numbers are counted by EAS ("appVersionSource": "remote").
// The APKs built on GitHub get 2.0.<build> (1.0.<build> before 2.0); the build number keeps rising, so a new APK installs over the old one.
// Over-the-air updates (EAS Update, version 16): phones with the same native parts get JavaScript updates without a
// new app. The runtime label is in native.json ("n1", ...); scripts/native-hash.js says when it must change.
const STORE_VERSION = '2.3.0';
const fs = require('fs');
const path = require('path');
const NATIVE = JSON.parse(fs.readFileSync(path.join(__dirname, 'native.json'), 'utf8'));
// PM_RUNTIME (15 Dec 2026) publishes the same update once more for an older runtime listed in ota-also.json, so the
// store app 2.1.0 (n3) gets it too. Only the update step sets it; builds always use native.json.
const RUNTIME = process.env.PM_RUNTIME || NATIVE.runtime;
// Android push (Firebase project pick-me-cafe): app/google-services.json. Its API key is not a secret (it is inside
// every APK); the private service-account key is only in EAS (FCM V1, uploaded 26 Nov 2026), never in the repo.
const googleServices = process.env.GOOGLE_SERVICES_JSON || (fs.existsSync(path.join(__dirname, 'google-services.json')) ? './google-services.json' : undefined);
// APP_VARIANT=test makes "Pick Me Test", a separate app that installs next to the real one (for staff and the
// driver to try a version before the stores approve it).
module.exports = ({ config }) => {
  const build = Number(process.env.BUILD_NUMBER) || 0;
  const test = process.env.APP_VARIANT === 'test';
  return {
    ...config,
    ...(test ? { name: 'Pick Me Test' } : {}),
    version: test ? `${STORE_VERSION}-test.${build}` : build ? `2.0.${build}` : STORE_VERSION,
    android: { ...config.android, ...(build ? { versionCode: build } : {}), ...(test ? { package: 'np.com.pickmecafe.app.test' } : {}), ...(googleServices && !test ? { googleServicesFile: googleServices } : {}) },
    ios: { ...config.ios, ...(build ? { buildNumber: String(build) } : {}) },
    // The web preview (for testing on iPhone in Safari) is served by the website at /app-preview.
    experiments: { ...(config.experiments || {}), baseUrl: process.env.WEB_BASE || '' },
    web: { ...config.web, name: 'Pick Me Cafe', shortName: 'Pick Me', themeColor: '#FAF6EF', backgroundColor: '#FAF6EF' },
    runtimeVersion: RUNTIME,
    // GitHub APKs are not built by EAS, so they say their update channel here (EAS builds set the same from eas.json).
    updates: { ...config.updates, requestHeaders: { 'expo-channel-name': test ? 'preview' : 'production' } },
    extra: { ...config.extra, runtime: RUNTIME, store: STORE_VERSION },
  };
};
// test build: the GitHub emulator / simulator tests (scripts/test-build.js; real builds are not changed). Everything
// from this line down is left out of the native fingerprint (scripts/native-hash.js).
const realConfig = module.exports;
module.exports = (ctx) => require('./scripts/test-build')(require('./scripts/store-build')(realConfig(ctx)));
