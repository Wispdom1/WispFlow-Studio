# WispFlow Studio — Security Review

> **Disclaimer:** Security cannot be guaranteed. This review documents the vulnerabilities discovered during static, Electron, Firebase, and release-archive inspections, the mitigations applied locally, and the remaining open risks requiring maintainer action before public release.

## 1. Security Findings & Current Status

1. **Auto-Updater Integrity & Mandatory Ed25519 Signature Verification (`update-verifier.cjs`, `electron.cjs`, `UpdateModal.jsx`, `AdminDevicesModal.jsx`, `license-manager.cjs`) — FIXED (FAIL-CLOSED / DISABLED WITHOUT KEY)**
   - *Why SHA-256 alone was insufficient:* Serving both `downloadUrl` and `sha256` from the same Firebase `updates/latest.json` feed does not protect against a Firebase compromise.
   - *Fix Applied:* Implemented [`update-verifier.cjs`](update-verifier.cjs). `start-in-app-update` and `apply-in-app-update` **require** a trusted Ed25519 public key (`WISPFLOW_UPDATE_PUBLIC_KEY` env var or read-only `update-public-key.pem` inside `app.asar` — never `userData` or `temp`, and never embedding private signing keys).
   - *Fail-Closed Behavior:* When no trusted Ed25519 public key is configured (current default), automatic in-app updates are **safely disabled** (`get-update-capability` returns `{ enabled: false }` and `UpdateModal.jsx` disables auto-download/install, offering only manual browser opening). When a public key *is* configured, both a valid 64-char `sha256` and a valid Ed25519 signature over `wispflow-update:v1:<version>:<sha256>` are mandatory, verified at download time and re-verified on disk via `verifiedUpdateStore.verifyBeforeApply` before execution.

2. **Electron `webSecurity: true`, `sandbox: true` & Full IPC Sender Validation (`electron.cjs`, `ipc-security.cjs`, `src/lib/util.js`, `src/engine/player.js`, `src/components/LibraryPanel.jsx`, `index.html`) — FIXED LOCALLY**
   - *Fix Applied:* Registered privileged `wispflow-media://` protocol with HTTP `Range` (`206 Partial Content`) support, media/font extension allowlisting (`isAllowedMediaFile`), and CORS headers paired with `crossOrigin = 'anonymous'`. Enabled `webSecurity: true`, `sandbox: true`, `will-navigate`, `setWindowOpenHandler`, and a CSP meta tag in `index.html`. Enforced `isTrustedIpcSender(event)` (`ipc-security.cjs`) across all IPC handlers to verify `mainWindow`, `mainFrame`, exact `dist/index.html` path (packaged) or exact `origin` (dev), blocking iframes, spoofed dev origins, closed windows, and external navigations.
   - *Auto-Updater Redirect Safety:* Added `fetchHttpsSafe` (`redirect: 'manual'`) in `electron.cjs` so redirects cannot downgrade `https://` update downloads.

3. **Firebase RTDB Admin Authorization (`license-manager.cjs`, `AdminDevicesModal.jsx`, `electron.cjs`, `preload.cjs`, `database.rules.json`) — IMPLEMENTED LOCALLY (FIREBASE CONSOLE SETUP & DEPLOY REQUIRED BEFORE PRODUCTION)**
   - *Fix Applied:* Replaced unauthenticated admin `fetch()` calls with **Firebase Authentication REST (`identitytoolkit.googleapis.com` + `securetoken.googleapis.com`)** in [`license-manager.cjs`](license-manager.cjs), including concurrent refresh locking (`adminRefreshPromise`), session epoch race-condition protection (`adminSessionEpoch`) on logout/login, and token/header/JSON redaction in `sanitizeAuthError`. Restricts public RTDB device checks to `/devices/$hwid/active.json` (`database.rules.json`) so device `name` and timestamps are readable only by authenticated admins. Client-side HWID no longer grants any cloud read/write authority.
   - *Required Maintainer Actions in Firebase Console (Not Production-Ready Until Completed):*
     1. Enable **Email/Password** provider in **Firebase Console -> Authentication -> Sign-in method**.
     2. Create your admin user in **Authentication -> Users** and copy its `UID`.
     3. In **Realtime Database**, add `/admins/<UID>: true` and deploy [`database.rules.json`](database.rules.json).
     4. Configure `firebaseApiKey` (Web API Key) and `databaseUrl` in your local `cloud-config.json` or `.env` (`WISPFLOW_FIREBASE_API_KEY`, `WISPFLOW_FIREBASE_DB_URL`).

4. **Discord Integration & Leftovers (`bot-panel.cjs`, `bot-panel.bat`, `public/icons.svg`, `.env.example`, `assets/library/`) — CODE REMOVED / MEDIA AWAITING APPROVAL**
   - *Fix Applied:* Deleted `bot-panel.cjs` and `bot-panel.bat`, removed `DISCORD_*` variables from `.env.example`, and removed the unused `<symbol id="discord-icon">` from `public/icons.svg`. Zero Discord packages or runtime code remain.
   - *Awaiting Maintainer Approval:* Local media files `assets/library/audio/Discord Notification.mp3` (8,301 B) and `assets/library/video/Discord Call.mp4` (415,564 B) remain on disk (excluded by `.gitignore` and `package.json` `!assets/library/**`) pending maintainer approval to delete.
   - *Required Maintainer Action:* Revoke the old Discord Bot Token in the Discord Developer Portal if the bot still exists.

5. **Exposed Live `NVIDIA_API_KEY` in `.env` — GITIGNORED (ROTATE IF EVER SHARED)**
   - `.env` is excluded by `.gitignore` and `package.json` (`!.env`, `!.env.*`), and `electron.cjs` no longer forwards `process.env` secrets to `transcribe-worker.cjs`. Rotate `NVIDIA_API_KEY` if ever shared outside this machine.

6. **Legacy Distribution Archives (`release/`) & Stray Executables (`assets/library/`) — AWAITING CLEANUP APPROVAL**
   - Existing `release/` `.asar` archives (`win-unpacked/resources/app.asar` 167,218,601 B; `WispFlow_v1.1.2_Patch.asar` 167,168,807 B; `WispFlow_v1.1.3_Patch.asar` 167,169,413 B; `WispFlow_v1.1.5_Patch.asar` 292,942,743 B), `release/.fix_tmp/`, `assets/library/video/AnyDesk.exe` (8,553,912 B), and `assets/library/video/TeamViewer_Setup_x64.exe` (86,387,776 B) remain on disk awaiting maintainer approval to delete.
   - `package.json` `build.files` now excludes `!assets/library/**`, `!.env`, `!.env.*`, `!cloud-config.json`, and `!release/**`, and `asarUnpack` no longer unpacks `assets/library/**/*`. Do not redistribute old `release/` archives.
