# Voiceflow AI — Milestone 23: Auto-Update & Release Management

**Date:** 2026-12-31  
**Baseline Commit:** `7bf8be3` (uncommitted working tree for review)  
**Target Platform:** Windows 10/11 x64 (`nsis`)  
**Release Provider:** GitHub Releases (`ChetanWalkoli/voiceflow`, `releaseType: draft`)

---

## 1. Summary

Implemented a secure, user-controlled automatic update and release-management subsystem using **`electron-updater`** wrapped behind a testable main-process adapter.

- **Architecture:** [AUTO_UPDATE_ARCHITECTURE.md](../architecture/AUTO_UPDATE_ARCHITECTURE.md)
- **Shared contracts:** `packages/shared-types/src/updates.ts`, `packages/shared-schemas/src/updates.ts`
- **Database:** Migration `016-update-settings.ts` (`update_settings` singleton table; isolated from `app_settings`)
- **Main process:** `UpdateStateMachine`, `ElectronUpdaterAdapter`, `UpdateManager`, `updates-handlers.ts` (all `updates:*` IPC handlers protected by `assertTrustedIpcSender(..., { mainWindowOnly: true })`)
- **Preload:** `window.voiceflow.updates` (Zod-validated commands & state event subscription with unsubscribe)
- **Renderer:** `UpdatesSection.tsx` in Settings and deduplicated `UpdateBanner.tsx` in `App.tsx`
- **Packaging config:** `apps/desktop/electron-builder.yml` configured with `generateUpdatesFilesForAllChannels: true` and GitHub Releases publishing metadata (`draft` release type, no embedded tokens)

---

## 2. Settings Defaults

| Setting | Default |
| --- | --- |
| Automatic update checks | Enabled (`true`) |
| Release channel | `stable` |
| Update notifications | Enabled (`true`) |
| Automatic download | Disabled (`false`) |
| Automatic installation | Disabled (`false`) |

---

## 3. Security Model & Code Signing Status

- All updater operations run exclusively in the Electron main process.
- All `updates:*` IPC channels enforce `mainWindowOnly: true` trusted-sender validation.
- No arbitrary URLs, filesystem paths, installer arguments, tokens, or stack traces cross IPC.
- `allowDowngrade` is forced `false` (including when switching channels).
- `stable` channel blocks prerelease versions automatically.
- `electron-updater` SHA-512 verification of installer artifacts remains enabled.
- **Code signing status:** No EV/OV Windows certificate is currently configured. Optional signing is supplied strictly via CI environment variables (`CSC_LINK`, `CSC_KEY_PASSWORD`, `WIN_CSC_LINK`, `WIN_CSC_KEY_PASSWORD`). Until a certificate is configured and `win.publisherName` is set, public auto-updates are blocked by this external release prerequisite.

---

## 4. Verification & Testing

- **Automated tests:**
  - `apps/desktop/tests/main/update-state-machine.test.ts`
  - `apps/desktop/tests/main/update-manager.test.ts`
  - `apps/desktop/tests/renderer/updates-section.test.tsx`
  - Full regression suite (`pnpm test`), `pnpm typecheck`, `pnpm lint`, `pnpm build`, preload require check, and `git diff --check`.
- **Controlled release publishing:** Not published during this milestone.

---

## 5. Manual Windows Acceptance Checklist

- [ ] Launch installed Voiceflow AI and verify current version in Settings → Updates.
- [ ] Trigger manual **Check for Updates** against a controlled draft GitHub Release (`latest.yml`, `.exe`, `.blockmap`).
- [ ] Confirm update notification banner appears once per version and **Later** dismisses it.
- [ ] Download update, observe progress percentage/bytes, and verify completion state.
- [ ] Verify **Install Later** keeps app usable without restarting.
- [ ] Trigger **Restart and Install** and confirm active audio/speech sessions stop cleanly before restart.
- [ ] Confirm new version launches with SQLite DB, settings, dictionary, history, conversations, encrypted credentials, Whisper runtime, and downloaded models intact.
- [ ] Confirm Stable users do not receive Beta prereleases.
- [ ] Confirm offline / server-error states show safe messages and never block normal app usage.
