# Milestone 21 — Integration & Reliability Hardening

## 1. Scope

Resolves the pre-redesign security, error-recovery, and database-reliability findings identified in Milestone 20 (`SEC-01`, `SEC-03`, `REL-02`, `DB-01`). No new product features, no UI redesign, and no database schema changes were introduced.

## 2. Changes Implemented

### SEC-01 — IPC Trusted Sender Validation
- Added [ipc-sender-guard.ts](../../apps/desktop/src/main/security/ipc-sender-guard.ts):
  - `isTrustedPackagedFileUrl()` validates `file://` URLs via `fileURLToPath`, normalized Windows path comparison, and trailing separator boundary checks (blocks `renderer-evil/` sibling prefix tricks and encoded traversal).
  - `isTrustedAppUrl()` checks explicit dev origin or packaged renderer directory.
  - `assertTrustedIpcSender()` validates `event.senderFrame?.url` and supports `mainWindowOnly: true`.
- Applied `assertTrustedIpcSender(..., { mainWindowOnly: true })` to all `conversation:*` IPC handlers in `register-handlers.ts`, preventing the floating widget or untrusted frames from invoking conversation management channels.

### SEC-03 — Strict Packaged File Origin Validation
- Updated [media-permissions.ts](../../apps/desktop/src/main/security/media-permissions.ts) to reuse `isTrustedAppUrl()` when `packagedRendererDir` is provided and to reject encoded `..` path traversal even in fallback callers.

### REL-02 — React Error Boundaries
- Added [ErrorBoundary.tsx](../../apps/desktop/src/renderer/components/ui/ErrorBoundary.tsx) with standard and compact fallbacks, **Try Again** retry recovery, zero stack-trace/path exposure, and redacted logging.
- Wrapped `AppRouter` in `App.tsx` (keyed by `route` so navigating resets contained errors) and wrapped `FloatingWidget` in `widget-main.tsx`.

### DB-01 — Full Sequential Migration Chain Test
- Added [migrations-full-chain.test.ts](../../apps/desktop/tests/main/migrations-full-chain.test.ts) verifying:
  - Fresh `001 → 015` sequential upgrade + idempotent re-run.
  - `PRAGMA foreign_keys = ON` cascade deletion across reopen.
  - Seeded v9 → v15 upgrade preserving `personal_dictionary` data.
  - Transactional rollback on a failing migration.

## 3. Verification & Remaining Items
- `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm build`, preload require check, and `git diff --check` verified in automated session.
- Remaining pre-packaging items tracked in Milestone 20 roadmap: `REL-01` (bundle `whisper-cli.exe`), `SEC-02` (SHA-256 checksum pinning for GGML models), `TEST-01` (Playwright `_electron` E2E), and `WIN-01` (manual Windows 10/11 hardware acceptance).
