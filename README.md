<div align="center">
  <img src="public/logo.png" alt="WispFlow Studio Logo" width="96" />
  <h1>WispFlow Studio</h1>
  <p><strong>A multi-track desktop video editor built with Electron, React, HTML5 Canvas, and FFmpeg.</strong></p>
  <p>
    <a href="https://github.com/Wispdom1/WispFlow-Studio/actions/workflows/ci.yml"><img src="https://github.com/Wispdom1/WispFlow-Studio/actions/workflows/ci.yml/badge.svg" alt="CI" /></a>
    <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-green.svg" alt="License: MIT" /></a>
  </p>
</div>

---

## Overview

**WispFlow Studio** is a Windows-focused desktop video editing application designed for creators who want a fast, local-first timeline editor without cloud lock-in or subscription fees. It combines a real-time HTML5 Canvas preview engine with a native FFmpeg rendering pipeline, local Whisper speech-to-text transcription, and hardware-accelerated encoding options.

## Implemented Features

- **Multi-Track Timeline Editor** (`src/components/Timeline.jsx`):
  - Dedicated tracks for Video (`V1`), Overlay / Text / Image (`V2`), FX / Picture-in-Picture Zoom (`FX`), and Audio (`A1`), plus custom track creation.
  - Clip splitting, trimming, ripple delete, duplication, snapping, undo/redo history, and real-time audio waveform rendering.
- **Real-Time Canvas Preview & Cinema Mode** (`src/engine/player.js`, `src/components/Monitors.jsx`):
  - Dual Source/Output monitor mode or single Output monitor mode.
  - Fullscreen Cinema Mode (`F`) with selectable `1080p FHD`, `2K QHD`, and `4K UHD` preview resolutions and live clarity boost.
  - Direct on-canvas drag, scale, rotation, and magnetic center-snap guides for video, text, image, and PIP zoom overlays.
- **Aspect Ratios & Layout Modes** (`src/lib/project.js`, `src/lib/layout.js`):
  - Desktop & PC (`16:9`, `4:3`, `2.35:1`, `2:1`, `1.85:1`) and Phone & Square (`9:16`, `1:1`, `3:4`, `4:5`, `5.8"`).
  - Standard freeform layout, Camera + Game split layout, and Cinematic Blurred Background mode.
- **Visuals, Color & Chroma Key** (`src/lib/looks.js`, `src/components/Inspector.jsx`):
  - Color grading controls (brightness, contrast, saturation, temperature, sharpen), preset looks, screen shake, flash effects, and multi-color Chroma Key.
  - Animated text overlays, custom font loading, and motion presets (`src/lib/motion.js`, `src/lib/textRaster.js`).
- **Audio & AI Tools** (`src/lib/silence.js`, `transcribe-worker.cjs`):
  - **Silence Cut (`SilenceCutModal.jsx`)**: Waveform-based silence detection and automated jump-cut splitting.
  - **Local Auto-Subtitles (`TranscribeModal.jsx`, `transcribe-worker.cjs`)**: Offline speech-to-text transcription running in an isolated worker process via `@huggingface/transformers` (`Xenova/whisper-*` models).
- **FFmpeg Export Engine** (`render-engine.cjs`, `src/components/ExportModal.jsx`):
  - `1080p`, `2K QHD`, and `4K UHD` export at `24`, `30`, or `60 FPS` with `CPU (x264)` and hardware encoder detection (`NVENC`, `QSV`, `AMF`).
  - Overlay Track Clustering in `render-engine.cjs` to merge non-overlapping PNG/text layers into composite tracks, preventing FFmpeg filter-graph memory exhaustion on complex timelines.
- **Customizable Keyboard Shortcuts & Project Auto-Save** (`src/lib/shortcuts.js`, `electron.cjs`):
  - Remappable shortcuts, preset profiles, `.wispflow` project save/load, and automatic crash-recovery autosave.

## Technology Stack

