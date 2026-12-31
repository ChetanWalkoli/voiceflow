# Voiceflow AI — Milestone 22: Windows Installer & Production Packaging

**Date:** 2026-12-31  
**Baseline Commit:** `d3ac42a` (plus uncommitted Milestone 21 & 22 working tree changes)  
**Target:** Windows 10/11 x64 (`nsis`, per-user, non-elevated)

---

## 1. Packaging Architecture & Directory Layout

| Category | Location | Contents |
| --- | --- | --- |
| Application install directory | `%LOCALAPPDATA%\Programs\Voiceflow AI` (user-selectable via NSIS wizard) | `Voiceflow AI.exe`, Electron runtime, `Uninstall Voiceflow AI.exe` |
| Packaged app bundle | `<installDir>\resources\app.asar` (+ `app.asar.unpacked`) | `out/main/index.js`, `out/preload/index.cjs`, `out/renderer/**`, production deps (`better-sqlite3`, `koffi`, `@google/genai`, `pino`, `ws`) |
| Packaged extra resources | `<installDir>\resources\` | `tray-icon.png`, `bin\whisper\whisper-cli.exe`, `whisper.dll`, `ggml*.dll`, `MANIFEST.json` |
| Persistent user data | `%APPDATA%\Voiceflow AI` (`app.getPath('userData')`) | SQLite database, encrypted credentials (`secrets/deepgram.enc`, `secrets/gemini.enc`), logs, downloaded Whisper models (`models/whisper/`) |
| Temporary audio files | `%TEMP%` (`os.tmpdir()`) | Ephemeral `voiceflow-whisper-<uuid>.wav` files deleted in `finally` |

No persistent user data, databases, credentials, or logs are placed inside the installation directory.

---

## 2. Electron Builder Configuration

File: `apps/desktop/electron-builder.yml`

- `appId`: `com.voiceflow.ai.desktop`
- `productName`: `Voiceflow AI`
- `npmRebuild: false` — `better-sqlite3@13.2.0` and `koffi` ship ABI-stable N-API prebuilds (`win32-x64.node`), avoiding unnecessary `node-gyp` / Visual Studio Build Tools dependency during packaging.
- `files`: includes only `out/**/*` and `package.json`; explicitly excludes `**/*.map`, `**/*.ts`, `**/*.env*`, `**/tests/**`, `**/*.db*`, `**/*.sqlite*`, and `**/*.log`.
- `extraResources`:
  - `resources/tray-icon.png` → `tray-icon.png`
  - `resources/bin/whisper` → `bin/whisper` (`*.exe`, `*.dll`, `MANIFEST.json` only)
- `win`:
  - Target: `nsis`, arch: `x64`
  - Artifact: `${productName}-${version}-win-x64-setup.${ext}`
- `nsis`:
  - `oneClick: false`
  - `perMachine: false` (per-user install, no admin required)
  - `allowElevation: false`
  - `allowToChangeInstallationDirectory: true`
  - `createDesktopShortcut: true`
  - `createStartMenuShortcut: true`
  - `shortcutName: Voiceflow AI`
  - `deleteAppDataOnUninstall: false` (preserves user data by default)

Build command (`apps/desktop/package.json`):

```powershell
pnpm --filter @voiceflow/desktop package:win
```

---

## 3. Whisper Runtime Packaging (`REL-01`)

- **Source:** `ggml-org/whisper.cpp` v1.9.6 Windows x64 (`https://github.com/ggml-org/whisper.cpp/releases/tag/v1.9.6`)
- **License:** MIT
- **Bundled minimal CPU subset (13 files, 11.14 MB):** `whisper-cli.exe`, `whisper.dll`, `ggml.dll`, `ggml-base.dll`, and CPU dispatch DLLs (`ggml-cpu-*.dll`). Excludes `llama.dll`, `parakeet.dll`, `SDL2.dll`, and unrelated test/server binaries.
- **Provenance manifest:** `apps/desktop/resources/bin/whisper/MANIFEST.json` records SHA-256 digests for every bundled file.
- **Path resolution (`resolveWhisperBinaryPath`):**
  - Packaged (`app.isPackaged === true`): checks `process.resourcesPath/bin/whisper/whisper-cli.exe` first, then `userData/bin/whisper/whisper-cli.exe`.
  - Development (`app.isPackaged === false`): checks `<appPath>/resources/bin/whisper/whisper-cli.exe` first, then `resourcesPath`, then `userData`.
  - Never falls back to `PATH`.
