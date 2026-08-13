# Collaborative Cloud IDE — Desktop Application

Pre-sign-in welcome screen for the Collaborative Cloud IDE Electron desktop app.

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
