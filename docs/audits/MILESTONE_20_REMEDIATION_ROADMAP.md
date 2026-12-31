# Voiceflow AI — Milestone 20 Remediation Roadmap

**Audit Date:** 2026-12-31  
**Baseline Commit:** `d36c7d4`

## Priority Tiers

### P0 — Critical Blockers (Before External Production Release)
None confirmed in security isolation, credential storage, or data loss paths.

### P1 — Must Fix Before Production Packaging
| ID | Issue | Severity | Recommended Fix | Before UI Redesign? |
| --- | --- | --- | --- | --- |
| **SEC-01** | Missing `event.senderFrame` validation on `ipcMain.handle` | Medium | Add centralized `assertTrustedSender()` helper and restrict `conversation:*` channels to main window | **Yes** (small, clean) |
| **SEC-02** | Whisper GGML downloads lack SHA-256 verification | Medium | Pin official SHA-256 digests and verify before atomic rename | No (can run in packaging pass) |
| **REL-01** | `whisper-cli.exe` not bundled for clean Windows installs | High | Bundle via `electron-builder` `extraResources` or provide guided verified downloader | No (packaging milestone) |
| **REL-02** | No React `ErrorBoundary` around main routes or widget | Medium | Add minimal `ErrorBoundary` fallback component wrapping `AppRouter` and `FloatingWidget` | **Yes** (protects redesign) |
| **WIN-01** | Manual Windows acceptance checklist unverified | High | Run full checklist on Windows 10/11 hardware and record results | **Yes** |

### P2 — Important Improvements
| ID | Issue | Severity | Recommended Fix | Before UI Redesign? |
| --- | --- | --- | --- | --- |
| **TEST-01** | No Playwright `_electron` E2E smoke test | Medium | Add minimal Playwright E2E test launching built app, navigating routes, and checking preload | After redesign |
| **DB-01** | No single sequential `001 → 015` upgrade test | Low | Add `migrations-full-chain.test.ts` verifying fresh & sequential upgrade preserving user data | **Yes** |
| **DOC-01** | Lower body of `PROJECT_STATUS.md` still shows Phase 0/1 | Low | Refresh `PROJECT_STATUS.md` body to reflect Features 0–18 | After redesign |
| **SEC-03** | Broad `file://` prefix check in `media-permissions.ts` | Low | Restrict `file://` check to resolved renderer directory | **Yes** |

### P3 — Optional Refinements
| ID | Issue | Severity | Recommended Fix |
| --- | --- | --- | --- |
| **PERF-01** | Vitest uses `jsdom` for pure Node main tests (~66% overhead) | Low | Add `// @vitest-environment node` to `apps/desktop/tests/main/` |
| **TEST-05** | `act(...)` warnings in `floating-widget.test.tsx` | Low | Await initial hydration / wrap emitted callbacks in `act()` |
| **REL-03** | Single visible review bar if multiple low-confidence segments queue | Low | Optional compact pending count badge if needed in UX redesign |

## Sequencing Recommendation

1. **Before UI/UX Redesign:** Fix `SEC-01`, `SEC-03`, `REL-02`, and `DB-01`.
2. **During UI/UX Redesign:** Refresh `PROJECT_STATUS.md`, eliminate `act(...)` test warnings, and preserve all tested data-testids / ARIA labels.
3. **Production Packaging Milestone:** Complete `REL-01`, `SEC-02`, `TEST-01` (Playwright E2E), and full manual Windows 10/11 acceptance (`WIN-01`).
