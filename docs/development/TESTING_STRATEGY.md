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

### Feature 11.1 (Gemini Foundation)
- `packages/shared-schemas/tests/writing.test.ts`: validates all 6 writing operations, rejects empty/whitespace/oversized inputs, invalid tones/languages/models, missing required options, and unknown fields.
- `gemini-models.test.ts`: verifies curated allowlist (`gemini-3.5-flash-lite`, `gemini-3.6-flash`), valid default, and strict rejection of unknown model IDs.
- `gemini-credential-manager.test.ts`: save/read/replace/remove (including idempotent removal), refuses plaintext when encryption unavailable, encryption/decryption failure handling, corrupted/empty file detection, filesystem errors, and zero key leakage.

### Feature 11.2 & 11.3 (Gemini Provider & Writing Service)
- `gemini-provider.test.ts`: verifies `@google/genai` call contract (omitting deprecated sampling params), error sanitization (401/403/404/429/network), abort, timeout, empty output, and zero key/prompt leakage.
- `writing-operation-registry.test.ts`: verifies all 6 operations registered once with no duplicates or unknown IDs.
- `writing-prompt-builder.test.ts`: verifies instruction selection for all 6 ops, English/Hindi/Hinglish handling, delimiter escaping for prompt-injection attempts, and invalid input rejection.
- `writing-response-validator.test.ts`: validates English/Hindi/multiline output and rejects missing/non-string/empty/whitespace/oversized outputs.
- `writing-intelligence-service.test.ts`: end-to-end mocked execution, missing/decrypt-failed credentials, invalid schema, single-request concurrency lock (`WRITING_BUSY`), cancel lifecycle, error propagation, and zero sensitive logging.

### Feature 11.4–11.10 (IPC, Settings, AI Writing Workspace, History & Insertion)
- `writing-ipc.test.ts`: validates credential status/save/validate/remove, curated model list, strict request execution & cancellation, invalid model rejection, and zero key leakage.
- `writing-page.test.tsx`: operation switching, conditional tone options, execute + preview + explicit `insertApprovedText`, and missing-credential banner with disabled button.

### Feature 12 (Personal Dictionary & Vocabulary Intelligence)
- `dictionary-repository.test.ts`: migration `009`, CRUD, normalized duplicate conflict, Unicode/Hindi/alias search, category/enabled filters, JSON import/export duplicate skipping & schema rejection.
- `dictionary-context-builder.test.ts`: Deepgram `keyterm` query params, Whisper bounded `--prompt`, Gemini escaped `<untrusted_dictionary_terms>`, disabled entry exclusion.
- `dictionary-ipc.test.ts`: strict Zod validation for CRUD and rejection of invalid categories/unknown fields.
- `dictionary-page.test.tsx`: list rendering, Add Word flow, and inline confirmed deletion.

### Feature 13 (Context-Aware Writing & Personalization)
- `personalization-repository.test.ts`: migration `011`, privacy-conscious defaults (`applicationContextEnabled: false`), preference update/reset, custom context CRUD, duplicate name rejection (case-insensitive including built-ins), max 10 limit, 2,000-char combined rules limit, deleted default context fallback to `general`, v10 → v11 upgrade preserving `personal_dictionary` rows, migration idempotency.
- `writing-context-resolver.test.ts`: disabled personalization returns `''`, saved preferences for `general`, explicit context precedence, XML closing-tag escaping, combined rules character cap.
- `personalization-ipc.test.ts`: strict Zod validation, unknown field rejection, and delegation for preference/context IPC handlers.
- `personalization-writing-integration.test.ts`: all 6 Gemini operations (`grammar`, `rewrite`, `tone`, `translate`, `summarize`, `expand`) with mocked `GeminiProvider`, explicit option override, manual context override, dictionary terminology preservation, disabled personalization, untrusted delimiter boundary, cancel/concurrency lock.
- `personalization-section.test.tsx`: built-in contexts display, rule limits, rule toggle/edit/delete, custom context confirmed deletion.

