# Race Nights

A community app for people who race cars after dark — real accounts, real profiles, shared track nights. Ships as an installable Android APK (Capacitor) and a browser PWA, both talking to a Supabase backend.

## The APK

**`RaceNights-debug.apk`** — debug-signed, installs outside the Play Store.

| | |
|---|---|
| Package | `com.rayan.racenights` |
| Version | 2.0 (versionCode 2) |
| Min Android | 8.0 (API 26) |
| Target SDK | 37 |
| Label | Race Nights |

### Install it on a phone

1. Copy `RaceNights-debug.apk` to the phone (USB, Google Drive, WhatsApp to yourself, etc.).
2. Tap the file. Android will ask to allow installs from that source — allow it once.
3. Tap **Install**, then **Open**.

For the Play Store you need a release-signed AAB — see *Release build* below.

## Accounts and backend

Sign-up and sign-in are email + password, handled by Supabase Auth. Passwords are hashed by Supabase (bcrypt) and **never stored in app tables** — the app tables only ever see a user id.

| Table | Holds | Who can read it |
|---|---|---|
| `auth.users` (Supabase-managed) | Email, hashed password | Only that user |
| `public.profiles` | Username, handle, car, role, bio, colours, stats | Any signed-in user |
| `public.private_contacts` | Phone number | **Only the owner** |
| `public.events` | Track nights | Any signed-in user |
| `public.rsvps` | Who is going | Any signed-in user |

Row-Level Security is on for every table: you can only write your own profile row, your own contact row, events you host, and your own RSVPs. Anonymous requests get nothing back.

A Postgres trigger (`handle_new_user`) creates the profile row automatically when someone signs up, using the username / car / role captured at registration, and de-duplicates handles (`@nova`, `@nova1`, …).

### Configuration

Credentials live in `config.js`:

```js
window.RN_CONFIG = {
  SUPABASE_URL: 'https://<project>.supabase.co',
  SUPABASE_ANON_KEY: 'sb_publishable_...',
  APP_URL: 'https://azlanahmed.github.io/race-nights/'
};
```

- The **publishable / anon key is public by design** — it is shipped in every browser copy of the app. Row-Level Security is what protects the data.
- **Never** put the `service_role` / secret key in this file or in the repo.
- `APP_URL` is where Supabase sends email confirmation and password-reset links.

### Rebuilding the backend from scratch

1. Create a project at [supabase.com/dashboard](https://supabase.com/dashboard) (region Mumbai / `ap-south-1`).
2. Open **SQL Editor → New query**, paste `supabase/migrations/20261201000000_init.sql`, run it.
3. **Authentication → Sign In / Providers → Email**: enabled, *Confirm email* on.
4. **Authentication → URL Configuration**: Site URL = `APP_URL`, and add `APP_URL` + `reset.html` to the redirect allow-list.
5. **Project Settings → Data API** → copy the Project URL; **API Keys** → copy the publishable key. Put both in `config.js`.

The migration is idempotent — safe to re-run. It also seeds five sample track nights the first time it runs.

## Project layout

```
race-community/
  index.html            ← app shell + auth screens
  styles.css            ← all styling
  app.js                ← UI logic, renders profiles/events/RSVPs
  auth.js               ← sign-up / sign-in / reset / session boot
  store.js              ← data layer (all Supabase queries live here)
  config.js             ← project URL + publishable key
  reset.html            ← password-reset landing page
  vendor/supabase.js    ← supabase-js UMD bundle (vendored for offline)
  manifest.webmanifest, sw.js  ← PWA files
  supabase/migrations/  ← database schema
  scripts/sync-web.mjs  ← copies web files into www/
  scripts/make-icons.ps1← regenerates launcher icons + splashes
  scripts/test-flow.mjs ← backend end-to-end test
  scripts/ui-test.mjs   ← headless browser UI test
  android/              ← native project (Gradle)
  www/                  ← generated copy bundled into the APK
```

**Edit the app at the top level**, then rebuild — `www/` is regenerated automatically.

## Tests

Both tests run against the live backend in `config.js`.

```bash
npm run test:api     # signup → profile trigger → events → RSVP → permissions
npm run test:ui      # headless Chrome: auth, signup, drivers, host a run, sign out/in
```

`test:ui` needs a Chrome or Edge install and `puppeteer-core` (dev dependency). It writes screenshots to `%TEMP%\opencode\rn-shots`.

The API test creates accounts at `qa.<id>@racenights.test`. With *Confirm email* on, signup returns no session and the API test cannot run — turn confirmation off temporarily, or skip `test:api`.

## Rebuild the APK

Requirements: JDK 21, Android SDK (platform 37 + build-tools 36).

```powershell
$env:JAVA_HOME = 'C:\Program Files\Eclipse Adoptium\jdk-21.0.13.10002-hotspot'
$env:ANDROID_HOME = 'C:\Android'
npm run apk
```

Output: `android/app/build/outputs/apk/debug/app-debug.apk`. Copy it over `RaceNights-debug.apk` before committing a release.

## Release checklist

1. Bump `versionCode` (+1) and `versionName` in `android/app/build.gradle`.
2. Bump `package.json` to the same version (`npm version <x.y.z> --no-git-tag-version`).
3. Update the version row in this README.
4. `npm run apk`, copy the APK to the repo root.
5. Commit, push to `main`.
6. `gh release create v<x.y> RaceNights-debug.apk --title ... --notes ...`

Never reuse or overwrite a published tag or release, and never force-push `main`.

## Release build (Play Store)

1. Create a keystore:
   ```bash
   keytool -genkey -v -keystore racenights.keystore -alias racenights -keyalg RSA -keysize 2048 -validity 10000
   ```
2. Add a signing config to `android/app/build.gradle`.
3. Build:
   ```bash
   cd android
   gradlew.bat bundleRelease
   ```
4. Upload the `.aab` from `android/app/build/outputs/bundle/release/`.

## Notes

- The browser version is served from GitHub Pages at <https://azlanahmed.github.io/race-nights/>.
- Android WebView serves the app from `https://localhost`, which Supabase accepts. The service worker is skipped inside the APK.
- Offline: the PWA caches its shell, but accounts and track nights need a network connection. A banner shows when you are offline.
- iOS is deferred; the same Capacitor project can add an iOS target later with `npx cap add ios` on a Mac.
