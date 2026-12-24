# Voiceflow AI — Desktop Architecture

## 1. Three-Process Isolation Model

The Electron desktop application (`apps/desktop`) is strictly divided into three isolated layers:

### Main Process (`src/main/`)

Node.js environment with access to Electron APIs and OS capabilities.

Responsibilities:
- Application lifecycle (single-instance lock, ready, window-all-closed, quit).
- `BrowserWindow` creation, lifecycle, and security defaults.
- Structured logging via Pino.
- Allowlisted IPC handler registration (`src/main/ipc/`).
- Security helpers (`src/main/security/`): CSP header enforcement, navigation/popup blocking, external link handling.
- Future: Global shortcuts, system tray, floating recording widget, audio capture orchestration, `whisper.cpp` runner, text insertion, SQLite database access.

### Preload Process (`src/preload/`)

Isolated bridge executing with `contextIsolation: true` and `sandbox: true`.

Responsibilities:
- Expose a minimal, typed `window.voiceflow` API via `contextBridge.exposeInMainWorld`.
- Restrict calls exclusively to allowlisted channel constants from `@voiceflow/shared-types`.
- Validate IPC payloads and responses with `@voiceflow/shared-schemas`.
- Never expose `ipcRenderer`, `process`, `require`, `fs`, or arbitrary event subscriptions to the renderer.

### Renderer Process (`src/renderer/`)

Sandboxed Chromium environment running React 19 + TypeScript + Vite.

Responsibilities:
- Render the UI shell and future feature screens.
- Manage client UI state with Zustand.
- Communicate with the OS solely through `window.voiceflow`.
- Zero direct access to Node.js or privileged OS APIs.

## 2. Application Lifecycle & Window Management (Feature 1)

Main-process startup and teardown are split into three focused modules under `src/main/app/`:

- **`app-lifecycle.ts` (`AppLifecycle`):** Orchestrates single-instance locking, `whenReady()` initialization, CSP/IPC setup, `second-instance` and `activate` handling, initialization error recovery, `before-quit` cleanup, and `window-all-closed` exit behavior (quitting on Windows / non-macOS).
- **`window-manager.ts` (`WindowManager`):** Centralizes creation and state management of the single primary window (`createMainWindow`, `focusOrCreateMainWindow`, `minimizeMainWindow`, `maximizeOrRestoreMainWindow`, `closeMainWindow`, `dispose`). Prevents duplicate main windows, restores minimized or hidden windows on focus, handles `did-finish-load`, `did-fail-load`, `render-process-gone`, `ready-to-show`, and `closed`.
- **`cleanup-manager.ts` (`CleanupManager`):** Registers named sync/async cleanup callbacks executed once in LIFO order during shutdown. Isolates individual task errors and prevents duplicate cleanup execution.
- **`index.ts`:** Minimal entry point that constructs and starts `AppLifecycle`.

Secure defaults preserved on every main window:
- `contextIsolation: true`
- `nodeIntegration: false`
- `sandbox: true`
- `webSecurity: true`
- `allowRunningInsecureContent: false`
- Starts hidden (`show: false`) and reveals on `ready-to-show` to prevent white flash.
- Navigation and `window.open` attempts to arbitrary origins are blocked.

Future:
- Floating always-on-top recording widget window managed by `WindowManager`.
- Persistent window bounds (deferred until a future feature).

## 3. System Tray Integration (Feature 3)

Tray behavior lives entirely inside Electron's main process under `src/main/tray/` (no new IPC channels are required):

- **`tray-config.ts`:** Tooltip (`Voiceflow AI`) and icon path resolution for development (`apps/desktop/resources/tray-icon.png`) and packaged builds (`extraResources` → `process.resourcesPath/tray-icon.png`).
- **`tray-menu.ts`:** Builds the context menu reflecting live window visibility:
  - `Open Voiceflow AI`
  - `Hide Voiceflow AI` (when visible) / `Show Voiceflow AI` (when hidden)
  - Separator
  - `Quit Voiceflow AI`
- **`tray-manager.ts` (`TrayManager`):** Owns the Electron `Tray` instance, tooltip, left-click restore/focus, context menu updates, graceful initialization failure handling, and idempotent disposal.

### Lifecycle & Preferences
- Tray initializes in `AppLifecycle` after `DatabaseManager` and IPC setup, **before** creating the main window so `startMinimized` works safely.
- If tray initialization fails, `close-to-tray` and `startMinimized` are disabled for that session so the user is never locked out of an invisible window.
- **`minimizeToTray`:** Read dynamically on window close/minimize so runtime Settings changes apply immediately. When `true` and tray is active, close/minimize hides the window instead of exiting.
- **`startMinimized`:** When `true` and tray is active, the main window initializes without calling `show()` on `ready-to-show`.
- **`launchAtStartup`:** Stored preference only — OS login registration is not implemented.
- **Explicit quit:** `AppLifecycle.requestQuit()` and `before-quit` set `windowManager.setIntentionalQuit(true)`, bypassing close-to-tray and executing LIFO cleanup (`window-manager` → `tray` → `ipc-handlers` → `database`).
- **Windows overflow note:** Windows may place newly registered tray icons in the notification-area overflow flyout; this is normal OS behavior and not an error.

## 3. IPC Architecture