### Feature 14 (AI Voice Conversations)
- `conversation-repository.test.ts`: migration `012` idempotency, conversation CRUD, escaped search, auto-title, ordered messages, cascade delete, TTS settings persistence.
- `conversation-service.test.ts`: streaming reply deltas, multi-turn bounded context, untrusted delimiter separation, single active request lock (`CONVERSATION_BUSY`), cancellation, missing API key handling.
- `conversation-ipc.test.ts`: strict Zod validation, unknown field rejection, TTS rate bounds.
- `conversations-page.test.tsx`: empty state, send message & render response, safe unavailable `BrowserTtsService` handling, stale utterance callback token guard.
- `speech-routing-isolation.test.ts`: single microphone ownership (`voice_typing` vs `conversation`), actionable conflict errors, safe handoff after release, strict routing isolation preventing conversation transcripts from reaching `TextInsertionManager` / `TranscriptionHistoryService`, late audio chunk rejection, idempotent `dispose()`.

### Feature 15 (Application-Aware Writing Context)
- `app-aware-writing.test.ts`: case-insensitive basename categorization, path/unknown rejection, own-PID exclusion, closed-window rejection, disabled toggle skips detection, provider failure fallback, manual override precedence, zero executable/PID/category leakage into Gemini prompt blocks.

### Feature 16 (Voice Commands & Desktop Assistant Actions)
- `voice-commands.test.ts`: Unicode/punctuation/whitespace normalization, duplicate ID & ambiguous alias detection, migration `013` idempotency, default-disabled guard, duplicate request rejection, unknown command refusal, spoken feedback toggle.
- `speech-routing-isolation.test.ts`: 3-way routing isolation (`voice_typing`, `conversation`, `voice_command`), `voice_command` → `conversation` conflict rejection, safe `voice_command` → `voice_typing` handoff after release.
- `floating-widget.test.tsx`: `Command` button disabled guard (no mic session started) and enabled `purpose: 'voice_command'` activation.

### Feature 17 (Smart Command Discovery & Personalized Suggestions)
- `command-discovery.test.ts`: migration `014` idempotency, privacy-conscious defaults (usage tracking OFF), English/Hinglish/Devanagari aliases, duplicate/built-in collision/unknown command rejection, alias resolution via `VoiceCommandService`, opt-in usage tracking & clearing, deterministic route-aware suggestions.
- `command-discovery-page.test.tsx`: command search, category filter, empty state, personal alias creation and confirmed deletion.

### Feature 18 (Voice Intelligence & Adaptive Speech Recognition)
- `speech-intelligence.test.ts`: migration `015` idempotency, honest provider capabilities (`whisper-local` has no invented confidence/streaming), Unicode/Devanagari/Hinglish/URL/email preservation, safe word-boundary dictionary replacements, disabled normalization passthrough, interim passthrough, confidence classification (`high`/`review`/`unavailable`), Deepgram `keyterm` URL encoding, overlapping longest-phrase rules.
- `floating-widget.test.tsx`: low-confidence Deepgram review indicator, inline manual correction, optional `Add to Dictionary`, and zero fabricated review warnings for Whisper.
- `pending-review-gate.test.ts`: exact-once main-process insertion & history gating for low-confidence Deepgram segments, immediate pass-through for high-confidence / Whisper / missing confidence, duplicate Apply/Dismiss prevention, stale session reset and shutdown cleanup.

### Milestone 21 (Integration & Reliability Hardening)
- `ipc-sender-guard.test.ts`: `SEC-01` & `SEC-03` — valid packaged/dev origins, sibling prefix rejection, encoded path traversal rejection, `mainWindowOnly` blocking `widget.html` from `conversation:*`.
- `error-boundary.test.tsx`: `REL-02` — route and compact widget error containment, hidden stack details, retry recovery.
- `migrations-full-chain.test.ts`: `DB-01` — fresh `001 → 015`, idempotent re-run, FK cascade across reopen, seeded v9 → v15 upgrade preservation, rollback on failing migration.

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
