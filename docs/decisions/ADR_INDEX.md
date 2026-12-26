# Voiceflow AI — Architectural Decision Records (ADR Index)

| ID | Title | Status |
| --- | --- | --- |
| [ADR-001](#adr-001-electron-as-desktop-framework) | Electron as desktop framework | Accepted |
| [ADR-002](#adr-002-react-and-typescript-for-ui) | React and TypeScript for UI | Accepted |
| [ADR-003](#adr-003-feature-based-architecture) | Feature-based architecture | Accepted |
| [ADR-004](#adr-004-secure-mainpreloadrenderer-separation) | Secure main/preload/renderer separation | Accepted |
| [ADR-005](#adr-005-desktop-first-hybrid-application) | Desktop-first hybrid application | Accepted |
| [ADR-006](#adr-006-sqlite-as-local-source-of-truth) | SQLite as local source of truth | Accepted (Implemented in Feature 2) |
| [ADR-007](#adr-007-deepgram-as-initial-cloud-stt-provider) | Deepgram as initial cloud STT provider | Accepted (Not yet implemented) |
| [ADR-008](#adr-008-whispercpp-as-offline-stt-engine) | whisper.cpp as offline STT engine | Accepted (Implemented in Feature 10 via `whisper-cli.exe` subprocess) |
| [ADR-009](#adr-009-gemini-for-language-intelligence-through-backend) | Gemini for language intelligence through backend | Accepted (Not yet implemented) |
| [ADR-010](#adr-010-permission-controlled-automation) | Permission-controlled automation | Accepted (Not yet implemented) |
| [ADR-011](#adr-011-in-process-win32-ffi-clipboard-paste-for-text-insertion) | In-process Win32 FFI (`koffi`) + clipboard paste for text insertion | Accepted (Implemented in Feature 8) |

---

### ADR-001: Electron as desktop framework
- **Context:** Voiceflow AI requires deep Windows desktop integration (global shortcuts, always-on-top floating widget, system tray, clipboard/input insertion) alongside a modern, accessible UI and shared TypeScript codebase.
- **Decision:** Use Electron as the desktop shell.
- **Alternatives considered:** Tauri (lighter binary, but requires Rust toolchain for native features and complicates JS-only team velocity), WPF/WinUI (Windows-only C# stack, no code sharing with future Node.js backend).
- **Consequences:** Slightly larger installer footprint and memory usage; mitigated by strict process hygiene, minimal dependencies, and fast Vite bundling.
- **Status:** Accepted.

### ADR-002: React and TypeScript for UI
- **Context:** The application needs a maintainable component architecture for the shell, settings, history, and future AI workflows with strong compile-time guarantees.
- **Decision:** Use React 19 with strict TypeScript and Vite (`electron-vite`).
- **Alternatives considered:** Vue, Svelte, vanilla DOM.
- **Consequences:** Largest ecosystem for testing (`@testing-library/react`), state management (Zustand, TanStack Query), and future UI growth.
- **Status:** Accepted.

### ADR-003: Feature-based architecture
- **Context:** Voiceflow AI has 14+ planned capabilities spanning UI, IPC, OS integration, and AI services. Horizontal layering (`components/`, `services/`) becomes brittle at this scale.
- **Decision:** Organize renderer and main-process code into domain feature folders with explicit ownership and dependency rules.
- **Alternatives considered:** Layer-based MVC folders, premature multi-package micro-frontends.
- **Consequences:** Features remain independently testable and extensible; shared packages stay strictly generic and small.
- **Status:** Accepted.

### ADR-004: Secure main/preload/renderer separation
- **Context:** The desktop app will handle microphone audio, clipboard text, transcripts, and future automation. Compromising the renderer must never expose OS or filesystem control.
- **Decision:** Enforce `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`, strict CSP, allowlisted IPC channels, and Zod runtime validation across preload and main boundaries.
- **Alternatives considered:** Direct Node integration in renderer (insecure), untyped `ipcRenderer` passthrough (error-prone and unsafe).
- **Consequences:** Minor boilerplate when adding new IPC channels; significantly stronger security posture.
- **Status:** Accepted.

### ADR-005: Desktop-first hybrid application
- **Context:** Core dictation and local history must work reliably on Windows without depending on a round-trip to a cloud app for UI or OS control.
- **Decision:** Build a desktop-first hybrid architecture: Electron owns UI, OS integration, local data, and offline STT; a separate Node.js/TypeScript backend (`apps/api`, introduced in Phase 7) handles cloud AI and optional sync.
- **Alternatives considered:** Web-only app (cannot capture global shortcuts or insert text into other Windows apps), fully local monolith (exposes cloud API keys and complicates multi-device sync).
- **Consequences:** Clean separation of responsibilities; backend creation is deferred until Phase 7.
- **Status:** Accepted.

### ADR-006: SQLite as local source of truth
- **Context:** Settings, personal dictionary, and transcription history must persist reliably on disk with fast local search and zero network dependency.
- **Decision:** Use SQLite via `better-sqlite3` in the Electron main process (Phase 1). Optional future cloud sync will use MongoDB on the backend.
- **Alternatives considered:** JSON flat files (poor concurrency/querying), IndexedDB (tied to renderer, hard for main process to access).
- **Consequences:** Fast synchronous queries in main process; requires native module rebuild handling with `electron-builder` when Phase 1 begins.
- **Status:** Accepted (Not yet implemented).

### ADR-007: Deepgram as initial cloud STT provider
- **Context:** Cloud dictation requires low latency, strong accuracy, and support for English, Hindi, and code-switched speech.
- **Decision:** Select Deepgram as the initial cloud STT provider behind an abstract STT provider interface (Phase 4).
- **Alternatives considered:** Direct Whisper cloud API (higher latency for streaming), browser Web Speech API (unreliable in Electron, vendor lock-in).
- **Consequences:** High streaming speed; provider interface keeps future provider swapping straightforward.
- **Status:** Accepted (Not yet implemented).

### ADR-008: whisper.cpp as offline STT engine
- **Context:** Users need private, offline dictation fallback when internet connectivity is unavailable or sensitive content is dictated. Python must not be used anywhere in the stack.
- **Decision:** Use `whisper.cpp` (native C++ binary invoked from Node.js/Electron main process) in Phase 6.
- **Alternatives considered:** Python Faster-Whisper (violates no-Python rule and adds heavy runtime packaging).
- **Consequences:** No Python dependency and strong local performance; requires managing binary distribution and downloadable model files in Phase 6.
- **Status:** Accepted (Not yet implemented).

### ADR-009: Gemini for language intelligence through backend
- **Context:** Grammar correction, rewriting, Hinglish cleanup, and selected-text intelligence require a capable multilingual LLM without exposing API keys in the desktop binary.
- **Decision:** Route Google Gemini requests through the Node.js/TypeScript backend (`apps/api`, Phase 7+).
- **Alternatives considered:** Calling Gemini directly from the Electron renderer (leaks API keys, lacks centralized rate limiting).
- **Consequences:** Stronger secret protection and easier prompt/model iteration; requires backend deployment when Phase 7 starts.
- **Status:** Accepted (Not yet implemented).

### ADR-010: Permission-controlled automation
- **Context:** Executing desktop commands via voice carries high risk if an intent is misheard or misinterpreted.
- **Decision:** Implement tiered permission controls and explicit human approval checkpoints (using LangGraph.js workflows when complex flows are added in Phase 9), plus local audit logging and a kill switch.
- **Alternatives considered:** Unchecked autonomous tool execution (unacceptable safety risk).
- **Consequences:** Slightly more confirmation friction for destructive actions; drastically safer and more trustworthy assistant behavior.
- **Status:** Accepted (Not yet implemented).
