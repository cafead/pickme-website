// "Pick Me Cafe Staff": the cafe team's Android app (counter staff, the delivery driver, the owner).
// Built on GitHub (.github/workflows/staff-apk.yml) on every push that changes staff/. The build number is the
// GitHub run number, so a new APK installs over the old one and the app can tell that a newer one exists.
const fs = require('fs');
const path = require('path');
// Push uses the cafe's Firebase project (pick-me-cafe). Its file is not a secret (it is inside every APK).
const googleServices = fs.existsSync(path.join(__dirname, 'google-services.json')) ? './google-services.json' : undefined;
module.exports = ({ config }) => {
  const build = Number(process.env.BUILD_NUMBER) || 0;
  return {
    ...config,
    // Version 1.<build>: the number staff see (More > App) and the owner tracks. Build 3 = version 1.3.
    version: build ? `1.${build}.0` : '1.0.0',
    android: { ...config.android, ...(build ? { versionCode: build } : {}), ...(googleServices ? { googleServicesFile: googleServices } : {}) },
    extra: { ...(config.extra || {}), build },
  };
};
