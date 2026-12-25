# Touchline — Mobile App (Expo SDK 58 + React Native)

Native iOS & Android companion app for **Touchline (Football Manager)**, built with **Expo SDK 58**, **Expo Router**, **React Native 0.88**, **Zustand**, **expo-sqlite**, **expo-updates**, and **@shopify/react-native-skia**.

## Architecture

- **100% shared simulation engine:** Imports directly from `../src/engine/` and `../src/ui/` (and bundles `../public/databases/default.json` offline via `metro.config.js`), so there is zero duplicated game logic between web and mobile.
- **Persistent SQLite saves:** `src/lib/sqliteStorage.ts` implements the engine's `SaveStorage` interface on top of `expo-sqlite` (WAL mode) plus JSON backup export/import via `expo-file-system`, `expo-sharing`, and `expo-document-picker`.
- **GPU-accelerated 2D Live Match Pitch:** `src/components/match/Pitch2D.native.tsx` renders the live pitch, player tokens, kit-clash resolution, and highlight sequences using `@shopify/react-native-skia` (with an SVG fallback in `Pitch2D.tsx` for web preview).
- **Procedural SVG Graphics:** Club crests, home/away kits, player portraits, trophies, tactical pitch, and match momentum graph rendered via `react-native-svg`.
- **Tactile Matchday Feedback:** Goals, cards, woodwork, and whistles trigger haptics via `expo-haptics`.
- **Over-the-Air Updates:** Configured with `expo-updates`, `runtimeVersion: { policy: "appVersion" }`, channel-matched build profiles in `eas.json`, and a manual **Check for updates** option in the in-app Menu.

## Quick Start

```bash
cd mobile
npm install
npx expo start
```

- Press **`i`** to open iOS Simulator (macOS + Xcode)
- Press **`a`** to open Android Emulator (Android Studio)
- Scan the QR code with **Expo Go** (SDK 58) on a physical iOS or Android device.

## EAS Build & EAS Update Setup

1. **Link this project to your Expo account (one-time):**
   ```bash
   cd mobile
   npx eas-cli@latest login
   npx eas-cli@latest init
   npx eas-cli@latest update:configure
   ```
   This populates `extra.eas.projectId` and `updates.url` in `mobile/app.json`.

2. **Publish an OTA update:**
   ```bash
   cd mobile
   npm run update:preview -- --message "Fix matchday pacing"
   # or for production:
   npm run update:production -- --message "Release 1.0.1 patch"
   ```

3. **Run EAS Build from GitHub Actions:**
   - Add an **`EXPO_TOKEN`** secret in GitHub repo Settings → Secrets and variables → Actions (create a personal/robot access token at expo.dev).
   - Run a first build locally per platform (`npx eas-cli@latest build -p android` / `-p ios`) if credentials aren't already configured on Expo.
   - Trigger **Actions → EAS Build → Run workflow**, choosing:
     - **Platform:** `all`, `android`, or `ios`
     - **Profile:** `development`, `preview`, or `production`
     - **Wait for completion / Clear cache:** optional toggles

## Verification Commands

```bash
npm run typecheck
npx expo export --platform ios --platform android
npx expo-doctor
```
