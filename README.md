# Voiceflow AI

An intelligent, voice-first Windows desktop assistant built with Electron, React, TypeScript, and Vite.

> **Status:** Phase 0 — Architecture Foundation. No speech recognition, database, or AI features are implemented yet. See [PROJECT_STATUS.md](docs/progress/PROJECT_STATUS.md) and [DEVELOPMENT_ROADMAP.md](docs/roadmap/DEVELOPMENT_ROADMAP.md).

## Prerequisites

- Windows 10 (19041+) or Windows 11 (x64)
- Node.js `>= 20.x`
- pnpm `>= 9.x`
- Git

Check your environment:

```powershell
node scripts/check-env.mjs
```

## Quick Start

```powershell
pnpm install
pnpm dev
```

## Scripts

| Command | Description |
| --- | --- |
| `pnpm dev` | Start the Electron desktop app in development mode |
| `pnpm build` | Build shared packages and the desktop app |
| `pnpm typecheck` | Run TypeScript strict type checking across all packages |
| `pnpm lint` | Run ESLint across the repository |
| `pnpm format` | Format files with Prettier |
| `pnpm format:check` | Verify formatting without modifying files |
| `pnpm test` | Run Vitest unit and component tests |

## Repository Structure

```text
apps/desktop/          # Electron main, preload, and React renderer
packages/shared-types/ # Shared TypeScript types and IPC channel constants
packages/shared-schemas/# Shared Zod runtime validation schemas
packages/config/       # Shared tooling configuration helpers
docs/                  # PRD, architecture, security, workflow, ADRs, status
scripts/               # Node.js helper scripts
```

## Documentation

- [Product Requirements (PRD)](docs/product/PRD.md)
- [System Architecture](docs/architecture/SYSTEM_ARCHITECTURE.md)
- [Desktop Architecture](docs/architecture/DESKTOP_ARCHITECTURE.md)
- [Security Architecture](docs/architecture/SECURITY_ARCHITECTURE.md)
- [Data Architecture](docs/architecture/DATA_ARCHITECTURE.md)
- [Feature Architecture](docs/architecture/FEATURE_ARCHITECTURE.md)
- [Development Guidelines](docs/development/DEVELOPMENT_GUIDELINES.md)
- [Feature Development Workflow](docs/development/FEATURE_DEVELOPMENT_WORKFLOW.md)
- [Testing Strategy](docs/development/TESTING_STRATEGY.md)
- [Development Roadmap](docs/roadmap/DEVELOPMENT_ROADMAP.md)
- [ADR Index](docs/decisions/ADR_INDEX.md)
- [Project Status](docs/progress/PROJECT_STATUS.md)

## License

MIT — see [LICENSE](LICENSE).
