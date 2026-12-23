# Voiceflow AI — Data Architecture

## 1. Local-First Data Strategy

Voiceflow AI treats the user's Windows desktop machine as the **primary source of truth** for core application data. The application must remain fast and usable even when offline or before a cloud account exists.

## 2. Local Database — SQLite (Planned: Phase 1)

Engine: `SQLite` via `better-sqlite3` running exclusively in the Electron **main process**.

> Note: `better-sqlite3` is intentionally not installed in Phase 0 to avoid unnecessary native rebuild overhead before database implementation begins.

Planned responsibilities:
- **Settings** — Theme, language preferences, selected microphone, shortcut bindings, STT provider preference.
- **Transcriptions / History** — Timestamp, source language, raw transcript, AI-refined transcript, provider used, duration, target app metadata (optional).
- **Personal Dictionary** — Custom terms, spellings, replacements, casing rules, and domain vocabulary.
- **Writing Preferences** — Tone presets, formatting rules, English/Hindi/Hinglish preferences.
- **AI Conversations (Phase 8+)** — Threads, messages, references to source transcripts.
- **Automation Audit Log (Phase 9+)** — Action type, approval status, execution result, timestamp.
- **Schema Migrations** — Versioned forward migrations executed safely on app startup.

Renderer access pattern:
- Renderer never touches SQLite directly.
- All reads/writes cross typed IPC channels validated with Zod.

## 3. Cloud Database — MongoDB (Planned: Future Sync Phase)

When optional cloud accounts and multi-device sync are introduced, the Node.js backend (`apps/api`) will use **MongoDB** for:
- User accounts, profiles, and auth sessions.
- Optional synced settings, dictionary entries, and writing preferences.
- Optional encrypted/user-opted-in history sync.
- Usage metering and plan entitlements (if applicable).

MongoDB will **not** replace SQLite on the desktop; it complements it for account-level and cross-device capabilities.

## 4. Data Ownership

| Data Category | Primary Owner | Cloud Copy |
| --- | --- | --- |
| App settings & shortcuts | Local SQLite | Optional sync (opt-in) |
| Personal dictionary | Local SQLite | Optional sync (opt-in) |
| Raw audio recordings | Ephemeral / Not persisted by default | Never uploaded for storage |
| Transcription history | Local SQLite | Optional sync (opt-in) |
| Provider API keys | Backend env / Secrets manager | Never sent to client |
| Automation audit log | Local SQLite | Never synced unless requested |

## 5. Future Synchronization Rules

When cloud sync is introduced:
- Sync must be explicitly opt-in per data category.
- Every syncable record will carry a stable UUID, `updatedAt` UTC timestamp, and soft-delete tombstone (`deletedAt`).
- Last-write-wins with conflict logging for simple preference/dictionary records; append-only merging for history items.
- Offline edits queue locally and synchronize automatically once connectivity returns.
