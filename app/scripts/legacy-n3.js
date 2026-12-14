// Makes this checkout build like the store app 2.1.0 (runtime n3), for tests only (15 Dec 2026).
// 2.1.0 was built before voice notes, file sending and saving the QR, so it has no expo-audio,
// expo-document-picker or expo-media-library inside. Run after npm ci and before expo prebuild: it keeps their
// JavaScript (so the bundle still builds, exactly as an over-the-air update to 2.1.0 would carry it) but leaves
// their native parts and permissions out of the app. Never commit what it changes.
const fs = require('fs');
const path = require('path');

const GONE = ['expo-audio', 'expo-document-picker', 'expo-media-library'];
const dir = path.join(__dirname, '..');

const pkgFile = path.join(dir, 'package.json');
const pkg = JSON.parse(fs.readFileSync(pkgFile, 'utf8'));
pkg.expo = pkg.expo || {};
pkg.expo.autolinking = pkg.expo.autolinking || {};
pkg.expo.autolinking.exclude = Array.from(new Set([...(pkg.expo.autolinking.exclude || []), ...GONE]));
fs.writeFileSync(pkgFile, JSON.stringify(pkg, null, 2) + '\n');

const appFile = path.join(dir, 'app.json');
const app = JSON.parse(fs.readFileSync(appFile, 'utf8'));
const name = (p) => (Array.isArray(p) ? p[0] : p);
const before = app.expo.plugins.length;
app.expo.plugins = app.expo.plugins.filter((p) => !GONE.includes(name(p)));
fs.writeFileSync(appFile, JSON.stringify(app, null, 2) + '\n');

console.log(`Built like 2.1.0: native parts left out for ${GONE.join(', ')}; ${before - app.expo.plugins.length} plugins removed.`);
