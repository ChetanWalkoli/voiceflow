# Voiceflow AI — Feature Architecture

## 1. Philosophy

Voiceflow AI uses a **feature-based architecture** so each capability can be designed, implemented, tested, reviewed, and maintained independently. Code is grouped by domain feature rather than dumping everything into global `services/`, `utils/`, or `components/` folders.

## 2. Renderer Organization (`apps/desktop/src/renderer/`)

```text
src/renderer/
├── app/
│   ├── App.tsx                # Root shell component
│   ├── router.tsx             # View navigation controller (lightweight, state-based in Phase 0)
│   └── providers/             # Theme & future TanStack Query providers
├── features/                  # Created on-demand as features are implemented
│   ├── dashboard/             # Phase 0 shell placeholder
│   └── settings/              # Phase 0 shell placeholder
│   (future: transcription/, audio/, history/, assistant/, dictionary/)
├── components/
│   ├── ui/                    # Reusable, domain-agnostic UI primitives
│   └── layout/                # App shell layout (sidebar, header, status bar)
├── stores/                    # Global cross-feature Zustand stores (e.g. UI/theme/app status)
├── hooks/                     # Shared generic React hooks
├── lib/                       # Shared renderer helpers (e.g. typed IPC accessor)
├── styles/                    # CSS design tokens, themes, global styles
└── types/                     # Renderer-local UI types
```

## 3. Main Process Organization (`apps/desktop/src/main/`)

```text
src/main/
├── app/                       # Lifecycle, WindowManager & CleanupManager
├── database/                  # SQLite DatabaseManager, migrations & repositories
├── tray/                      # System tray manager, menu builder & icon config
├── shortcuts/                 # GlobalShortcut manager, config & types
├── windows/                   # FloatingWidgetManager, config & positioning
├── ipc/                       # Allowlisted IPC handler registration
├── security/                  # CSP, navigation guards, origin validation
├── services/                  # Cross-cutting main-process services (logger)
└── index.ts                   # Entry point
(future: features/{shortcuts,audio,transcription,insertion,history}/, utils/)
```

> Empty folders for unimplemented features are intentionally not created in Phase 0.

## 4. Feature Ownership

When a feature is implemented, it should own its:
- UI components (`components/`)
- Hooks (`hooks/`)
- Local/feature state (`store.ts` or `state/`)
- Types (`types.ts`)
- Validation schemas (`schemas.ts`) — or shared in `packages/shared-schemas` if crossing IPC
- Feature services (`services/`)
- Unit/component tests (`__tests__/` or `*.test.ts(x)`)

## 5. Dependency Rules

1. **Shared packages (`packages/*`)** must remain pure and platform-agnostic. They must never import from `apps/desktop`.
2. **Renderer** must never import from `src/main/` or `src/preload/` implementation code (only shared types/schemas from `@voiceflow/shared-types` and `@voiceflow/shared-schemas`).
3. **Features** should avoid importing internal files of another feature. Cross-feature communication happens through:
   - Shared contracts in `packages/shared-types`
   - Public barrel exports (`index.ts`) when strictly needed
   - Lightweight global app store slices
4. **Shared `components/ui/`** must contain zero feature-specific business logic.
5. **Direct IPC calls** go through `src/renderer/lib/ipc-client.ts`, never scattered raw `window` lookups.

## 6. How to Add a New Feature

1. Follow the Feature Development Protocol in [FEATURE_DEVELOPMENT_WORKFLOW.md](../development/FEATURE_DEVELOPMENT_WORKFLOW.md).
2. Create `src/renderer/features/<feature-name>/` and, if privileged OS/DB access is required, `src/main/features/<feature-name>/`.
3. Define any IPC contracts in `packages/shared-types` and `packages/shared-schemas`.
4. Register handlers in `src/main/ipc/` and expose typed methods in `src/preload/index.ts`.
5. Export the feature's public entry component/API from `index.ts`.
6. Wire the feature into `app/router.tsx` and sidebar navigation.
7. Add unit/component tests and update `docs/progress/PROJECT_STATUS.md`.
