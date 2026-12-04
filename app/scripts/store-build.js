// Store builds (4 Dec 2026, owner: "add a section in settings or open a popup as soon as a new version is available").
// EAS builds for Google Play / the App Store have no BUILD_NUMBER (EAS counts their build numbers itself); the APKs
// built on GitHub have one. A Play app may not download and install APKs itself (Play policy), so a Play build:
//   - leaves out REQUEST_INSTALL_PACKAGES,
//   - says extra.dist = 'store', and the app then sends the customer to Google Play / the App Store for a new version.
// JavaScript is the same for both, so they keep one runtime and get the same over-the-air updates. Only the
// permission list differs, which is why this sits below the "test build" line (out of the native fingerprint).
module.exports = (cfg) => {
  const github = Boolean(Number(process.env.BUILD_NUMBER)) || process.env.APP_VARIANT === 'test';
  if (github) return { ...cfg, extra: { ...(cfg.extra || {}), dist: 'github' } };
  const a = cfg.android || {};
  return {
    ...cfg,
    android: {
      ...a,
      permissions: (a.permissions || []).filter((p) => !/REQUEST_INSTALL_PACKAGES/.test(p)),
      blockedPermissions: [...new Set([...(a.blockedPermissions || []), 'android.permission.REQUEST_INSTALL_PACKAGES'])],
    },
    extra: { ...(cfg.extra || {}), dist: 'store' },
  };
};
