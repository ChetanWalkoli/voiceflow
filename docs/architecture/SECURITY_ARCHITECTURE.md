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

## 4. API Key & Secret Protection (Future Phases)

- Provider API keys (Google Gemini, Deepgram) must **never** be bundled into the desktop renderer or committed to Git.
- Cloud AI requests route through the backend API (`apps/api`, Phase 7+), which holds secrets server-side.
- If a future feature requires storing user-supplied tokens locally on Windows, use Electron `safeStorage` (Windows DPAPI) in the main process only.
- `.env` files are excluded via `.gitignore`. Only `.env.example` templates with placeholder names may be committed.

## 5. Local Data Protection

- Local SQLite database (Phase 1+) will be stored in Electron's per-user `userData` directory.
- Users will be able to delete individual transcripts or clear all history.
- Logs produced by Pino must never contain raw audio buffers, API keys, auth tokens, or full private transcript bodies by default.

## 6. Audio Privacy

- Microphone capture (Phase 2+) starts only on explicit user action (button click or configured shortcut).
- Visual recording state indicator is mandatory whenever audio capture is active.
- Audio buffers are processed in memory or ephemeral temp files deleted immediately after transcription unless the user explicitly enables retention.
- Offline mode (`whisper.cpp`) guarantees audio never leaves the device.

## 7. Permission-Controlled Automation (Future Phase 9)

- Desktop automation actions must use an explicit permission tier:
  1. **Safe / Read-only** — May execute when explicitly requested.
  2. **Reversible write / Clipboard / Text insert** — Allowed during active user-triggered dictation.
  3. **Destructive / System-level / External send** — Always requires explicit human confirmation showing the exact action and target before execution.
- All automated actions must be logged locally with timestamp, trigger, and outcome.
- A kill switch shortcut must immediately abort running workflows.
