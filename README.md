# C2X — Desktop Application

Pre-sign-in welcome screen for the C2X Electron desktop app.

## Stack
- Electron.js (main + preload, contextIsolation, no nodeIntegration)
- React 18 + TypeScript
- Vite
- Tailwind CSS
- React Router (HashRouter, required for Electron's file:// protocol)
- Lucide React icons

## Run

```bash
npm install
npm run dev
```

This starts the Vite dev server on port 5173 and launches the Electron window automatically once Vite is ready (via `wait-on` + `concurrently`). The app opens maximized in a frameless native window with custom title bar controls (minimize / maximize / close).

## Production build

```bash
npm run build            # builds renderer to /dist
npm run build:electron   # packages the app with electron-builder
```

## Android and Flutter development

Open the AI Assistant and use its **...** menu to open **Android Emulator**. The editor and AI panel remain available; the Android panel can be resized, closed, and reopened without stopping a running Flutter session.

Install Flutter, Android SDK Platform Tools, Android Emulator, Android SDK Command-line Tools, and a compatible JDK. CodeSync detects common SDK locations or accepts custom paths in the panel's **SDKs** tab. The **Create Emulator** button opens a wizard backed by the installed `avdmanager`, `sdkmanager`, and emulator tools. Choose a real Pixel 6–9/Fold hardware profile or a custom resolution, Android 14/API 34, Android 15/API 35, or Android 16/API 36, and Google APIs or Google Play images. Missing system images are downloaded only after you click **Download & Install**; any SDK license prompt requires a separate explicit acceptance. AVDs are created, started, stopped, renamed, and deleted through the Android SDK tools. Device status comes from ADB, and startup waits for Android to finish booting.

Flutter projects are detected from `pubspec.yaml` and `lib/main.dart`, walking up from the active file within the opened workspace. Select a booted emulator or an authorized physical device and choose **Run / Debug**. CodeSync runs `flutter pub get` when the lockfile is missing or stale, then `flutter run -d <device-id> --debug`; progress and errors appear in **Output**. Hot Reload, Hot Restart, Stop, and Rebuild use the active Flutter process. A run is only reported as launched after Flutter emits its `app.started` event.

On Windows, CodeSync can host the real Android Emulator window inside the panel using a native window bridge. Back, Home, Recent Apps, rotation, screenshot, full-screen, and resize controls are available for the embedded emulator. Choose **Physical Device Mirroring** from the AI Assistant's **...** menu to open the scrcpy view. Install the official Windows scrcpy release from [Genymobile/scrcpy](https://github.com/Genymobile/scrcpy), extract it yourself, and select `scrcpy.exe` in the panel's **SDKs** tab. CodeSync detects scrcpy on `PATH` and common install locations, but never downloads or installs it. The mirrored screen is scrcpy's live native window embedded in the panel; mouse and keyboard events are handled by scrcpy. In-IDE native window embedding is currently supported on Windows.

To connect a phone, enable Developer options (tap **Build number** seven times), enable **USB debugging**, connect by USB, unlock the phone, and accept its authorization prompt. Unauthorized and offline ADB states are shown in the device panel. The mirror panel provides start, stop, restart, refresh, full-screen, rotation, screenshot, Back, Home, Recent Apps, and disconnect controls. Android licenses can be checked and accepted from a terminal with `flutter doctor --android-licenses`; Flutter's Dart debugger is not integrated into CodeSync.

## Project structure

```
collaborative-cloud-ide/
├── electron/
│   ├── main.js        # Electron main process (BrowserWindow, IPC)
│   └── preload.js      # contextBridge-exposed safe API
├── src/
│   └── renderer/
│       ├── components/
│       │   ├── TitleBar.tsx
│       │   ├── WelcomeScreen.tsx
│       │   ├── FeatureCard.tsx
│       │   ├── IDEIllustration.tsx
│       │   └── Footer.tsx
│       ├── App.tsx
│       ├── main.tsx
│       ├── index.css
│       ├── index.html
│       └── electron.d.ts
├── package.json
├── vite.config.ts
├── tailwind.config.js
├── postcss.config.js
├── tsconfig.json
└── tsconfig.node.json
```

## Notes
- No browser chrome: `frame: false` in `BrowserWindow`, custom drag region + window controls in `TitleBar.tsx`.
- Window controls communicate over IPC through the preload's `contextBridge` (`window.electronAPI`).
- No authenticated content is present — this is strictly the pre-sign-in welcome experience.
