# Voiceflow AI — Feature Development Workflow

Every future feature must follow this mandatory 8-step protocol to maintain architecture integrity, security, and quality.

## Step 1 — Inspect

Before writing code:
- Inspect the existing repository state.
- Read [PRD.md](../product/PRD.md), [SYSTEM_ARCHITECTURE.md](../architecture/SYSTEM_ARCHITECTURE.md), [FEATURE_ARCHITECTURE.md](../architecture/FEATURE_ARCHITECTURE.md), and [PROJECT_STATUS.md](../progress/PROJECT_STATUS.md).
- Inspect related existing features and reusable contracts/services.

## Step 2 — Define Requirements

Document clearly:
- Feature objective and user stories.
- Functional and non-functional requirements.
- Dependencies and prerequisites.
- Expected UX and error scenarios.
- Measurable acceptance criteria.

Resolve ambiguities before making risky architectural decisions.

## Step 3 — Design

Prepare:
- Component hierarchy and module boundaries.
- Data flow across renderer, preload, main, and (when applicable) backend.
- State management approach (Zustand / TanStack Query).
- IPC contracts and Zod validation schemas.
- Database migrations (if needed).
- Security and privacy review.
- Testing plan.

## Step 4 — Implement

Implement incrementally:
- Follow existing naming and folder conventions.
- Keep business logic decoupled from React UI.
- Validate all external and IPC inputs with Zod.
- Handle errors explicitly and safely.
- Avoid unrelated refactoring or unnecessary dependencies.
- Do not implement future features prematurely.

## Step 5 — Test

Execute:
- Unit and integration tests (`pnpm test`).
- Type checking (`pnpm typecheck`).
- Linting (`pnpm lint`).
- Build verification (`pnpm build`).
- Manual Windows verification for OS-facing behavior.
- Regression tests for affected areas.

## Step 6 — Review

Check:
- Security (Electron isolation, CSP, IPC allowlist, secret handling).
- Performance and main-process responsiveness.
- Resource cleanup and memory leaks (IPC listeners, timers, streams).
- Privacy (microphone indicator, logging hygiene).
- Accessibility and Windows compatibility.
- Architecture consistency.

## Step 7 — Document

Update:
- Relevant architecture/contract docs.
- ADRs in [ADR_INDEX.md](../decisions/ADR_INDEX.md) if decisions changed.
- [DEVELOPMENT_ROADMAP.md](../roadmap/DEVELOPMENT_ROADMAP.md).
- [PROJECT_STATUS.md](../progress/PROJECT_STATUS.md).

## Step 8 — Stop

Produce the final feature report and wait for approval before beginning the next feature.

## Definition of Done

A feature is done only when all requirements and acceptance criteria are met, automated verification passes, security concerns are addressed, documentation is updated, and known limitations are accurately recorded.
