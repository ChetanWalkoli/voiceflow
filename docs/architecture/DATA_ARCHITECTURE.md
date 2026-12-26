# Voiceflow AI — Data Architecture

## 1. Local-First Data Strategy

Voiceflow AI treats the user's Windows desktop machine as the **primary source of truth** for core application data. The application must remain fast and usable even when offline or before a cloud account exists.

## 2. Local Database — SQLite (Implemented: Feature 2)

Engine: `SQLite` via `better-sqlite3` (`^13.2.0`) running exclusively in the Electron **main process**.

### Native Module Compatibility (Windows / Electron)
- `better-sqlite3@13.2.0` uses **Node-API (`node-addon-api`)** and ships a universal `win32-x64.node` prebuild inside its npm tarball.
- It loads cleanly in both system Node.js (`v26.12.0`, ABI `147`) and Electron (`45.8.2`, Node `24.24.0`, ABI `150`) with **no Visual Studio C++ Build Tools, Python, or `@electron/rebuild` required**.
- `better-sqlite3` is set to `false` under `allowBuilds` in `pnpm-workspace.yaml` so pnpm uses the shipped prebuild instead of running `node-gyp rebuild`.
- `electron.vite.config.ts` marks `better-sqlite3` as `external` in the main bundle so Electron loads the native addon at runtime.

### Database Location & Lifecycle
- Stored at `<userData>/data/voiceflow.db` via `app.getPath('userData')` (never inside the repository or working directory).
- Parent directory is created automatically if missing.
- Single managed connection owned by `DatabaseManager` (`src/main/database/database-manager.ts`), configured with `journal_mode = WAL`, `foreign_keys = ON`, and `busy_timeout = 5000`.
- Registered with `CleanupManager` only after successful initialization; closed cleanly during shutdown in LIFO order (`window-manager` → `ipc-handlers` → `database`).
- Initialization/corruption errors fail safely and never silently delete or overwrite the database file.

### Schema & Versioned Migrations
- Managed by `MigrationRunner` (`src/main/database/migration-runner.ts`) using `schema_migrations (version INTEGER PRIMARY KEY, name TEXT, applied_at TEXT)`.
- Migrations run deterministically in ascending version order, each inside a SQLite transaction.
- Already-applied versions are never re-run.
- Future unsupported schema versions (`currentVersion > supportedVersion`) throw `UnsupportedSchemaVersionError` without modifying the database.
- Initial migration (`001-initial-settings.ts`):
  ```sql
  CREATE TABLE IF NOT EXISTS app_settings (
    key TEXT PRIMARY KEY NOT NULL,
    value TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  ```
- Migration 2 (`002-global-shortcut-settings.ts`): Uses `INSERT OR IGNORE` to seed `activationShortcutEnabled` (`true`) and `activationShortcut` (`"CommandOrControl+Shift+Space"`) for existing installations without overwriting user preferences.
- Migration 3 (`003-floating-widget-position.ts`): Uses `INSERT OR IGNORE` to seed nullable `widgetPositionX` (`null`) and `widgetPositionY` (`null`) coordinates for debounced floating widget position persistence.
- Migration 4 (`004-microphone-settings.ts`): Uses `INSERT OR IGNORE` to seed nullable `selectedMicrophoneId` (`null` = system default microphone).
- Migration 5 (`005-speech-language-settings.ts`): Uses `INSERT OR IGNORE` to seed `speechLanguage` (`"en"`). Valid values: `'en'`, `'hi'`, `'multi'` (Nova-3 multilingual / Hinglish beta).
- Migration 6 (`006-text-insertion-settings.ts`): Uses `INSERT OR IGNORE` to seed `autoInsertEnabled` (`true`), `lockTargetWindow` (`true`), and `restoreClipboardAfterInsert` (`true`).

### Settings Model & Repository
- Typed contract in `@voiceflow/shared-types` (`AppSettings`, `DEFAULT_APP_SETTINGS`) and runtime Zod validation in `@voiceflow/shared-schemas` (`AppSettingsSchema`, `UpdateAppSettingsRequestSchema`, `AcceleratorSchema`, `MicrophoneIdSchema`).
- Initial keys:
  - `theme`: `'light' | 'dark' | 'system'` (default: `'system'`)
  - `language`: `'en' | 'hi'` (default: `'en'`)
  - `launchAtStartup`: `boolean` (default: `false`, preference only)
  - `minimizeToTray`: `boolean` (default: `false`)
  - `startMinimized`: `boolean` (default: `false`)
  - `activationShortcutEnabled`: `boolean` (default: `true`)
  - `activationShortcut`: `string` (default: `'CommandOrControl+Shift+Space'`)
  - `widgetPositionX`: `number | null` (default: `null`)
  - `widgetPositionY`: `number | null` (default: `null`)
  - `selectedMicrophoneId`: `string | null` (default: `null`)
  - `updatedAt`: ISO-8601 UTC timestamp
- `SettingsRepository` (`src/main/database/repositories/settings-repository.ts`) provides `getAll()`, `get(key)`, `set(key, value)`, `update(partialSettings)`, and `resetToDefaults()` using parameterized SQL and transactional multi-key writes. Missing keys fall back to centralized defaults without overwriting existing rows.

Renderer access pattern:
- Renderer never touches SQLite directly.
- All reads/writes cross typed IPC channels (`settings:get-all`, `settings:update`, `settings:reset`, `history:get-page`, `history:search`, `history:get-by-id`, `history:delete`) validated with Zod on both preload and main boundaries.

### Migration 007 — `transcription_history`

Added in Feature 9 (`apps/desktop/src/main/database/migrations/007-transcription-history.ts`):

- Columns: `id TEXT PRIMARY KEY`, `session_id TEXT NOT NULL`, `sequence INTEGER NOT NULL`, `text TEXT NOT NULL`, `language TEXT NOT NULL CHECK (language IN ('en', 'hi', 'multi'))`, `created_at INTEGER NOT NULL`, `updated_at INTEGER NOT NULL`.
- Constraints: non-empty trimmed `text`, `sequence >= 0`, `UNIQUE (session_id, sequence)` matching `SpeechSessionManager`'s per-session monotonic sequence numbers.
- Indexes: `idx_transcription_history_created_at (created_at DESC, id DESC)` and `idx_transcription_history_session_id (session_id)`.
- Search: parameterized case-insensitive `LOWER(text) LIKE LOWER(?) ESCAPE '\'` with escaped `%`, `_`, and `\`.
- Privacy: stores finalized text only; raw audio, interim transcripts, API keys, and clipboard contents are never stored or logged.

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
