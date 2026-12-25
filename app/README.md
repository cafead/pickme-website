# Pick Me Cafe phone app

The Pick Me Cafe app for Android (and later iPhone), built with Expo (React Native).

- Menu, prices, photos, events, cakes and opening hours all come from the website admin (`/api/content`), so changing them in admin changes the app too.
- Orders and table bookings go to the same counter screen as website orders (they are marked `source: app`).
- The app follows each order and booking with `/api/orders/:id/status?key=` and `/api/bookings/:id/status?key=` (the key is returned when it is placed) and shows a notification when the status changes.
- The server address is in `src/api.js` (`BASE`). Change it when the site moves to pickmecafe.com.np.

## Screens
Home (events slideshow, guest favourites, call/WhatsApp), Menu (search, sizes, extras), Cakes (pre-order a whole cake), Book (table booking), Orders (live status).

## Getting the Android app
Every change to `app/` builds a new APK on GitHub (`.github/workflows/android-apk.yml`). The newest one:
https://github.com/cafead/pickme-website/releases/latest/download/PickMeCafe.apk

The APK is signed with the standard debug key from the Expo template, which is fine for installing directly. Google Play needs a proper upload key (EAS Build makes one).

## Developing
```
cd app
npm ci
EXPO_OFFLINE=1 npx expo export --platform android   # checks that everything bundles
EXPO_OFFLINE=1 npx expo export --platform web       # a browser preview for screenshots
```

- Logo (12 Dec 2026): app/assets/logo.svg is the vector source of logo.png, logo@2x.png and logo@3x.png (welcome, loading screen, Home).

- 15 Dec 2026: over-the-air update to runtime n4 (website APK and store 2.2.0 phones) with the same app code as store 2.3.0 (main 022fe9d), so Santa's wheel discount screens reach Android while Google reviews 2.3.0. Not sent to 2.1.0 (n3).

- 25 Dec 2026: over-the-air update to runtime n4 (store 2.2.0, 2.3.0 and the website APK) and n3 (store 2.1.0) with the app code of 23 Dec (PR 6): 9 km delivery texts, address or pin needed, next opening time when closed, no double orders, lighter photos, share link fix (owner: "yes", 25 Dec).
