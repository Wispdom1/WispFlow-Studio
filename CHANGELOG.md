# Changelog

All notable changes to **WispFlow Studio** will be documented in this file.

## [Unreleased] - Open-Source & Security Hardening

### Security
- Removed all Discord bot integration (`bot-panel.cjs`, `discord.js`, hardcoded credentials, and IPC/UI references).
- Removed hardcoded salts, fallback Firebase URL, and personal HWIDs from `license-manager.cjs`; enabled standalone open-source mode when cloud licensing is unconfigured.
- Replaced unauthenticated Firebase admin operations with Firebase Authentication REST login (`idToken`), token refresh race/logout protections, error redaction (`sanitizeAuthError`), and strict `database.rules.json`.
- Hardened Electron renderer isolation (`webSecurity: true`, `sandbox: true`, `wispflow-media://` custom protocol, `ipc-security.cjs` sender validation, `will-navigate`, and `setWindowOpenHandler`) and added a Content-Security-Policy in `index.html`.
- Added fail-closed Ed25519 + SHA-256 auto-update verification (`update-verifier.cjs`) with `https://` enforcement and temp-directory path validation.
- Added `.env.example` and `cloud-config.example.json` templates; updated `.gitignore` and `electron-builder` packaging rules to exclude `.env`, `cloud-config.json`, `release/`, and `assets/library/`.
- Upgraded `@xenova/transformers` to `@huggingface/transformers` (`4.4.0`), resolving all 5 high-severity production audit vulnerabilities (`npm audit --omit=dev`: 0 vulnerabilities).

### Changed
- Replaced bundled `ffmpeg-static` (GPL-3.0) with external system FFmpeg resolution (`ffmpeg-resolver.cjs` supporting `WISPFLOW_FFMPEG_PATH`, `PATH`, and standard Windows install locations).

### Fixed
- Fixed 18 `react/rules-of-hooks` errors across `SettingsModal.jsx`, `UpdateModal.jsx`, and `SilenceCutModal.jsx` by moving hooks before conditional early returns.
- Fixed HWID instability caused by PowerShell WMI timeouts and volatile network MAC changes by switching `license-manager.cjs` to deterministic Windows Registry and hardware identifiers.

### Added
- Automated unit and security test suite (`37` tests in `tests/` using `node --test`).
- Open-source documentation (`README.md`, `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md`, `SECURITY.md`, `THIRD_PARTY_NOTICES.md`, `OPENAI_APPLICATION.md`), GitHub issue/PR templates, Dependabot config, and GitHub Actions CI workflow.

## [1.1.5] - 2026-11-16

### Fixed
- Implemented Overlay Track Clustering in `render-engine.cjs` to merge non-overlapping PNG/text layers into composite tracks, resolving FFmpeg `Cannot allocate memory` errors on multi-layer 2K/4K exports.
- Improved Windows `.asar` in-app update batch swap reliability with extended process-exit wait and retry logic.
