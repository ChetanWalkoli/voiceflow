# Voiceflow AI — Milestone 20 Testing Audit

**Audit Date:** 2026-12-31  
**Baseline Commit:** `d36c7d4`

## 1. Automated Verification Summary

- Test framework: **Vitest v5.1.2** + **React Testing Library** + **jsdom**
- Shared package schemas: `packages/shared-schemas/tests/` (5 files)
- Desktop main + renderer tests: `apps/desktop/tests/` (61 files)
- Preload bundle check: `Select-String` confirms `out/preload/index.cjs` only calls `require("electron")`.
- Exact live verification output is attached in the Milestone 20 completion summary after the running baseline pipeline (`task-2273`) finishes.

## 2. Coverage Observations

- **Well-covered areas:**
  - Lifecycle (`CleanupManager`, `WindowManager`, `AppLifecycle`)
  - SQLite persistence & migrations (`Settings`, `History`, `Dictionary`, `Personalization`, `Conversations`, `VoiceCommands`, `CommandDiscovery`, `SpeechIntelligence`)
  - Security basics (`web-security`, `media-permissions`, `credential-manager`, `gemini-credential-manager`)
  - 3-way speech routing isolation (`voice_typing`, `conversation`, `voice_command`)
  - `PendingReviewGate` exact-once hold/correct/dismiss/cleanup
  - Gemini writing 6-operation integration + streaming conversation concurrency
- **Missing high-value tests:**
  1. **TEST-01 (Medium):** Full Playwright Electron (`_electron`) E2E smoke test launching the built desktop app.
  2. **TEST-02 (Low):** Single sequential migration upgrade test (`001 → 015`) with seeded user records across every table.
  3. **TEST-03 (Low):** `ipcMain` sender-origin rejection tests (after `SEC-01` remediation).
  4. **TEST-04 (Low):** Whisper SHA-256 verification failure & partial file cleanup test (after `SEC-02` remediation).
  5. **TEST-05 (Low):** `FloatingWidget` test cleanup of `act(...)` warnings emitted by async mount hydration.

## 3. Performance Note

- Vitest currently creates a `jsdom` environment for all 61 files (~66% of tracked test time). Adding `// @vitest-environment node` to main-process tests in `apps/desktop/tests/main/` will dramatically reduce test duration and CI cost.

## 4. Manual Windows Acceptance Gaps (Not Yet Executed in Automated Session)

1. System tray icon, tooltip, minimize-to-tray, and explicit quit on Windows 10/11.
2. Global hotkey (`Ctrl+Shift+Space`) conflict detection with third-party apps.
3. Live microphone capture, permission prompt, and USB headset disconnect/reconnect.
4. Live Deepgram `nova-3` streaming with English, Hindi, Hinglish, and `keyterm` hints.
5. Live offline `whisper-cli.exe` transcription and cancellation.
6. System-wide text insertion into Notepad, VS Code, Chrome, Slack, Word, and elevated (UIPI) windows.
7. Live low-confidence Deepgram review bar (**Correct** / **Apply** / **Dismiss** / **Add to Dictionary**).
8. Multi-monitor and high-DPI (125% / 150% / 200%) floating widget placement.
9. Live Windows `SpeechSynthesis` voice list and interruption during AI Voice Conversations.
