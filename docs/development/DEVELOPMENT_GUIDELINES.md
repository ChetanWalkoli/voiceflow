# Voiceflow AI — Development Guidelines

## 1. Prerequisites (Windows)

- **Windows 10 (19041+) or Windows 11 (x64)**
- **Node.js** `>= 20.x` (verified on `v26.12.0`)
- **pnpm** `>= 9.x` (verified on `v12.5.1`)
- **Git** `>= 2.40`

Verify your environment:

```powershell
node scripts/check-env.mjs
```

## 2. Standard Workspace Commands

Run from the repository root:

| Command | Purpose |
| --- | --- |
| `pnpm install` | Install all workspace dependencies |
| `pnpm build:packages` | Build shared workspace packages (`@voiceflow/shared-types`, `@voiceflow/shared-schemas`) |
| `pnpm dev` | Build shared packages and launch Electron desktop app in dev mode |
| `pnpm build` | Build shared packages, config, and Electron desktop app |
| `pnpm typecheck` | Build shared packages, then run strict TypeScript checking across all workspaces |
| `pnpm lint` | Run ESLint across the monorepo |
| `pnpm format` | Format files with Prettier |
| `pnpm format:check` | Check formatting without modifying files |
| `pnpm test` | Build shared packages, then run Vitest test suites |

> **Workspace package resolution:** `@voiceflow/shared-types` and `@voiceflow/shared-schemas` export compiled artifacts from `./dist/`. Their `dist/` folders are gitignored, so root scripts (`build`, `typecheck`, `test`, `dev`) and `@voiceflow/desktop`'s `pretypecheck` build them automatically before typechecking or running the desktop app.

## 3. Code Style & TypeScript Standards

- **Strict TypeScript** (`tsconfig.base.json`): `strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, `noImplicitReturns`, `noUnusedLocals`, `noUnusedParameters`.
- **No unjustified `any`:** Prefer `unknown` with Zod validation or type narrowing.
- **No silencing errors:** Never disable TypeScript checks to force a build to pass.
- **Explicit error handling:** Use structured error returns or typed errors; never swallow exceptions silently.
- **No Python:** All tooling, scripts, and runtime services use TypeScript/JavaScript or native binaries (`whisper.cpp` in Phase 6).

## 4. Naming Conventions

- Files and folders: `kebab-case.ts`, `PascalCase.tsx` for React components.
- IPC channels: `<domain>:<action>` (e.g., `app:get-info`).
- Zustand stores: `use-<domain>-store.ts` exporting `use<Domain>Store`.
- Zod schemas: `<Name>Schema` (e.g., `AppInfoSchema`).
- Types inferred from Zod: `z.infer<typeof AppInfoSchema>`.

## 5. Git & Hygiene Rules

- Keep commits and changes scoped to the active phase/feature.
- Never commit `.env` files, API keys, certificates, or local SQLite database files.
- Never push to remote repositories without explicit approval.
- Run `pnpm typecheck`, `pnpm lint`, `pnpm test`, and `pnpm build` before reporting a phase/feature complete.
