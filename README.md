# Race Nights — Android APK

The installable **Race Nights** app, built as a native Android APK with Capacitor.

## The APK

**`race-community/RaceNights-debug.apk`** — 4.6 MB, debug-signed.

| | |
|---|---|
| Package | `com.rayan.racenights` |
| Version | 1.0 (versionCode 1) |
| Min Android | 8.0 (API 26) |
| Target SDK | 37 |
| Label | Race Nights |

### Install it on a phone

1. Copy `RaceNights-debug.apk` to the phone (USB, Google Drive, WhatsApp to yourself, etc.).
2. Tap the file. Android will ask to allow installs from that source — allow it once.
3. Tap **Install**, then **Open**.

Debug APKs install fine outside the Play Store. To publish on the Play Store you need a release-signed AAB — see *Release build* below.

## Project layout

```
race-community/
  index.html, styles.css, app.js   ← the app (edit these)
  manifest.webmanifest, sw.js      ← PWA files (used by the browser version)
  www/                             ← generated copy bundled into the APK
  capacitor.config.json            ← appId / appName / webDir
  scripts/sync-web.mjs             ← copies web files into www/
  scripts/make-icons.ps1           ← regenerates launcher icons + splashes
  android/                         ← native project (Gradle)
  RaceNights-debug.apk             ← the built APK
```

**Edit the app at the top level**, then run a rebuild — `www/` is regenerated automatically.

## Rebuild the APK

Requirements: JDK 21, Android SDK (platform 37 + build-tools 36).

```powershell
$env:JAVA_HOME = 'C:\Program Files\Eclipse Adoptium\jdk-21.0.13.10002-hotspot'
$env:ANDROID_HOME = 'C:\Android'
cd race-community
npm run apk
```

The script copies the web files, syncs Capacitor, and runs Gradle. Output:

```
android/app/build/outputs/apk/debug/app-debug.apk
```

Or with npm directly (after setting `JAVA_HOME` / `ANDROID_HOME`):

```bash
npm run sync:android
npm run open:android      # opens Android Studio, if installed
```

## Release build (Play Store)

1. Create a keystore:
   ```bash
   keytool -genkey -v -keystore racenights.keystore -alias racenights -keyalg RSA -keysize 2048 -validity 10000
   ```
2. Add signing config to `android/app/build.gradle`.
3. Build:
   ```bash
   cd android
   gradlew.bat bundleRelease
   ```
4. Upload the `.aab` from `android/app/build/outputs/bundle/release/`.

## Notes

- Data is stored on the device (`localStorage`). This is a **local-first** app — profiles and RSVPs are per-device. A shared community needs a backend (Firebase/Supabase).
- The app is fully offline-capable. No network permission is required for the core features.
- The browser/PWA version still works: serve the top-level folder (`python -m http.server 8123`) and install it from Chrome/Safari as before.
- iOS is deferred; the same Capacitor project can later add an iOS target with `npx cap add ios` on a Mac.