IPC channels follow a strict `<domain>:<action>` naming convention defined in `packages/shared-types/src/ipc.ts`.

### Current IPC Channels

| Channel | Direction | Request Schema | Response Schema | Purpose |
| --- | --- | --- | --- | --- |
| `app:get-info` | renderer -> main | none | `AppInfoSchema` | App name, version, platform, runtime versions |
| `app:get-status` | renderer -> main | none | `AppStatusSchema` | Current phase, ready state, active mode |
| `app:ping` | renderer -> main | `PingRequestSchema` | `PingResponseSchema` | IPC health check for diagnostics & testing |
| `settings:get-all` | renderer -> main | none | `AppSettingsSchema` | Load persisted settings with defaults |
| `settings:update` | renderer -> main | `UpdateAppSettingsRequestSchema` | `AppSettingsSchema` | Transactional partial settings update |
| `settings:reset` | renderer -> main | none | `AppSettingsSchema` | Reset all settings to centralized defaults |

### Adding a New IPC Channel

1. Add the channel constant to `packages/shared-types/src/ipc.ts`.
2. Add request/response Zod schemas to `packages/shared-schemas/src/`.
3. Register the handler in `apps/desktop/src/main/ipc/` with Zod input validation.
4. Expose a narrowly scoped wrapper method in `apps/desktop/src/preload/index.ts`.
5. Update `VoiceflowApi` type in `packages/shared-types/src/ipc.ts`.
6. Add unit tests for schema validation and handler behavior.

## 4. Global Keyboard Shortcuts (Feature 4)

Global shortcut registration belongs strictly to Electron's main process under `src/main/shortcuts/`:

- **`shortcut-types.ts`:** `GlobalShortcutLike`, `ShortcutConfig`, `ShortcutUpdateOutcome`, `ShortcutManagerOptions`.
- **`shortcut-config.ts`:** Default accelerator (`CommandOrControl+Shift+Space` → `Ctrl+Shift+Space` on Windows) and user-facing conflict/validation messages.
- **`shortcut-manager.ts` (`ShortcutManager`):** Registers/unregisters the single activation shortcut, prevents duplicates, handles `false`/thrown registration failures as `conflict`, rolls back to the previous working shortcut on failed runtime replacement, and disposes idempotently on shutdown.

### Scope & Lifecycle
- Pressing the shortcut calls `windowManager.focusOrCreateMainWindow()` (restores minimized, shows hidden, focuses existing window, never creates duplicates).
- It does **not** start recording, open a widget, or access the microphone.
- Startup order in `AppLifecycle`: `applyCsp` → `DatabaseManager` → `SettingsRepository` → `ShortcutManager` (construct) → `IPC` → `TrayManager` → `WindowManager.createMainWindow()` → `ShortcutManager.initialize(config)`.
- Shutdown LIFO order: **`shortcuts` → `window-manager` → `tray` → `ipc-handlers` → `database`**.
- IPC channels (main process authoritative, Zod-validated):
  - `shortcuts:get-status`
  - `shortcuts:update` (persists to SQLite **only** when registration succeeds or when disabling)
  - `shortcuts:reset`

## 5. Floating Voice Widget (Feature 5)

The floating voice widget is a **separate frameless Electron `BrowserWindow`** managed exclusively by the main process under `src/main/windows/`:

- **`floating-widget-config.ts`:** `320 × 124` compact window, `frame: false`, `resizable: false`, `skipTaskbar: true`, `alwaysOnTop: true` (`'floating'` level), `show: false`, and full security isolation (`contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`, `webSecurity: true`, CSP, navigation guards).
- **`floating-widget-positioning.ts`:** Pure positioning helpers using Electron `screen` workArea bounds. First launch positions near bottom-right of primary work area (`20px` margin). Stored coordinates are validated against all active displays; disconnected/offscreen monitors safely fall back to primary work area.
- **`floating-widget-manager.ts` (`FloatingWidgetManager`):** Owns `create()`, `show()`, `hide()`, `toggle()`, `focus()`, `destroy()`, `dispose()`, debounced position persistence (`400ms`), theme change notifications (`widget:theme-changed`), and load/crash failure handling.
- **Dedicated renderer entry:** `src/renderer/widget.html` + `src/renderer/widget-main.tsx` configured as a second Rollup input in `electron.vite.config.ts`.
- **States:** `idle`, `ready`, `unavailable` (no `recording`/`transcribing`/`processing` states exist yet).
- **Integration:** Global activation shortcut calls `widgetManager.show()` (falling back to main window if widget creation fails). Tray menu keeps a single icon with `Open Voiceflow AI`, `Show/Hide Floating Widget`, separator, and `Quit Voiceflow AI`.
- **IPC channels:** `widget:get-status`, `widget:hide`, `widget:open-main`, plus allowlisted main→renderer push `widget:theme-changed`.
- **Shutdown LIFO order:** **`shortcuts` → `floating-widget` → `window-manager` → `tray` → `ipc-handlers` → `database`**.

## 6. Native Integration Boundaries

All future Windows-specific APIs (global shortcuts, clipboard/keyboard insertion, tray, microphone access, `whisper.cpp` child process) must reside inside `apps/desktop/src/main/features/` behind TypeScript interfaces so they can be mocked in unit tests without coupling to Electron or Windows OS handles.
