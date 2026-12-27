# Feature 15 — Application-Aware Writing Context

## 1. Objective

Extend Feature 11 (**Gemini AI Writing Intelligence**) and Feature 13 (**Context-Aware Writing & Personalization**) with privacy-first, opt-in application-aware writing context. When enabled, Voiceflow resolves a local application **category** (never content or window titles) from the last explicitly captured external target window to suggest an appropriate built-in writing context.

## 2. Feasibility Gate Analysis

Because the AI Writing page runs inside Voiceflow itself, querying `GetForegroundWindow()` while the user clicks buttons inside Voiceflow returns Voiceflow's own process.

Existing infrastructure solves this honestly without background surveillance:
- `TargetWindowManager` already captures the external non-Voiceflow foreground window (`handle`, `processId`) when the user activates Voiceflow via the global shortcut or explicit target capture.
- When `applicationContextEnabled` is `true`, we validate that the captured target window is still alive (`IsWindow(handle)`), confirm `processId !== process.pid`, and resolve its executable **basename** only via `kernel32.dll` (`OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION)` → `QueryFullProcessImageNameW` → `path.basename` → `CloseHandle`).
- If no external target was captured, the window closed, or lookup fails, detection transparently reports `unavailable` and falls back to the user's saved default context. **No polling, no guessing, no invented context.**

## 3. High-Level Design (HLD)

```mermaid
flowchart LR
  subgraph Main["Electron Main Process"]
    TWM["TargetWindowManager"]
    META["WindowsAppMetadataProvider (kernel32 basename only)"]
    CAT["ApplicationCategorizer (local static map)"]
    RES["PersonalizationService + WritingContextResolver"]
    GEM["WritingIntelligenceService -> Gemini"]
  end

  subgraph Renderer["Renderer (sandboxed)"]
    SET["PersonalizationSection"]
    WP["WritingPage"]
  end

  SET -->|toggle applicationContextEnabled| RES
  WP -->|explicit preview / execute| RES
  TWM -->|valid non-Voiceflow PID| META
  META -->|basename only, never sent to Gemini| CAT
  CAT -->|category -> built-in contextId| RES
  RES -->|"<untrusted_writing_context>"| GEM
```

### Context Resolution Flow

```mermaid
flowchart TD
  Start["AI Writing Request"] --> Explicit{"Explicit manual context selected?"}
  Explicit -->|Yes| UseManual["Use manual context (source: manual)"]
  Explicit -->|No| Enabled{"applicationContextEnabled == true?"}
  Enabled -->|No| UseDefault["Use saved default context (source: default)"]
  Enabled -->|Yes| Target{"Valid external target PID?"}
  Target -->|No| Fallback["Fallback to saved default (source: fallback)"]
  Target -->|Yes| Cat["Categorize executable basename locally"]
  Cat --> Known{"Category mapped to built-in context?"}
  Known -->|Yes| UseAuto["Use mapped built-in context (source: detected)"]
  Known -->|No| Fallback
```

## 4. Low-Level Design (LLD)

### Application Category Mapping (Static, Local)

| Category | Example Executable Basenames | Mapped Built-in Context |
| --- | --- | --- |
| `code-editor` | `code.exe`, `cursor.exe`, `devenv.exe`, `windsurf.exe`, `idea64.exe`, `pycharm64.exe`, `webstorm64.exe` | `technical-docs` |
| `email` | `outlook.exe`, `olk.exe`, `thunderbird.exe` | `email` |
| `document-editor` | `winword.exe`, `soffice.bin`, `wordpad.exe` | `academic` |
| `messaging` | `slack.exe`, `discord.exe`, `teams.exe`, `ms-teams.exe`, `telegram.exe`, `whatsapp.exe` | `professional-chat` |
| `general-text-editor` | `notepad.exe`, `notepad++.exe` | `general` |
| `browser` | `chrome.exe`, `msedge.exe`, `firefox.exe`, `brave.exe` | `general` |
| `unknown` | Any unrecognized executable or missing metadata | Saved default |

### Modules Created

- `apps/desktop/src/main/services/personalization/app-categorizer.ts` — Pure case-insensitive basename → `ApplicationCategory` → built-in `contextId` mapper.
- `apps/desktop/src/main/services/personalization/app-metadata-provider.ts` — Narrow main-process provider that validates the captured external target via `TargetWindowManager` and resolves **only** executable basename via `kernel32.dll` (`PROCESS_QUERY_LIMITED_INFORMATION`).
- Reuses existing `writing_preferences.application_context_enabled` (migration `011`, default `0` / `false`). **Zero new SQLite migrations required.**

### IPC Contract

- `personalization:detect-app-context` (`window.voiceflow.personalization.detectAppContext()`) — returns strict validated `DetectedAppContext`:
  - `status`: `'disabled' | 'detected' | 'unavailable'`
  - `category`: `ApplicationCategory`
  - `resolvedContextId`: `string`
  - `source`: `'detected' | 'default' | 'fallback'`
  - **Never** returns window titles, executable full paths, process IDs, or raw Windows errors.

## 5. Privacy & Security Guarantees

- Disabled by default (`applicationContextEnabled: false`).
- Zero screenshots, OCR, window titles, clipboard inspection, keylogging, DOM/accessibility scraping, polling, telemetry, or usage history.
- Executable names, PIDs, and app categories are **never** sent to Gemini. Only the resolved writing context instructions reach `<untrusted_writing_context>`.
- Main-process-only native Win32 access; preload remains strictly sandboxed (`require("electron")` only).

## 6. Known Limitations

- Relies on the last explicitly captured external target window (`TargetWindowManager`); if the user opened Voiceflow directly from the tray/taskbar without capturing a target window, detection transparently returns `unavailable` and falls back to the saved default context.
- Browser tabs (e.g., Gmail in Chrome vs. Stack Overflow in Chrome) cannot be distinguished without prohibited DOM/window-title inspection, so browsers map honestly to `browser` → `general`.