- **Execution safety:** fixed argument list, `shell: false`, `windowsHide: true`, bounded timeout, and deterministic cleanup on shutdown.

---

## 4. Whisper Model Integrity Verification (`SEC-02`)

Official SHA-256 digests sourced from the Hugging Face LFS API (`https://huggingface.co/api/models/ggerganov/whisper.cpp/tree/main`):

| Model | File | Size (bytes) | Pinned SHA-256 |
| --- | --- | --- | --- |
| `tiny` | `ggml-tiny.bin` | `77,691,713` | `be07e048e1e599ad46341c8d2a135645097a538221678b7acdd1b1919c6e1b21` |
| `base` | `ggml-base.bin` | `147,951,465` | `60ed5bc3dd14eea856493d334349b405782ddcaf0028d4b5df4088345fba2efe` |
| `small` | `ggml-small.bin` | `487,601,967` | `1be3a9b2063867b937e64e2ec7483364a79917e157fa98c5d94b5c1fffea987b` |

Enforcement in `WhisperModelManager` and `WhisperLocalProvider`:

- Downloads are blocked if a model lacks a valid 64-char hex `expectedSha256`.
- Streamed chunks are hashed concurrently into a `.part` file.
- After download, both GGML header magic (`0x67676d6c`) and constant-time SHA-256 (`crypto.timingSafeEqual`) are verified before atomic rename to the final `.bin` path.
- Any mismatch, truncation, HTTP failure, or abort deletes `.part` and never exposes an unverified model.
- Before Whisper launches, `verifyModelIntegrity(modelId)` verifies the installed file (with an in-memory `(size, mtimeMs, sha256)` cache to avoid re-hashing unchanged large models every session).

---

## 5. Produced Artifact Verification

- **Artifact:** `apps/desktop/release/Voiceflow AI-0.1.0-win-x64-setup.exe`
- **Size:** `136,016,718` bytes (`129.72 MB`)
- **SHA-256:** `fdceaebf97bca0a030e29a55b577c2bac72ca561193746b04674f2260e554f0e`
- **Bundled Whisper check:** `release\win-unpacked\resources\bin\whisper\whisper-cli.exe --version` → `whisper.cpp version: 1.9.6` (Exit 0)
- **Leak scan:** No `.env`, `.db`, `.sqlite`, `.log`, `.enc`, `.map`, `.pem`, or `.key` files found in `release\win-unpacked`.
- **Preload sandbox check:** `out/preload/index.cjs` only calls `require("electron")`.

---

## 6. Installation, Upgrade & Uninstall Behavior

- **Fresh Install:** Per-user NSIS wizard under `%LOCALAPPDATA%\Programs\Voiceflow AI`, Start Menu + Desktop shortcuts, no admin elevation required.
- **Upgrade:** Replaces binaries in install directory while leaving `%APPDATA%\Voiceflow AI` untouched (SQLite DB, migrations, personal dictionary, history, conversations, encrypted credentials, and preferences preserved).
- **Uninstall:** Removes binaries and shortcuts; preserves `%APPDATA%\Voiceflow AI` (`deleteAppDataOnUninstall: false`).

---

## 7. Security & Windows Limitations

- **Code signing:** No EV/OV signing certificate is configured, so Windows SmartScreen will display an "Unknown publisher" warning on downloaded installers.
- **App icon:** Default Electron icon is currently used (`apps/desktop/resources/icon.ico` 256×256 multi-res icon not yet added; recommended for the UI/UX redesign).
- **UIPI:** Standard non-elevated Voiceflow AI cannot inject text into elevated (Administrator) Windows apps.
- **Clean VM / Sandbox testing:** Clean install, in-place upgrade, and uninstall were **not** executed in a separate Windows Sandbox/VM in this session. Complete the manual checklist below before external release.

---

## 8. Manual Windows Acceptance Checklist

- [ ] Fresh install on a clean Windows 10/11 standard user profile (no admin prompt).
- [ ] First launch opens main window, floating widget, and system tray icon.
- [ ] Global shortcut toggles recording; settings persist across restarts.
- [ ] SQLite initializes in `%APPDATA%\Voiceflow AI`; DPAPI credential storage works.
- [ ] Deepgram live transcription, Whisper offline detection (zero manual binary setup), model download with SHA-256 verification, and Gemini AI Writing work.
- [ ] Re-run installer over existing test profile and verify settings, history, dictionary, conversations, and credentials persist.
- [ ] Uninstall removes program files and shortcuts while preserving `%APPDATA%\Voiceflow AI`.