- **Desktop Shell:** Electron (`44.x`)
- **Frontend UI:** React (`19.x`), Tailwind CSS (`4.x`), Lucide React
- **Build & Tooling:** Vite (`8.x`), `oxlint`, `electron-builder`, Node.js built-in test runner (`node --test`)
- **Media & Rendering:** External system **FFmpeg** (resolved via `ffmpeg-resolver.cjs`), HTML5 Canvas 2D
- **Local Speech-to-Text:** `@huggingface/transformers` (Whisper ONNX worker)

## System Requirements

- **Operating System:** Windows 10 / Windows 11 (64-bit) — primary supported target for Electron packaging and FFmpeg integration
- **CPU / RAM:** Multi-core x64 processor and at least 8 GB RAM recommended (16 GB+ recommended for 2K/4K multi-layer exports)
- **GPU (Optional):** NVIDIA (NVENC), Intel (QSV), or AMD (AMF) GPU for hardware-accelerated encoding; CPU (`libx264`) works out of the box
- **FFmpeg (External Prerequisite):** Required for media probing, waveform extraction, thumbnail generation, Whisper audio extraction, and MP4 export. WispFlow does **not** bundle FFmpeg binaries. Install via `winget install Gyan.FFmpeg` (or download from [ffmpeg.org](https://ffmpeg.org/download.html)) and ensure `ffmpeg` is on your `PATH`, or set `WISPFLOW_FFMPEG_PATH`.
- **Development Runtime:** Node.js 20+ (tested on Node 24) and npm 10+

## Screenshots

> _Screenshots will be added prior to or alongside the first public release._

| View | Planned Preview |
|---|---|
| **Main Editor & Multi-Track Timeline** | `docs/screenshots/editor-timeline.png` *(placeholder)* |
| **Fullscreen Cinema Mode (`1080p` / `2K` / `4K`)** | `docs/screenshots/cinema-preview.png` *(placeholder)* |
| **Export & Silence Cut Modals** | `docs/screenshots/export-silence.png` *(placeholder)* |

## Installation & Development

```bash
# 1. Clone the repository
git clone https://github.com/Wispdom1/WispFlow-Studio.git
cd WispFlow-Studio

# 2. Install dependencies
npm install

# 3. (Optional) Copy environment template
cp .env.example .env

# 4. Run in desktop development mode (Vite + Electron)
npm run desktop
```

### Other Useful Scripts

```bash
npm run dev           # Start Vite dev server only
npm run build         # Build production frontend bundle into dist/
npm run lint          # Run oxlint across the repository
npm test              # Run automated unit tests (node --test)
npm run pack:portable # Package portable Windows executable
npm run pack:setup    # Package Windows NSIS installer
```

## Configuration

WispFlow runs in **open-source standalone mode** by default when no cloud configuration is provided.

- Copy `.env.example` to `.env` if you want to configure optional settings (such as `WISPFLOW_REQUIRE_LICENSE`, `WISPFLOW_FIREBASE_DB_URL`, `WISPFLOW_UPDATE_PUBLIC_KEY`, or `NVIDIA_API_KEY` for `scripts/nim.cjs`).
- Copy `cloud-config.example.json` to `cloud-config.json` only if you are deploying your own Firebase Realtime Database for device management and update feeds. **Never commit `.env` or `cloud-config.json` with private URLs or credentials.**
- **Security Note on Legacy Releases:** Any pre-existing local archives under `release/` built prior to open-source hardening must **not** be redistributed publicly, as they contain legacy `cloud-config.json` metadata and local `assets/library/` files. Always build fresh packages from the hardened source tree.

## Network Connections & Privacy

WispFlow Studio is local-first and collects **no** built-in analytics or usage telemetry. In standard open-source builds, external network requests occur only in these cases:

- **Google Fonts (`index.html`):** Loads `Inter` and `JetBrains Mono` stylesheets/fonts from `fonts.googleapis.com` and `fonts.gstatic.com` at UI startup.
- **Hugging Face (`transcribe-worker.cjs`):** Downloads the selected `Xenova/whisper-*` ONNX model (`Apache-2.0`) on demand only when the user runs local auto-subtitling for the first time (cached locally afterward).
- **Optional Firebase RTDB / Auth (`license-manager.cjs`):** Disabled by default in standalone open-source mode; active only if you configure your own `cloud-config.json` or `WISPFLOW_FIREBASE_DB_URL`.

## Whisper / ONNX Transcription Setup

WispFlow Studio supports offline speech-to-text auto-subtitling via [`transcribe-worker.cjs`](transcribe-worker.cjs) powered by `@huggingface/transformers` (`4.4.0`) and ONNX Runtime (`onnxruntime-node` / `onnxruntime-web`):

- **Allowed Models:** `tiny`, `base`, `small`, and `medium` (mapped to `Xenova/whisper-<size>` with `q8` quantization).
- **Audio Extraction Prerequisite:** Requires an external `ffmpeg` binary (`PATH` or `WISPFLOW_FFMPEG_PATH`) to extract mono 16 kHz PCM audio from the source clip before inference.
- **Model Cache & Offline Usage:** Models are downloaded on demand on first use into Electron's `userData/whisper-cache` directory (and reused offline afterward).
- **Model Licensing:** Whisper model weights are not bundled in this repository or in installers. Upstream OpenAI Whisper weights are MIT-licensed; see [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) for model and dependency notice details.

## Roadmap

### Completed
- Multi-track timeline with clip split, trim, ripple delete, undo/redo, and audio waveforms
- Real-time Canvas 2D preview with Cinema Fullscreen mode (`1080p` / `2K` / `4K`)
- FFmpeg export pipeline with Overlay Track Clustering (`render-engine.cjs`)
- Waveform-based silence detection & jump-cut tool
- Isolated local Whisper transcription worker (`transcribe-worker.cjs`)
- Automated unit tests (`node --test`) and CI workflow
- Hardened Electron renderer isolation (`webSecurity: true`, `sandbox: true`, `wispflow-media://` protocol) and fail-closed Ed25519 + SHA-256 auto-update verification (`update-verifier.cjs`)
- Firebase Authentication REST admin session & `idToken`-authenticated RTDB operations (`license-manager.cjs`, `AdminDevicesModal.jsx`, `database.rules.json`)

### In Progress
- Expanding unit and integration test coverage for `render-engine.cjs` and `silence.js`

### Planned
- Keyframe animation editor for position, scale, rotation, and opacity
- Audio EQ, noise reduction, and multi-track ducking
- Cross-platform Linux and macOS build targets
- Project media relinking and proxy generation for 4K+ source footage

### Future Improvements
- WebGPU / hardware-accelerated preview shader pipeline
- Plugin API for custom transitions and text animations
- Collaborative project file diffing and template export

## Known Limitations

- **Windows-First Target:** Packaging and FFmpeg desktop integration currently target Windows x64 (`portable` and `nsis`); macOS and Linux builds are not yet verified.
- **Interactive GUI Testing:** Automated tests (`npm test`, 37 tests) cover timeline, layout, silence detection, licensing, Firebase Auth logic, IPC sender checks, `@huggingface/transformers` worker compatibility, external FFmpeg resolution, and Ed25519 update verification, while full interactive Electron GUI playback/export still requires manual verification via `npm run desktop`.
- **Optional Cloud Admin Mode:** If deploying optional Firebase Realtime Database device/update management, you must configure Firebase Authentication (`/admins/<UID>: true`) and deploy `database.rules.json` in your own Firebase Console.
- **Auto-Update Disabled by Default:** In-app automatic updates remain safely disabled unless a trusted Ed25519 public key (`WISPFLOW_UPDATE_PUBLIC_KEY` or `update-public-key.pem`) is configured.
- **External FFmpeg Requirement:** Video/audio probing, waveform extraction, Whisper audio pre-processing, and MP4 export require an external system `ffmpeg` binary (`PATH` or `WISPFLOW_FFMPEG_PATH`). Canvas preview playback works independently.

## Contributing

Contributions are welcome! Please read [CONTRIBUTING.md](CONTRIBUTING.md) and [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md) before opening a pull request.

## Security

If you discover a security vulnerability, please review [SECURITY.md](SECURITY.md) and report it responsibly rather than opening a public issue.

## License

WispFlow Studio source code is licensed under the [MIT License](LICENSE) (`Copyright (c) 2026 Wispdom`). Maintained by **Wispdom**. See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) for third-party dependency notices and external FFmpeg details.
