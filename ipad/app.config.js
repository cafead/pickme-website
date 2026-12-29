// "Pick Me Owner": Arpana's own iPad app (owner, 28 Dec 2026). iPad only, an unlisted App Store app on her account.
// Test builds (EXPO_PUBLIC_PM_SERVER, a plain http test server on the build machine) may use http; real builds never.
const test = /^http:\/\//.test(process.env.EXPO_PUBLIC_PM_SERVER || '');
// Fixes that arrive by themselves (src/core/renew.js, scripts/native-hash.js). Test builds never look for any.
const NATIVE = require('./native.json');
const PROJECT = 'e2baba98-9910-4915-b60c-e66eebaf803a';
module.exports = ({ config = {} } = {}) => ({
  expo: {
    // The Expo project's id comes from app.json. reviewServer: the https address of the made-up cafe for Apple's reviewer
    // (tools/review-cafe.sh, sign-in ID "review"); empty = there is none and nothing in the app differs.
    extra: { ...config.extra, reviewServer: process.env.PM_REVIEW_SERVER || '' },
    name: 'Pick Me Owner',
    slug: 'pickmecafe-owner',
    owner: 'pick-me-cafe',
    scheme: 'pickmeowner',
    version: '1.0.0',
    orientation: 'default',
    platforms: ['ios', 'web'],
    icon: './assets/icon.png',
    userInterfaceStyle: 'automatic',
    backgroundColor: '#F8F6F1',
    primaryColor: '#A87A1E',
    runtimeVersion: NATIVE.runtime,
    updates: test ? { enabled: false } : { url: `https://u.expo.dev/${PROJECT}`, checkAutomatically: 'ON_LOAD', fallbackToCacheTimeout: 0, requestHeaders: { 'expo-channel-name': 'production' } },
    ios: {
      bundleIdentifier: 'np.com.pickmecafe.owner',
      supportsTablet: true,
      isTabletOnly: true,
      config: { usesNonExemptEncryption: false },
      infoPlist: {
        NSPhotoLibraryAddUsageDescription: 'Save pictures and videos you made to your photos.',
        CADisableMinimumFrameDurationOnPhone: true,
        UIBackgroundModes: ['remote-notification'],
        UISupportedInterfaceOrientations: ['UIInterfaceOrientationPortrait', 'UIInterfaceOrientationPortraitUpsideDown', 'UIInterfaceOrientationLandscapeLeft', 'UIInterfaceOrientationLandscapeRight'],
        ...(test ? { NSAppTransportSecurity: { NSAllowsArbitraryLoads: true, NSAllowsLocalNetworking: true } } : {}),
      },
    },
    web: { bundler: 'metro', output: 'single' },
    plugins: [
      ['expo-splash-screen', { image: './assets/icon.png', imageWidth: 180, resizeMode: 'contain', backgroundColor: '#FFFFFF' }],
      ['expo-local-authentication', { faceIDPermission: 'Opens the app with your face, so nobody else can look at the cafe\'s figures.' }],
      ['expo-secure-store', { faceIDPermission: false }],
      ['expo-image-picker', { photosPermission: 'Choose photos for the menu, the website and your posts.', cameraPermission: 'Take photos for the menu, the website and your posts.' }],
      ['expo-audio', { microphonePermission: 'Talk together in the 3D cafe and record voice messages.', enableBackgroundPlayback: false }],
      ['expo-notifications', { color: '#A87A1E' }],
      'expo-document-picker',
      'expo-font',
    ],
  },
});
