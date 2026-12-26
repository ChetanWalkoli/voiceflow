# Voiceflow AI — Testing Strategy

## 1. Testing Pyramid

| Layer | Tooling | Scope | Status |
| --- | --- | --- | --- |
| Unit tests | Vitest | Pure functions, Zod schemas, IPC handlers, stores, utilities | Active (Phase 0) |
| Component tests | Vitest + React Testing Library + jsdom | React shell, navigation, theme toggle, UI states | Active (Phase 0) |
| Integration tests | Vitest | Main-process IPC handler + schema contracts, future SQLite repositories | Planned (Phase 1+) |
| E2E / Electron tests | Playwright (`_electron`) | Full packaged/built Electron app launch, IPC roundtrip, widget UX | Planned (Phase 2+) |
| Windows manual tests | Checklist on Windows 10/11 | Global hotkeys, microphone hardware, text insertion into third-party apps | Planned (Phase 2+) |

## 2. Current Test Coverage

### Phase 0
- Shared schema validation (`@voiceflow/shared-schemas`): valid and invalid payloads for `AppInfo`, `AppStatus`, and `PingRequest`/`PingResponse`.
- Main-process IPC handlers: contract responses and Zod rejection on malformed inputs.
- Security defaults: verification that `buildMainWindowOptions` enforces `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`, and strict CSP generation.
- Renderer shell: renders branding, sidebar navigation, dashboard placeholder, application status, and navigates to settings view.

### Feature 1 (Application Lifecycle & Window Management)
- `CleanupManager`: LIFO execution order, duplicate cleanup prevention, error isolation across tasks, ignoring late registrations after completion.
- `WindowManager`: single main-window creation, duplicate window prevention, restore/show/focus on existing window, close/reference clearing, minimize/maximize/restore/dispose operations, and `focusOrCreateMainWindow`.
- `AppLifecycle`: single-instance lock acquired vs. rejected, initialization order (CSP, IPC, main window), `second-instance` and `activate` events, idempotent `before-quit` cleanup, `window-all-closed` Windows quit behavior, and initialization error recovery.

### Feature 2 (SQLite Database & Persistent Settings)
- Shared settings schemas (`@voiceflow/shared-schemas`): complete settings validation, partial update validation, rejection of empty/invalid/unknown keys.
- `DatabaseManager`: directory creation, single-connection reuse, close lifecycle, safe failure without deleting corrupt databases.
- `MigrationRunner`: deterministic ascending execution, no re-application, transactional rollback on failure, rejection of unsupported future schema versions.
- `SettingsRepository`: defaults on empty DB, individual/multi-key updates preserving unrelated values, reset to defaults, rejection of invalid values, persistence across close and reinitialization.
- Settings IPC handlers: `getAll`, `update`, `reset`, and Zod rejection of invalid/arbitrary payloads.
- `AppLifecycle`: verifies LIFO cleanup order (`window` → `ipc` → `database`) and no DB initialization when single-instance lock fails.
- Renderer shell: hydrates settings on startup, persists theme changes, and resets to defaults via typed IPC.

### Feature 3 (System Tray Integration)
- `TrayManager`: initialization, tooltip, left-click restore, visibility-aware `Hide`/`Show` menu switching, `Open`/`Hide`/`Quit` callbacks, duplicate initialization guard, empty-icon/creation error handling, and disposal.
- `WindowManager`: close-to-tray vs. normal close, minimize-to-tray preference, explicit quit bypass, `startHidden` behavior on `ready-to-show`, and visibility change callbacks.
- `AppLifecycle`: tray initialization order, LIFO cleanup (`window` → `tray` → `ipc` → `database`), `startMinimized` with tray success vs. failure fallback, `requestQuit()` intentional quit flag, and single-instance skipping tray creation.

### Feature 4 (Global Keyboard Shortcuts)
- Shared accelerator validation (`@voiceflow/shared-schemas`): accepts valid modifiers+keys, rejects empty/modifier-only/duplicate-modifier/unsupported strings, strict `UpdateShortcutRequestSchema`.
- `ShortcutManager`: init/register, duplicate prevention, disabled startup, invalid rejection, runtime replacement, conflict rollback to previous shortcut, disable/re-enable/same-shortcut, thrown exception handling, and idempotent disposal.
- Shortcuts IPC handlers: valid update persistence, reset to default, failed conflict does NOT persist invalid/unavailable shortcut, malformed/unauthorized payload rejection.
- `SettingsRepository`: default shortcut settings and persistence updates (migration 2 seeds safely via `INSERT OR IGNORE`).
- `AppLifecycle`: verifies LIFO cleanup (`shortcuts` → `window` → `tray` → `ipc` → `database`), startup conflict does not crash app, and `second-instance`/`activate` never re-register shortcuts.
- Renderer Settings UI: displays current shortcut and status badge, enters capture mode and cancels cleanly, triggers reset default.

