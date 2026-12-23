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

## 2. Window Management

Current (Phase 0):
- Single primary window (`mainWindow`) created via `src/main/app/window-manager.ts`.
- Starts hidden (`show: false`) and reveals on `ready-to-show` to prevent white flash.
- Secure defaults:
  - `contextIsolation: true`
  - `nodeIntegration: false`
  - `sandbox: true`
  - `webSecurity: true`
  - `allowRunningInsecureContent: false`
- Navigation and `window.open` attempts to arbitrary origins are blocked.

Future:
- Floating always-on-top recording widget window managed by the same window manager.
- System tray integration for quick toggle and minimize-to-tray behavior.

## 3. IPC Architecture

IPC channels follow a strict `<domain>:<action>` naming convention defined in `packages/shared-types/src/ipc.ts`.

### Phase 0 Channels

| Channel | Direction | Request Schema | Response Schema | Purpose |
| --- | --- | --- | --- | --- |
| `app:get-info` | renderer -> main | none | `AppInfoSchema` | App name, version, platform, runtime versions |
| `app:get-status` | renderer -> main | none | `AppStatusSchema` | Current phase, ready state, active mode |
| `app:ping` | renderer -> main | `PingRequestSchema` | `PingResponseSchema` | IPC health check for diagnostics & testing |

### Adding a New IPC Channel

1. Add the channel constant to `packages/shared-types/src/ipc.ts`.
2. Add request/response Zod schemas to `packages/shared-schemas/src/`.
3. Register the handler in `apps/desktop/src/main/ipc/` with Zod input validation.
4. Expose a narrowly scoped wrapper method in `apps/desktop/src/preload/index.ts`.
5. Update `VoiceflowApi` type in `packages/shared-types/src/ipc.ts`.
6. Add unit tests for schema validation and handler behavior.

## 4. Native Integration Boundaries

All future Windows-specific APIs (global shortcuts, clipboard/keyboard insertion, tray, microphone access, `whisper.cpp` child process) must reside inside `apps/desktop/src/main/features/` behind TypeScript interfaces so they can be mocked in unit tests without coupling to Electron or Windows OS handles.
