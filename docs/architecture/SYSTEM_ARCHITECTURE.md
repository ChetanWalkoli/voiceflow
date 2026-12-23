# Voiceflow AI — System Architecture

## 1. Overview

Voiceflow AI follows a **desktop-first hybrid architecture**. The Windows desktop client owns all user interaction, OS integration, audio capture, offline speech recognition, and local source-of-truth storage. Cloud AI and optional synchronization live behind a separate Node.js/TypeScript backend service introduced in a later phase.

```text
+-------------------------------------------------------------------+
|                   Windows Desktop Application                     |
|  (Electron: Main Process <-> Preload Bridge <-> React Renderer)   |
|                                                                   |
|  [UI & State]        [OS & Hardware]         [Local Data]         |
|  React + Zustand     Global Shortcuts        SQLite (future)      |
|  TanStack Query*     Tray / Widget*          better-sqlite3*      |
|                      Text Insertion*         whisper.cpp*         |
+---------------------------------+---------------------------------+
                                  |
                     HTTPS (future, Phase 7+)
                                  |
                                  v
+-------------------------------------------------------------------+
|                 Cloud Backend API (Future Phase)                  |
|                     (Node.js + TypeScript)                        |
|                                                                   |
|   [AI Orchestration]      [Cloud STT Proxy]    [Cloud Sync*]      |
|   Google Gemini           Deepgram             MongoDB*           |
|   LangGraph.js*                                                   |
+-------------------------------------------------------------------+

* Planned for future phases; not implemented in Phase 0.
```

## 2. Repository Structure (pnpm Monorepo)

```text
voiceflow-ai/
├── apps/
│   └── desktop/               # Electron + React + Vite desktop application
│       ├── src/
│       │   ├── main/          # Privileged Electron main process
│       │   ├── preload/       # Context-isolated typed IPC bridge
│       │   └── renderer/      # React UI application
│       ├── resources/         # Icons and static desktop assets
│       └── tests/             # Desktop unit/integration tests
├── packages/
│   ├── shared-types/          # Pure TypeScript domain/IPC types & constants
│   ├── shared-schemas/        # Zod runtime validation schemas
│   └── config/                # Shared ESLint/Prettier/tooling configuration
├── docs/                      # Product, architecture, development, ADR, status docs
├── scripts/                   # Repository helper scripts (Node.js)
└── .github/workflows/         # CI verification pipeline
```

> **Note:** The cloud API app (`apps/api`) is intentionally omitted in Phase 0 and will be created in Phase 7 when backend AI integration begins.

## 3. Technology Stack

| Layer | Technology | Rationale |
| --- | --- | --- |
| Desktop shell | Electron | Mature Windows desktop integration, active ecosystem, shared TS tooling |
| UI framework | React + TypeScript | Component model, strong ecosystem, strict type safety |
| Build tooling | Vite + `electron-vite` | Fast HMR, unified main/preload/renderer bundling |
| Client state | Zustand | Minimal boilerplate, TypeScript-friendly store slices |
| Server state (future) | TanStack Query | Caching, retries, and request lifecycle when backend exists |
| Validation | Zod | Single source of truth for runtime validation & TS types |
| Local DB (future) | SQLite (`better-sqlite3`) | Fast, embedded, synchronous local source of truth |
| Cloud STT (future) | Deepgram | Low-latency streaming & multilingual transcription |
| Offline STT (future) | `whisper.cpp` | Fast local C++ inference without Python runtime |
| AI / LLM (future) | Google Gemini via backend | Reasoning, grammar cleanup, rewriting, multilingual intelligence |
| Agent workflows (future) | LangGraph.js | Structured multi-step workflows with approval checkpoints |
| Logging | Pino | Structured, low-overhead JSON logging |
| Testing | Vitest + React Testing Library (+ Playwright later) | Fast unit/component testing and future E2E |
| Packaging | `electron-builder` | Windows installer & auto-update support |
| Package manager | pnpm workspaces | Fast, strict dependency isolation |

**Constraint:** Python is explicitly excluded from the implementation.

## 4. Communication Flow

### Intra-Desktop (Phase 0 Implemented)

1. Renderer calls a narrowly scoped method on `window.voiceflow`.
2. Preload validates input/output contracts using `@voiceflow/shared-schemas` and invokes an allowlisted IPC channel.
3. Main process validates the incoming payload with Zod, executes the handler, logs safely via Pino, and returns a typed response.

### Desktop-to-Cloud (Future Phase 7+)

- All Gemini API keys and cloud provider secrets stay on the backend server.
- Renderer never holds secret API keys.
- Main process (or dedicated client service) communicates over HTTPS with short-lived auth tokens.

## 5. Future Integration Points

- **Database boundary (`src/main/database/`):** Will house SQLite connection, migrations, and repositories.
- **Audio & STT services (`src/main/features/`):** Will wrap microphone capture, Deepgram streaming, and `whisper.cpp` subprocess execution behind explicit interfaces.
- **Text insertion (`src/main/features/insertion/`):** Will encapsulate Windows active-window clipboard/input automation with safety guards.
- **Backend API (`apps/api`):** Will host Gemini prompts, rate limiting, auth, and optional MongoDB cloud sync.
