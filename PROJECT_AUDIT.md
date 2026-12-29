# WispFlow Studio — Project Audit Report

## 1. Overview & Architecture
- **Product:** WispFlow Studio (`wispflow` v1.1.5)
- **Languages & Frameworks:** JavaScript (ESM in `src/`, CommonJS in root `.cjs` modules), React 19 (`19.2.8`), Tailwind CSS 4 (`4.3.3`), Electron (`44.9.0`), Vite (`8.3.0`).
- **Build & Packaging:** Vite frontend bundler (`dist/`), `electron-builder` (`26.18.0`) for Windows `portable` and `nsis` targets (`release/`).
- **Version Control:** Local Git repository initialized on `main` (0 commits; no remote configured or pushed yet).
- **Discord Integration:** **Completely removed** (`bot-panel.cjs`, `bot-panel.bat`, and unused `discord-icon` in `public/icons.svg` deleted; `.env.example` cleaned; zero Discord packages in `package.json` or `package-lock.json`).

## 2. Core Modules
- **Electron Main & Preload:**
  - `electron.cjs`: BrowserWindow lifecycle (`webSecurity: true`, `sandbox: true`, `contextIsolation: true`, `nodeIntegration: false`), custom `wispflow-media://` protocol with HTTP `Range` support, `contextBridge` IPC handlers, project save/load/autosave, media probing, waveform extraction, local Whisper worker orchestration, and fail-closed Ed25519 + SHA-256 verified in-app updater (`update-verifier.cjs`).
  - `preload.cjs`: Allowlisted `window.electronAPI` (`invoke`, `on`, `pathForFile`).
- **Rendering & Media:**
  - `render-engine.cjs`: FFmpeg filter-graph builder supporting `1080p`, `2K QHD`, `4K UHD`, hardware encoders (`NVENC`, `QSV`, `AMF`, `libx264`), and Overlay Track Clustering for non-overlapping PNG/text layers.
  - `transcribe-worker.cjs`: Isolated forked Node worker running `@xenova/transformers` (`Xenova/whisper-*`) for offline speech-to-text.
- **Frontend (`src/` — 34 files):**
  - `src/engine/player.js`: Real-time HTML5 Canvas 2D preview engine with A/B video slot pooling, CORS-enabled `wispflow-media://` loading, and Cinema Mode resolution/clarity support.
  - `src/lib/`: Shared pure-JS timeline, layout, color look, motion, text rasterization, silence detection, shortcut, and export serialization modules.
  - `src/components/`: 13 React components including `Timeline.jsx`, `Monitors.jsx`, `Inspector.jsx`, `LeftPanel.jsx`, `LibraryPanel.jsx`, `ExportModal.jsx`, `SilenceCutModal.jsx`, `TranscribeModal.jsx`, `SettingsModal.jsx`, `UpdateModal.jsx`, `ActivationModal.jsx`, and `AdminDevicesModal.jsx`.
- **Developer Tools:**
  - `keygen.cjs`: CLI license key generator.
  - `scripts/nim.cjs`: Optional NVIDIA NIM CLI helper.

## 3. Licensing & Third-Party Notices
- See [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md) for the full dependency license inventory and FFmpeg bundled vs. separate-executable licensing analysis.
- **Critical Finding:** `ffmpeg-static` (`5.3.0`) bundles `ffmpeg.exe` (`6.1.1-essentials_build-www.gyan.dev`) compiled with `--enable-gpl --enable-version3 --enable-static` (**GPL-3.0-or-later**). Distributing pre-built installers/portables that bundle `ffmpeg.exe` triggers GPLv3 distribution obligations.
- A `LICENSE` file has **not** been added yet (awaiting maintainer approval).

## 4. Verification Status
- **`npm run build`:** Exit code `0` (`dist/` built cleanly).
- **`npm run lint` (`oxlint`):** Exit code `0` (`0` errors, `139` warnings across `48` files).
- **`npm test`:** Exit code `0` (`31` passed, `0` failed, `0` skipped across all 8 test suites in `tests/`).
- **Packaging Verification (`electron-builder --dir` with local `electronDist`):** Verified generated `app.asar` (6,884 entries) excludes `.env`, `cloud-config.json`, `assets/library/`, `release/`, `bot-panel.cjs`, `AnyDesk.exe`, and `TeamViewer_Setup_x64.exe`, while including `update-verifier.cjs` and `ipc-security.cjs`. Full NSIS `.exe` installer packaging requires online icon-tool/NSIS cache access outside the sandbox.
- **`render-engine.cjs` & `ffmpeg-static`:** `ffmpeg.exe -version` (`6.1.1`) and `detectEncoders` (`libx264`, `h264_nvenc`) passed with exit code `0`.
- **`npm audit`:** Failed in offline/sandboxed environment (`getaddrinfo ENOTFOUND registry.npmjs.org`); run `npm audit` online before publishing.
- **Interactive Electron GUI:** Not launched interactively in this headless session; manual verification via `npm run desktop` is required for live GUI playback/export confirmation.

## 5. Remaining Technical Debt
- `src/App.jsx` (~72 KB) and `src/components/Inspector.jsx` (~79 KB) remain large and would benefit from future modularization.
- Firebase Console setup & deployment of `database.rules.json` (enabling Email/Password Auth and adding `/admins/<UID>: true`) is still required before production cloud use.
- `oxlint` reports 138 non-blocking warnings.
