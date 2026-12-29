# Third-Party Notices & License Inventory

WispFlow Studio's own source code is licensed under the **MIT License** ([`LICENSE`](LICENSE)).
This document lists third-party npm dependencies and external tool notices.

---

## 1. Runtime Dependencies (`package.json`)

| Package | Version | License | Notes |
|---|---|---|---|
| `@huggingface/transformers` | `4.4.0` | **Apache-2.0** | Local Whisper ONNX speech-to-text pipeline (`transcribe-worker.cjs`). |
| `onnxruntime-node` / `onnxruntime-web` | `1.31.1` | **MIT** | Transitive ONNX runtime used by `@huggingface/transformers`. |
| `react` / `react-dom` | `19.2.8` | **MIT** | UI framework. |
| `lucide-react` | `1.59.0` | **ISC** | Icon set. |
| `tailwindcss` / `@tailwindcss/vite` | `4.3.3` | **MIT** | CSS framework (transitive `lightningcss` uses **MPL-2.0**). |

## 2. Development & Packaging Dependencies

| Package | Version | License | Notes |
|---|---|---|---|
| `electron` | `44.9.0` | **MIT** | Desktop application runtime (Chromium + Node.js). |
| `electron-builder` | `26.18.0` | **MIT** | Windows installer / portable packager. |
| `sharp` | `0.35.6` / `0.32.6` | **Apache-2.0** | Transitive image processing (`@huggingface/transformers` runtime / `electron-builder` packaging). |
| `@img/sharp-win32-x64` / `@img/sharp-win32-*` | `0.35.6` | **Apache-2.0 AND LGPL-3.0-or-later** | Windows native `sharp` binding (`sharp-win32-x64-0.35.6.node`) and bundled `libvips` DLLs (`libvips-42.dll`, `libvips-cpp-8.18.8.dll`). |
| `@img/sharp-libvips-*` | `1.3.5` | **LGPL-3.0-or-later** | Prebuilt `libvips` shared libraries used by `sharp` on non-Windows/cross-platform targets. |
| `vite` | `8.3.4` | **MIT** | Frontend build tool and dev server. |
| `@vitejs/plugin-react` | `6.1.1` | **MIT** | React plugin for Vite. |
| `oxlint` | `1.81.0` | **MIT** | Linter. |
| `concurrently` | `10.0.6` | **MIT** | Dev script runner. |
| `wait-on` | `9.5.1` | **MIT** | Dev server readiness helper. |

## 3. External FFmpeg Architecture & License Considerations

- **No Bundled FFmpeg Binary:** `ffmpeg-static` has been removed from `package.json` `dependencies` and `electron-builder` packaging (`build.files` / `asarUnpack`). WispFlow Studio resolves a user-installed external `ffmpeg` binary at runtime via [`ffmpeg-resolver.cjs`](ffmpeg-resolver.cjs) (`WISPFLOW_FFMPEG_PATH`, system `PATH`, or standard Windows install directories).
- **Why This Matters:** Pre-built `ffmpeg-static` binaries are compiled with `--enable-gpl --enable-version3` (**GPL-3.0-or-later**). By not bundling `ffmpeg.exe` into WispFlow distributions, WispFlow avoids redistributing a GPLv3 FFmpeg binary in its installers.
- **Important Caveat:** Any external FFmpeg binary installed by the user remains governed by its own license (GPLv3 or LGPLv2.1+). Furthermore, other npm dependencies (such as `lightningcss` under **MPL-2.0** and `@huggingface/transformers` under **Apache-2.0**) carry their own notice/copyleft terms that apply to those respective components.

## 4. Local Media Assets (`assets/library/`)

- `assets/library/` is excluded from version control via `.gitignore` and excluded from `electron-builder` packaging (`!assets/library/**`). It must **not** be committed to an open-source repository.

## 5. Whisper / ONNX Model Weights

- **Not Bundled:** WispFlow Studio does **not** bundle Whisper model weights in its source repository or release installers.
- **On-Demand Download & Licenses:** When a user triggers local auto-subtitling, `transcribe-worker.cjs` downloads the selected `Xenova/whisper-*` ONNX model (`tiny`, `base`, `small`, or `medium`) from Hugging Face into the user's local cache directory (`%APPDATA%/WispFlow/whisper-cache` or `userData/whisper-cache`).
  - Converted ONNX model repositories (`Xenova/whisper-*` on Hugging Face) are licensed under **Apache-2.0**.
  - Upstream OpenAI Whisper code and original weights (`openai/whisper`) are licensed under the **MIT License**.
  - Users and redistributors are responsible for reviewing the model card and repository terms on Hugging Face before use.

## 6. Binary Distribution Notes for `sharp` / `libvips` (`LGPL-3.0-or-later`)

- Source-only distributions of WispFlow Studio (such as this GitHub repository without `node_modules/`) do not include `sharp` or `libvips` binaries.
- Packaged Windows Electron installers/executables include `node_modules/@img/sharp-win32-x64/lib/libvips-42.dll`, `libvips-cpp-8.18.8.dll`, and `sharp-win32-x64-0.35.6.node`. Because `libvips` is licensed under **LGPL-3.0-or-later**, binary redistributors must preserve the `sharp` / `libvips` copyright and LGPLv3 notices, provide access to or offer the corresponding `libvips` source code as required by LGPLv3, and keep `libvips` dynamically replaceable (e.g., via `asarUnpack` rather than locking DLLs inside a read-only `app.asar`).
