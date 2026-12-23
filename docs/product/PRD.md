# Voiceflow AI — Product Requirements Document (PRD)

| Field | Value |
| --- | --- |
| Product | Voiceflow AI |
| Platform | Windows Desktop (Windows 10/11, x64) |
| Status | Phase 0 — Architecture Foundation |
| Last Updated | 2026-12-23 |

## 1. Product Vision

Voiceflow AI is an intelligent, voice-first Windows desktop assistant that enables users to speak naturally inside any Windows application, convert speech into accurate text, refine writing with AI, and eventually execute permission-controlled productivity tasks through voice commands.

## 2. Problem Statement

Knowledge workers, developers, writers, and multilingual professionals (especially English, Hindi, and Hinglish speakers) spend significant time typing repetitive text, switching between apps, fixing grammar, and drafting messages. Existing dictation tools often suffer from:

- Poor accuracy for mixed-language (Hinglish) speech.
- Rigid or slow text insertion across diverse Windows applications.
- No integrated, privacy-conscious AI post-processing for tone and grammar.
- All-or-nothing cloud dependency with no offline fallback.
- Lack of user control when assistants attempt desktop automation.

## 3. Target Users

1. **Software engineers and technical writers** who want fast voice-to-text in editors, terminals, PRs, and documentation.
2. **Multilingual professionals (English / Hindi / Hinglish)** who switch naturally between languages while dictating messages, emails, and notes.
3. **Knowledge workers and students** who want cleaner drafts, quick rewrites, and searchable transcription history.
4. **Privacy-conscious desktop users** who want local-first storage and an offline speech recognition option.

## 4. Product Goals

- **Speed & Fluidity:** Capture speech from anywhere on Windows via a global shortcut and insert cleaned text into the active app with minimal friction.
- **Accuracy & Language Support:** Deliver high-accuracy transcription for English, Hindi, and Hinglish using Deepgram (cloud) and whisper.cpp (offline fallback).
- **Local-First Reliability:** Keep core settings, dictionary, and transcription history locally in SQLite so the app stays responsive and usable offline.
- **AI Writing Assistance:** Offer grammar correction, rewriting, tone adjustment, and selected-text intelligence via Google Gemini routed through a secure backend.
- **Trust & Safety:** Require explicit permission controls before any desktop automation action executes.

## 5. Functional Requirements

> Note: Items below represent the planned product backlog. None of the runtime features are implemented in Phase 0.

| ID | Capability | Priority | Planned Phase |
| --- | --- | --- | --- |
| FR-01 | Secure desktop shell, navigation, theme foundation, typed IPC | P0 | Phase 0 (Current) |
| FR-02 | Local SQLite database, migrations, and repository layer | P0 | Phase 1 |
| FR-03 | Settings management and persistent user preferences | P0 | Phase 1 |
| FR-04 | Microphone discovery, selection, level metering, and audio capture | P0 | Phase 2 |
| FR-05 | Global keyboard shortcuts & system tray integration | P0 | Phase 3 |
| FR-06 | Floating always-on-top voice recording widget | P0 | Phase 3 |
| FR-07 | Cloud STT integration (Deepgram) with streaming/batch modes | P0 | Phase 4 |
| FR-08 | Active-window text insertion into any Windows application | P0 | Phase 4 |
| FR-09 | Transcription history (search, copy, delete, export) | P1 | Phase 5 |
| FR-10 | Personal dictionary and writing preferences | P1 | Phase 5 |
| FR-11 | Offline STT integration (whisper.cpp) and provider fallback | P1 | Phase 6 |
| FR-12 | Backend API service (Node.js/TypeScript) & Gemini AI rewriting/grammar | P1 | Phase 7 |
| FR-13 | Multilingual support tuning (English, Hindi, Hinglish) | P1 | Phase 7 |
| FR-14 | Selected-text intelligence (explain, rewrite, summarize in place) | P2 | Phase 8 |
| FR-15 | AI conversations workspace | P2 | Phase 8 |
| FR-16 | Permission-controlled desktop automation (LangGraph.js workflows) | P2 | Phase 9 |

## 6. Non-Functional Requirements

- **Security:** `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true` where compatible, strict CSP, explicit IPC allowlist, no provider API keys stored in the renderer.
- **Performance:** Cold launch under 3 seconds on modern Windows hardware; responsive UI at 60 FPS; non-blocking main process.
- **Reliability:** Graceful error handling with explicit user-visible states; crash-safe local SQLite writes.
- **Privacy:** Local-first storage of history and dictionary; explicit indicator whenever the microphone is active; zero silent audio uploads.
- **Maintainability:** Strict TypeScript, feature-based folder boundaries, Zod runtime validation at process boundaries, automated CI checks.
- **Accessibility:** Keyboard-navigable shell, clear focus states, semantic HTML, WCAG AA contrast across light and dark themes.
- **Windows Compatibility:** Windows 10 (19041+) and Windows 11, x64 architecture.

## 7. MVP Scope

The initial usable MVP (Phases 0–5) consists of:

1. Desktop shell with settings and local SQLite persistence.
2. Microphone management and audio capture.
3. Global shortcut + floating recording widget + system tray.
4. Cloud speech recognition (Deepgram) with English/Hindi/Hinglish options.
5. Safe text insertion into other Windows applications.
6. Local transcription history and personal dictionary.

Offline STT (`whisper.cpp`), Gemini backend AI intelligence, selected-text actions, conversations, and permission-controlled automation follow in Phases 6–9.

## 8. Primary User Journeys

1. **Quick Dictation:** User presses global hotkey -> floating widget appears -> user speaks -> speech transcribes -> text inserts at cursor in the active app -> entry saves to local history.
2. **Offline Dictation:** Network is unavailable -> app routes audio to local `whisper.cpp` -> user still receives text insertion and history persistence.
3. **AI Cleanup:** User dictates rough Hinglish/English notes -> backend sends text to Gemini with user writing preferences -> polished text is returned and inserted.
4. **Selected-Text Rewrite:** User highlights text in another app -> invokes command -> approves action -> AI proposes rewrite -> user accepts replacement.
5. **History & Dictionary Management:** User searches past transcripts, copies text, or adds custom terms/names to improve future recognition.

## 9. Success Metrics

- End-to-end dictation latency (stop speaking to text inserted) under 2.0s in cloud mode.
- Successful text insertion rate > 98% across target Windows apps (VS Code, Chrome, Notepad, Slack, Teams).
- Zero uncaught exceptions or leaked IPC listeners during soak tests.
- All CI gates (`typecheck`, `lint`, `test`, `build`) green on every pull request.

## 10. Out of Scope (Phase 0)

- Audio recording or microphone access.
- Speech-to-text provider SDK calls.
- Gemini or backend API implementation.
- Global shortcuts, system tray, or floating widget.
- SQLite database schema and persistence.
- Desktop automation or LangGraph workflows.
