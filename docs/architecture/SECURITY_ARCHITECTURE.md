# Voiceflow AI — Security Architecture

## 1. Security Posture

Voiceflow AI processes sensitive user data: microphone audio, spoken transcripts, clipboard contents, selected text, and eventually desktop automation commands. Security is enforced by default from Phase 0.

## 2. Electron Hardening (Implemented in Phase 0)

Every `BrowserWindow` is configured with:

- `contextIsolation: true` — Renderer scripts cannot access preload internals or Electron globals.
- `nodeIntegration: false` — No `require`, `fs`, `child_process`, or Node globals in the renderer.
- `sandbox: true` — Chromium renderer sandbox enabled.
- `webSecurity: true` — Same-origin policy enforced.
- `allowRunningInsecureContent: false` — Mixed content blocked.
- Strict Content Security Policy (CSP) enforced via HTTP response headers and HTML meta tag:
  - `default-src 'self'`
  - `script-src 'self'`
  - `style-src 'self' 'unsafe-inline'` (minimal for Vite dev/CSS custom properties; tighten in production if needed)
  - `img-src 'self' data:`
  - `connect-src 'self'` (dev mode permits Vite HMR localhost websocket only in development)
  - `object-src 'none'`
  - `base-uri 'self'`
  - `frame-ancestors 'none'`
- Navigation guard blocking `will-navigate` to untrusted origins.
- Popup guard denying `setWindowOpenHandler` for arbitrary URLs.

## 3. IPC Security

- Explicit channel allowlist (`IPC_CHANNELS`) shared between main and preload.
- Generic `ipcRenderer.invoke(channel, ...args)` is **never** exposed.
- Every IPC handler validates incoming arguments with Zod before executing logic.
- Error messages returned over IPC avoid leaking internal stack traces or filesystem paths.
- Preload validates responses before returning them to the renderer.

## 4. API Key & Secret Protection (Feature 7 — BYOK)

- Provider API keys (Deepgram) must **never** be bundled into the desktop renderer, Vite `VITE_*` variables, SQLite plaintext fields, logs, or committed to Git.
- For the current desktop development stage, **Feature 7 implements BYOK (Bring Your Own Key)** encrypted exclusively inside Electron's main process using `safeStorage` (Windows DPAPI) and stored at `<userData>/secrets/deepgram.enc` (`0o600` mode).
- If `safeStorage.isEncryptionAvailable()` is `false`, saving fails with an explicit error and **never** falls back to plaintext.
- Saved keys are never returned to the renderer; only `{ configured, encryptionAvailable }` status is exposed.
- Future production architecture will route cloud AI/STT requests through an authenticated backend (`apps/api`) issuing short-lived provider credentials.
- `.env` files are excluded via `.gitignore`. Only `.env.example` templates with placeholder names may be committed.

## 5. Local Data Protection

- Local SQLite database (Phase 1+) will be stored in Electron's per-user `userData` directory.
- Users will be able to delete individual transcripts or clear all history.
- Logs produced by Pino must never contain raw audio buffers, API keys, auth tokens, or full private transcript bodies by default.

## 6. Audio Privacy & Media Permissions (Feature 6)

- Electron main process installs a strict session permission policy (`src/main/security/media-permissions.ts`):
  - Approves **only** audio-only `media` requests from trusted origins (`file://` or the dev server origin).
  - Denies video/camera, geolocation, notifications, clipboard, and any untrusted origin.
- Microphone capture starts only on explicit user action (`Start Mic` in the floating widget or `Request Permission` in Settings).
- Visual capturing state and live RMS level meter are shown whenever capture is active.
- Audio chunks (`16kHz` mono `Int16Array` PCM) remain strictly in memory — no raw audio is written to disk or sent to any external service in Feature 6.
- All `MediaStreamTrack`s, audio nodes, and `AudioContext` instances are stopped/closed on stop, hide, unmount, `beforeunload`, and `pagehide`.

## 7. System-wide Text Insertion Security (Feature 8)

- Uses **in-process Win32 FFI (`koffi` → `user32.dll`)** inside Electron's main process only — **zero PowerShell, CMD, shell scripts, or external executables**.
- Strictly scoped to foreground inspection (`GetForegroundWindow`, `GetWindowTextW`, `GetWindowThreadProcessId`, `IsWindow`), focus restoration (`SetForegroundWindow`), and a single controlled `Ctrl+V` paste (`SendInput`).
- Always excludes Voiceflow's own process ID (`process.pid`) as an insertion target.
- Never attempts to bypass Windows UIPI (elevated Administrator targets may block synthetic input).
- Never logs transcript content or clipboard content, never persists clipboard contents, and never interprets recognized speech as executable commands.
- Restores the previous clipboard snapshot **only if** the clipboard still holds the exact text Voiceflow wrote.

## 8. Permission-Controlled Automation (Future Phase 9)

- Desktop automation actions must use an explicit permission tier:
  1. **Safe / Read-only** — May execute when explicitly requested.
  2. **Reversible write / Clipboard / Text insert** — Allowed during active user-triggered dictation.
  3. **Destructive / System-level / External send** — Always requires explicit human confirmation showing the exact action and target before execution.
- All automated actions must be logged locally with timestamp, trigger, and outcome.
- A kill switch shortcut must immediately abort running workflows.
