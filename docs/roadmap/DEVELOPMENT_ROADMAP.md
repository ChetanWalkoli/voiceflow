# Voiceflow AI — Development Roadmap

Features are delivered strictly one phase at a time, with independent verification and approval before moving to the next phase.

| Phase | Name | Scope | Status |
| --- | --- | --- | --- |
| **Phase 0** | **Project Initialization & Architecture Foundation** | pnpm monorepo, Electron + React + Vite + TypeScript strict setup, secure main/preload/renderer isolation, typed IPC foundation, minimal app shell, linting, formatting, Vitest, documentation, ADRs | **Completed** |
| **Feature 1** | **Electron Application Lifecycle & Window Management** | `AppLifecycle`, `WindowManager`, `CleanupManager`, single-instance lock, duplicate window prevention, activation, renderer load failure logging, idempotent shutdown cleanup | **Completed** |
| **Feature 2** | **SQLite Database & Persistent Settings** | `better-sqlite3` (N-API prebuild), `DatabaseManager`, versioned `MigrationRunner`, `SettingsRepository`, typed settings IPC/preload, Zustand hydration & persistence | **Completed** |
| **Feature 3** | **System Tray Integration** | `TrayManager`, `tray-menu.ts`, `tray-config.ts`, brand PNG tray icon (`extraResources`), `minimizeToTray`, `startMinimized`, explicit quit bypass, LIFO tray cleanup | **Completed** |
| **Feature 4** | **Global Keyboard Shortcuts** | `ShortcutManager`, migration `002`, Zod accelerator validation, runtime replace with rollback, conflict reporting, Settings UI capture/status, LIFO cleanup | **Completed** |
| **Feature 5** | **Floating Voice Widget** | Separate frameless `BrowserWindow`, `FloatingWidgetManager`, display-bounds positioning, migration `003` position persistence, tray/shortcut integration, theme sync | **Completed** |
| **Feature 6** | **Microphone & Audio Engine** | Strict audio-only permission policy, `AudioEngine` (`16kHz` mono PCM16 chunks + RMS level), migration `004`, Settings microphone selector, widget capture controls | **Completed** |
| **Feature 7** | **Deepgram Cloud Speech-to-Text** | BYOK `safeStorage` `CredentialManager`, `DeepgramProvider` (`nova-3` WebSocket), `SpeechSessionManager`, bounded backpressure, live interim/final transcript UI, migration `005` | **Completed** |
| **Feature 8** | **System-wide Text Insertion** | In-process Win32 FFI (`koffi` → `user32.dll`), `TargetWindowManager`, `ClipboardManager`, `TextInsertionManager` (dedupe, Unicode, UIPI handling), migration `006`, Settings UI | **Completed** |
| **Feature 9** | **Transcription History** | Migration `007` (`transcription_history`), `TranscriptionRepository`, `TranscriptionHistoryService`, escaped SQLite search, pagination, typed `history:*` IPC/preload, History UI (detail, copy, confirmed delete) | **Completed** |
| **Feature 10** | **Offline Speech-to-Text (`whisper.cpp`)** | `WhisperModelManager` (official Hugging Face GGML downloads, real progress, cancellation, GGML validation), `WhisperAudioProcessor` (bounded PCM16→WAV, silence detection), `WhisperProcessManager` (`shell: false`), `WhisperLocalProvider`, migration `008`, Settings UI | **Completed** |
| **Feature 11.1** | **Gemini Foundation (Writing Intelligence)** | Shared writing types & Zod schemas, curated `gemini-models.ts` registry (`gemini-3.5-flash-lite`, `gemini-3.6-flash`), DPAPI `GeminiCredentialManager` (`gemini.enc`), unit tests | **Completed** |
| **Feature 11.2** | **Gemini SDK Provider** | Installed `@google/genai`, externalized in `electron.vite.config.ts`, `GeminiProvider` (DI client factory, `abortSignal`, timeout, error sanitization, omits deprecated sampling params), mocked unit tests | **Completed** |
| **Feature 11.3** | **Writing Business Logic Layer** | `WritingOperationRegistry`, `WritingPromptBuilder` (delimited untrusted text), `WritingResponseValidator`, `WritingIntelligenceService` (single active request, cancel, zero persistence/logging), mocked unit tests | **Completed** |
| **Feature 11.4–11.10** | **Gemini IPC, Settings, AI Writing UI, History & Insertion** | Typed `writing:*` IPC/preload, `insertion:insert-approved-text`, `GeminiSection` Settings UI, `WritingPage` (6 ops, preview, copy, regenerate, cancel, explicit insert), History detail `"Improve with AI"` handoff, tests & docs | **Completed** |
| **Feature 12** | **Personal Dictionary & Vocabulary Intelligence** | Migration `009` (`personal_dictionary`), `DictionaryNormalizer`, `DictionaryRepository`, `DictionaryContextBuilder`, `DictionaryService` (CRUD, JSON import/export via native dialogs), Deepgram `keyterm`, Whisper `--prompt`, Gemini `<untrusted_dictionary_terms>`, Dictionary UI, History handoff | **Completed** |
| **Feature 13** | **Context-Aware Writing & Personalization** | Migration `011` (`writing_preferences`, `custom_writing_contexts`), 10 built-in contexts, `PersonalizationRepository`, `PersonalizationService`, `buildPersonalizationBlock` (`<untrusted_writing_context>`), typed `personalization:*` IPC/preload, Settings personalization UI, AI Writing context selector | **Completed (Pending Approval)** |
| Phase 1 | Local Database & Settings | SQLite (`better-sqlite3`), migration runner, repository layer, persistent settings IPC & UI | Pending |
| Phase 2 | Microphone & Audio Management | Device enumeration, permission handling, audio capture pipeline, live level meter | Pending |
| Phase 3 | Global Shortcuts, System Tray & Floating Widget | Configurable global hotkeys, Windows tray icon, always-on-top recording widget | Pending |
| Phase 4 | Cloud Speech Recognition & Text Insertion | Deepgram integration (streaming/batch), safe active-window text insertion on Windows | Pending |
| Phase 5 | Transcription History & Personal Dictionary | Searchable history, copy/delete/export, custom vocabulary & replacement rules | Pending |
| Phase 6 | Offline Speech Recognition | `whisper.cpp` local binary integration, model management, automatic offline fallback | Pending |
| Phase 7 | Backend API & Gemini AI Writing Intelligence | Node.js/TypeScript backend (`apps/api`), Google Gemini grammar/rewrite, English/Hindi/Hinglish tuning | Pending |
| Phase 8 | Selected-Text Intelligence & AI Conversations | Capture/transform selected text in other apps, persistent AI conversation workspace | Pending |
| Phase 9 | Permission-Controlled Desktop Automation | LangGraph.js workflows, tiered approval dialogs, local audit log, kill switch | Pending |
| Phase 10 | Packaging, Auto-Update & Release Hardening | `electron-builder` Windows installer, code signing readiness, crash reporting, E2E suite | Pending |