### Feature 5 (Floating Voice Widget)
- Positioning (`floating-widget-positioning.test.ts`): primary bottom-right work-area defaults, valid primary/secondary stored positions, disconnected monitor fallback, partial/full offscreen/NaN rejection, clamping.
- `FloatingWidgetManager`: secure BrowserWindow options, always-on-top, duplicate prevention, show/hide/toggle/focus/dispose, debounced move persistence, creation failure handling, renderer crash/load failure state (`unavailable`).
- `AppLifecycle`: LIFO cleanup (`shortcuts` → `floating-widget` → `window` → `tray` → `ipc` → `database`), global shortcut routed to widget.
- Renderer `FloatingWidget`: ready state, shortcut hint, hide/open-main actions, live theme sync via `onThemeChanged`, no recording/microphone UI.

### Feature 6 (Microphone & Audio Engine)
- Media permission policy (`media-permissions.test.ts`): trusted `file://`/dev origins vs untrusted denial; audio-only `media` allowed; video/geolocation/notifications denied.
- Audio format (`audio-format.test.ts`): `48kHz` → `16kHz` mono downsampling, Float32 → Int16 PCM clamping, normalized RMS level computation.
- `AudioEngine` (`audio-engine.test.ts`): permission grant (probe tracks stopped), denied permission mapping, `audioinput` enumeration, live capture chunk/level emission, resource cleanup on stop.

### Feature 7 (Deepgram Cloud Speech-to-Text)
- `CredentialManager`: encrypt/decrypt/remove with fake `safeStorage`, refuses plaintext when encryption unavailable, rejects short keys.
- Deepgram config & parser: `nova-3` `linear16` `16kHz` mono URL, `Token` auth header, `Results` (interim/final/`speech_final`), `Metadata`, `Error`, malformed JSON.
- `SpeechSessionManager`: missing API key error, ordered chunk streaming, duplicate start/sequence rejection, bounded backpressure overflow, `validateApiKey` (200/401), finalize on stop.
- Renderer `FloatingWidget`: transcript area, interim/final separation, clear action, theme sync.

### Feature 8 (System-wide Text Insertion)
- `TargetWindowManager`: captures external foreground window, excludes Voiceflow own PID, locked vs dynamic validation, closed/unavailable window handling.
- `ClipboardManager`: snapshots/writes/restores text/HTML/RTF when unchanged, never clobbers concurrent user edits, clears empty snapshot.
- `TextInsertionManager`: inserts finalized English, Hindi Unicode, and Hinglish text; rejects interim/empty/duplicate/cancelled segments; respects `autoInsertEnabled: false`; handles UIPI `SendInput` failure cleanly.

### Feature 9 (Transcription History)
- `packages/shared-schemas/tests/history.test.ts`: strict Zod validation for pagination bounds, search query length, unknown keys, and record IDs.
- `TranscriptionRepository`: insert/retrieve, newest-first pagination, duplicate `(session_id, sequence)` ignoring, case-insensitive escaped `LIKE` search across English/Hindi/Hinglish, delete and missing record handling.
- `TranscriptionHistoryService`: finalized-only persistence, skips interim/empty/duplicate segments, tracks session language, swallows DB errors without crashing active transcription.
- `history-ipc`: validates IPC payloads and delegates to `TranscriptionHistoryService`.
- `HistoryPage`: loads entries, opens detail view, confirmed delete flow, and empty search results state.

### Feature 10 (Offline Speech-to-Text with whisper.cpp)
- `WhisperAudioProcessor`: bounded PCM16 chunk buffering, valid 16 kHz mono WAV encoding, RMS silence detection, cleanup.
- `WhisperModelManager`: GGML magic header & size validation, streaming download progress, deletion, failure cleanup.
- `WhisperProcessManager`: spawns `whisper-cli.exe` with `shell: false`, validated args, duplicate process prevention, non-zero exit handling, dispose kill.

> Note: Automated database tests use isolated temporary directories and never touch the user's real development database. Native module compatibility is additionally verified directly inside Electron (`45.8.2`, Node `24.24.0`, ABI `150`).

## 3. Acceptance Criteria Rules

- Every new feature must include unit tests for business logic and schema validation.
- Bug fixes must include a regression test that fails before the fix and passes after.
- Tests must be deterministic and run cleanly without network access or real API keys.
- CI executes `typecheck`, `lint`, `test`, and `build` on `windows-latest`.

## 4. Windows Manual Verification Checklist (Future OS Features)

- Verify global shortcut registration and conflict handling.
- Verify microphone permission prompt and device switching.
- Verify text insertion across Notepad, VS Code, Chrome, Slack, and Teams.
- Verify offline fallback when network is disconnected.
- Verify clean shutdown with no lingering background processes.
