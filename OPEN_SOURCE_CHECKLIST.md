# WispFlow Studio — Open-Source Release Checklist

## Completed Locally
- [x] Completely removed Discord integration (`bot-panel.cjs`, `bot-panel.bat`, `DISCORD_*` env vars, unused `discord-icon` in `public/icons.svg`) and verified zero Discord packages or runtime code references remain.
- [x] Implemented mandatory Ed25519 + SHA-256 verification (`update-verifier.cjs`) and fail-closed auto-update disablement when no trusted Ed25519 public key (`WISPFLOW_UPDATE_PUBLIC_KEY` or bundled `update-public-key.pem`) is configured.
- [x] Replaced `webSecurity: false` with `webSecurity: true`, `sandbox: true`, and privileged `wispflow-media://` protocol with HTTP `Range` support and media extension allowlisting.
- [x] Removed hardcoded XOR salts, fallback Firebase URL, and personal HWIDs from `license-manager.cjs`; enabled standalone open-source mode when cloud licensing is unconfigured.
- [x] Updated `package.json` `build.files` / `asarUnpack` to exclude `assets/library/**`, `.env`, `.env.*`, `cloud-config.json`, and `release/**`.
- [x] Implemented Firebase Authentication REST sign-in/refresh (`license-manager.cjs`, `AdminDevicesModal.jsx`, `electron.cjs`, `preload.cjs`) so all admin RTDB operations require a verified Firebase `idToken` and `/admins/{uid} === true` rather than client-side HWIDs.
- [x] Prepared strict Firebase Realtime Database rules template in `database.rules.json` (not deployed).
- [x] Added `.env.example` and `cloud-config.example.json` with safe placeholders only; updated `.gitignore`.
- [x] Fixed all 18 `react/rules-of-hooks` errors (`npm run lint` exits 0).
- [x] Added automated unit and attack-scenario tests under `tests/` (`npm test` passes: 31/31), and verified `app.asar` packaging exclusions (`!assets/library/**`, `!.env`, `!cloud-config.json`, `!release/**`).
- [x] Added MIT [`LICENSE`](LICENSE) (`Copyright (c) 2026 Wispdom`) and removed `ffmpeg-static` from `package.json` `dependencies` and `electron-builder` packaging in favor of external validated FFmpeg resolution (`ffmpeg-resolver.cjs`).

## Open / Maintainer Actions Required Before Publishing
- [ ] **Revoke Old Discord Token & Rotate Keys:** Revoke the removed Discord Bot Token in Discord Developer Portal if the bot still exists; rotate `NVIDIA_API_KEY` if ever shared.
- [ ] **Approve Cleanup of Legacy Files:** Approve deleting `assets/library/video/AnyDesk.exe`, `assets/library/video/TeamViewer_Setup_x64.exe`, `assets/library/audio/Discord Notification.mp3`, `assets/library/video/Discord Call.mp4`, and legacy `release/` `.asar` / `.exe` / `.fix_tmp/` files before packaging fresh releases.
- [ ] **Configure & Deploy Firebase Auth + `database.rules.json` (Required Before Production Cloud Use):** In Firebase Console, enable Email/Password Auth, create an admin user, add `/admins/<UID>: true` in RTDB, deploy `database.rules.json`, and configure `firebaseApiKey` + `databaseUrl` locally.
- [ ] **Configure Ed25519 Release Signing Key (If Using In-App Auto-Update):** Generate an offline Ed25519 keypair and ship only the public key (`update-public-key.pem` or `WISPFLOW_UPDATE_PUBLIC_KEY`) in production builds; otherwise auto-update remains safely disabled.
- [ ] **Verify Interactive Desktop GUI:** Run `npm run desktop` locally to manually verify `wispflow-media://` video/audio playback, seek, Canvas preview, Chroma Key, Whisper transcription, and 1080p/2K/4K FFmpeg export.
- [ ] **Run `npm audit` Online:** Run `npm audit` in a networked environment to check for dependency advisories.
- [x] **Fill Copyright Holder in `LICENSE`:** `Copyright (c) 2026 Wispdom` set in `LICENSE` and `author: "Wispdom"` in `package.json`.
- [ ] **Stage & Verify First Commit Files:** Run `git status` and confirm `.env`, `cloud-config.json`, `release/`, and `assets/library/` are excluded before creating your first commit and pushing to GitHub.
- [ ] **Build Public History Before OpenAI Application:** Push to a public GitHub repo, publish a clean initial release, and maintain active commits/issues before submitting `OPENAI_APPLICATION.md` to `https://openai.com/form/codex-for-oss/`.
