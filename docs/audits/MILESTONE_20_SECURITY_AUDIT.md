# Voiceflow AI — Milestone 20 Security Audit

**Audit Date:** 2026-12-31  
**Baseline Commit:** `d36c7d4`

## 1. Electron Security Posture (Verified)

| Control | Status | Evidence |
| --- | --- | --- |
| `contextIsolation: true` | **PASS** | `window-manager.ts`, `floating-widget-config.ts` |
| `nodeIntegration: false` | **PASS** | `window-manager.ts`, `floating-widget-config.ts` |
| `sandbox: true` | **PASS** | Both windows; preload bundle only calls `require("electron")` |
| `webSecurity: true` | **PASS** | `window-manager.ts` |
| Strict CSP | **PASS** | `web-security.ts` (`default-src 'self'`, `script-src 'self'` in prod, `object-src 'none'`, `frame-ancestors 'none'`) |
| Navigation & popup guards | **PASS** | `setWindowOpenHandler` denies all; `will-navigate` restricts to `file://` or dev origin |
| Audio-only permission handler | **PASS** | `media-permissions.ts` denies video/camera, geolocation, notifications, clipboard, untrusted origins |
| Credential encryption | **PASS** | DPAPI `safeStorage` (`deepgram.enc`, `gemini.enc`); refuses plaintext fallback |
| Whisper subprocess safety | **PASS** | `spawn(..., { shell: false, windowsHide: true })`, fixed validated args |

## 2. Security Findings

| ID | Severity | Finding | Evidence | Recommended Remediation |
| --- | --- | --- | --- | --- |
| **SEC-01** | **Medium** | IPC handlers do not validate `event.senderFrame` origin or restrict `conversation:*` channels to the main window. | `apps/desktop/src/main/ipc/register-handlers.ts` | Add a shared `assertTrustedSender(event, allowedDevOrigin)` helper and restrict privileged channels by window role. |
| **SEC-02** | **Medium** | Whisper GGML model downloads check magic header (`0x67676d6c`) and 1 MB floor, without SHA-256 checksum verification. | `apps/desktop/src/main/services/speech/whisper/whisper-model-manager.ts` | Pin verified SHA-256 digests from official `ggerganov/whisper.cpp` releases and verify before atomic rename. |
| **SEC-03** | **Low** | `isTrustedRendererOrigin()` accepts any `file://` origin prefix rather than strictly matching the packaged renderer path. | `apps/desktop/src/main/security/media-permissions.ts` | Compare `file://` pathname prefix against the resolved `app.getAppPath()` renderer directory. |
| **SEC-04** | **Informational** | `Win32Bridge.getProcessBasename()` uses `PROCESS_QUERY_LIMITED_INFORMATION` (`0x1000`) and returns lowercase basename only — minimal privilege, no title or content read. | `apps/desktop/src/main/insertion/win32-bridge.ts` | No change required; preserve narrow scope. |

## 3. Confirmed Privacy Guarantees

- Zero background microphone capture or wake-word listening.
- Zero raw audio persistence on disk.
- Zero screenshots, OCR, keylogging, or clipboard monitoring.
- Zero automatic Gemini requests or transcript uploads.
- Personalization, command aliases, dictionary terms, and conversation content are wrapped in escaped untrusted XML boundaries inside `contents`, never inside privileged `systemInstruction`.
- No API keys, prompts, transcripts, or clipboard contents are logged.
- `applicationContextEnabled` defaults to `false`; executable names and PIDs never reach Gemini.
