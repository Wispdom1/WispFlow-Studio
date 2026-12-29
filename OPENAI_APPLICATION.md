# OpenAI Codex for Open Source — Application Package & Readiness Guide

Official application form: [https://openai.com/form/codex-for-oss/](https://openai.com/form/codex-for-oss/)
Program overview: [https://developers.openai.com/community/codex-for-oss](https://developers.openai.com/community/codex-for-oss)

> **Honest Qualification Status:** **Pre-Public Release (Blocked on GitHub Auth & Public Push).**
> WispFlow Studio (`v1.1.5`) is currently a local project with an initialized `main` branch (`0` commits), an **MIT `LICENSE`** (`Copyright (c) 2026 Wispdom`), no public GitHub repository URL yet, and `0` public stars, downloads, or external contributors. Complete the **Pre-Submission Checklist** below before submitting the form.

---

## 1. Fields You Must Fill In Yourself (Do Not Fabricate)

| Form Field | Status / What You Must Provide |
|---|---|
| **First & Last Name** | Your real name |
| **ChatGPT Account Email** | Your valid ChatGPT account email (for benefit provisioning) |
| **OpenAI Organization ID** | Optional / required if requesting API credits — copy from your OpenAI Platform Organization Settings (do not invent) |
| **Public GitHub Profile URL** | `https://github.com/Wispdom1` (ensure profile is public) |
| **Public Repository URL** | `https://github.com/Wispdom1/WispFlow-Studio` (must be created and made public first) |
| **Maintainer Role** | **Primary maintainer** |
| **Real Usage / Stars / Downloads** | Currently **0** (pre-release). Publish first and report only real observed metrics. |

---

## 2. Ready-to-Paste English Form Drafts (`<= 500` Characters Each)

### A. Why does this repository qualify? (`<= 500` chars)
*(Character count: 472)*

```text
WispFlow Studio is a local-first, multi-track desktop video editor built with Electron, React, HTML5 Canvas, and FFmpeg. It solves subscription and cloud-upload lock-in for creators by providing real-time previewing, 1080p/2K/4K FFmpeg rendering (with Overlay Track Clustering to prevent filter-graph OOM), waveform silence jump-cutting, and offline Whisper ONNX subtitling. I am the primary maintainer preparing WispFlow's first public open-source release.
```

**Türkçe Açıklama:** Projenin ne olduğunu, hangi sorunu çözdüğünü (abonelik ve bulut bağımlılığı olmadan yerel kurgu, FFmpeg bellek optimizasyonu, sessizlik kesme, çevrimdışı Whisper altyazı) ve ilk açık kaynak sürümüne hazırlanan birincil geliştirici rolünüzü 500 karakter sınırının altında net biçimde özetler.

### B. How will you use API credits for your project? (`<= 500` chars)
*(Character count: 469)*

```text
As sole maintainer, Codex will accelerate high-leverage engineering work: (1) expanding unit and integration tests for render-engine.cjs FFmpeg filter graphs, silence detection, and Electron IPC security; (2) refactoring large React modules (App.jsx, Inspector.jsx) into testable components; (3) adding cross-platform Linux/macOS packaging and CI checks; and (4) triaging issues and reviewing community PRs as WispFlow transitions to public open-source maintenance.
```

**Türkçe Açıklama:** API kredilerinin ve Codex erişiminin gerçek iş akışlarınızda nerede kullanılacağını (FFmpeg render/IPC testleri, büyük React bileşenlerinin bölünmesi, Linux/macOS paketleme ve PR/issue incelemeleri) 500 karakter içinde somut örneklerle açıklar.

### C. Optional Additional Context / Ecosystem Impact (`<= 500` chars)
*(Character count: 451)*

```text
WispFlow Studio combines a pure-JS timeline/layout engine shared between live Canvas 2D preview and FFmpeg export, an isolated Whisper ONNX worker, and a hardened Electron IPC/media protocol architecture. Open-sourcing this codebase gives independent creators a transparent, subscription-free editor and gives Electron/FFmpeg developers a practical reference for local-first multimedia and on-device AI desktop tooling.
```

---

## 3. Comprehensive Application Reference (10 Core Sections)

### 1. Project Overview
WispFlow Studio is a local-first, multi-track desktop video editor for Windows built with Electron (`44.x`), React (`19.x`), Tailwind CSS (`4.x`), HTML5 Canvas 2D, external FFmpeg, and `@huggingface/transformers` (`4.4.0`) for offline Whisper ONNX speech-to-text transcription.

### 2. Maintainer Role
Independent creator and **Primary Maintainer**, responsible for architecture, Electron/FFmpeg integration, security hardening, release engineering, issue triage, and pull request review.

### 3. Why This Project Matters
Many creators face recurring subscriptions, cloud-upload requirements, or opaque proprietary editors for routine timeline editing, jump-cut silence removal, and subtitling. WispFlow Studio keeps media local on the user's machine while delivering hardware-accelerated encoding and on-device AI captions.

### 4. Main Technical Features
- Multi-track timeline (`V1`, `V2`, `FX`, `A1`, custom tracks) with split, trim, ripple delete, undo/redo, and audio waveforms (`src/components/Timeline.jsx`).
- Real-time Canvas 2D preview & Fullscreen Cinema Mode (`1080p` / `2K` / `4K`, dual or single monitor) (`src/engine/player.js`, `src/components/Monitors.jsx`).
- FFmpeg export pipeline (`render-engine.cjs`) with `NVENC`/`QSV`/`AMF`/`x264` and Overlay Track Clustering to prevent filter-graph OOM on complex 2K/4K exports.
- Waveform-based silence detection & jump-cut (`src/lib/silence.js`).
- Isolated local Whisper ONNX transcription worker (`transcribe-worker.cjs`) using `@huggingface/transformers`.

### 5. Open-Source Contribution Strategy
Prepared with `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md`, `SECURITY.md`, `THIRD_PARTY_NOTICES.md`, GitHub Issue templates (Bug Report & Feature Request), Pull Request template, Dependabot weekly dependency PRs, and GitHub Actions CI (`npm ci`, `npm audit --omit=dev`, `npm run lint`, `npm test`, `npm run build`).

### 6. Security and Maintenance Practices
- Electron renderer hardening (`webSecurity: true`, `sandbox: true`, `contextIsolation: true`, `wispflow-media://` custom protocol, `ipc-security.cjs` sender validation).
- Fail-closed Ed25519 + SHA-256 auto-updater (`update-verifier.cjs`).
- External FFmpeg resolution (`ffmpeg-resolver.cjs`, no GPL binary bundled in source/installers).
- Zero production dependency vulnerabilities (`npm audit --omit=dev`: `0` vulnerabilities) and `37` passing automated tests (`node --test`).

### 7. Current Project Status
- **Version:** `1.1.5` (pre-public release).
- **Public Traction:** `0` GitHub stars, `0` public downloads, `0` external contributors (not yet pushed publicly).
- **Verification:** `npm ci`, `npm audit --omit=dev` (`0` vulnerabilities), `npm run build`, `npm run lint` (`0` errors, `142` warnings), and `npm test` (`37/37` passing) all verified locally. Interactive Electron GUI playback/export is tested manually.

### 8. Planned Roadmap
- Expand unit and integration tests for `render-engine.cjs` and `silence.js`.
- Modularize large UI components (`App.jsx`, `Inspector.jsx`) for maintainability and testability.
- Add keyframe animation editing, audio EQ/ducking, and cross-platform Linux/macOS packaging.

### 9. Why Codex Support Would Help
As a solo maintainer transitioning WispFlow Studio to public open-source maintenance, Codex accelerates test coverage expansion, safe refactoring of large React/Electron modules, cross-platform build setup, and community PR/issue triage.

### 10. Planned API Credit Usage
- Writing regression tests for FFmpeg filter graphs, silence intervals, and IPC security boundaries.
- Assisting with structured refactoring of `App.jsx` and `Inspector.jsx`.
- Generating cross-platform CI/packaging improvements and reviewing incoming community PRs.

---

## 4. Mandatory Pre-Submission Checklist
- [x] `LICENSE` updated with `Copyright (c) 2026 Wispdom` and `package.json` `author` set to `Wispdom`.
- [ ] Configure Git author (`user.name` = `Wispdom`, `user.email` = GitHub noreply email) and GitHub authentication.
- [ ] Create the initial commit and push to a **public** `WispFlow-Studio` repository on `main`.
- [ ] Publish an initial clean `v1.1.5` release tag (without legacy `release/` binaries or secrets) and verify CI runs on GitHub Actions before submitting at [https://openai.com/form/codex-for-oss/](https://openai.com/form/codex-for-oss/).
