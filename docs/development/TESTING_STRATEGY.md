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

> Note: Unit tests mock Electron APIs and cannot fully prove OS-level behavior (e.g., Windows taskbar focus stealing prevention or real second-instance OS IPC). See Section 4 for manual verification steps.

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
