# Voiceflow AI — Feature 11: Gemini AI Writing Intelligence
## Finalized Architecture Document (HLD + LLD)

> **Status:** Finalized Architecture — Pending Human Review (Do NOT implement until explicitly approved)  
> **Repository:** `ChetanWalkoli/voiceflow` (`main`, latest commit `19529db`)  
> **SDK:** Official `@google/genai` (Node.js/TypeScript, Electron main process only)  
> **Data Egress Notice:** Cloud processing via Google Gemini sends **explicitly user-submitted text** over HTTPS to Google's Gemini API. It is **never** local or offline processing.

---

## 1. Status Classification Key

Throughout this document, statements are labeled as:
- **APPROVED DECISION** — Explicitly approved by the project owner; final for Feature 11.
- **VERIFIED FACT** — Confirmed directly against repository source code or official Google Gemini documentation.
- **PROPOSED DETAIL** — Recommended implementation design subject to Phase 11.1+ review.
- **UNRESOLVED** — Technical question requiring verification before/during implementation.

---

## 2. Approved Architectural Decisions

### Decision 1 — Gemini Integration (`APPROVED`)
- **BYOK desktop-direct integration** using Google's official `@google/genai` SDK.
- All Gemini API requests originate exclusively from the **Electron main process**.
- Reuse the existing secure credential pattern from `apps/desktop/src/main/services/speech/credential-manager.ts` (`SafeStorageLike` + Electron `safeStorage` / Windows DPAPI).
- Store Gemini credentials **separately** from Deepgram credentials at `<userData>/secrets/gemini.enc` (`mode: 0o600`).
- Never expose API keys to React, renderer state, IPC responses, logs, or DevTools.
- Defer backend proxy (`apps/api`) and account-based key management to a future phase.

### Decision 2 — Gemini Model Selection (`APPROVED`)
- **Curated model dropdown only** — no unrestricted free-text model ID field.
- Use a small configurable model registry (`gemini-models.ts`) so models can be updated without rewriting application logic.
- **Verified available models** (from official Google Gemini API docs):
  - `gemini-3.5-flash-lite` — fast, lightweight Flash-Lite model (official migration target for `gemini-2.5-flash` and `gemini-3.1-flash-lite`).
  - `gemini-3.6-flash` — stable Flash model (`1,048,576` input / `65,536` output token limits, structured outputs supported, July 2026 card).
- **Proposed default:** `gemini-3.5-flash-lite` (fast and well-suited for short text rewriting/grammar/translation; users can switch to `gemini-3.6-flash` from the curated dropdown).
- **Verified API compatibility constraint:** Both `gemini-3.6-flash` and `gemini-3.5-flash-lite` require **omitting deprecated sampling parameters (`temperature`, `top_p`, `top_k`)** and prefilled model turns.
- **No fabricated metadata:** Pricing, exact free-tier quotas, and regional rate limits are intentionally omitted until verified against the user's live Google AI Studio account.
- **Deprecation / unavailable handling:** If a selected model returns HTTP `404` / unavailable, surface a clear `MODEL_UNAVAILABLE` error prompting the user to pick another model from the curated dropdown. Never silently switch models or providers.

### Decision 3 — Usage Tracking (`APPROVED`)
- **Zero persistence initially.**
- Do **not** create a SQLite usage table.
- Do **not** create a migration solely for Gemini usage tracking.
- Do **not** persist original text, generated text, prompts, or transcript outputs.
- Keep only minimal transient in-memory state (active request ID, cancellation controller, busy flag).
- Existing `transcription_history` table and behavior remain untouched.

### Decision 4 — UI Entry Points (`APPROVED`)
- **Dedicated `AI Writing` page** in the application sidebar (`AppRoute`: `'writing'`).
- **Contextual AI Writing action** inside **History detail** (`HistoryPage.tsx`) allowing the user to send a selected saved transcript into the AI Writing workflow for explicit review.
- **No AI Writing controls** inside the compact Floating Widget (`FloatingWidget.tsx`) in Feature 11.

---

## 3. Feature Scope

### In Scope
1. **Grammar correction (`grammar`):** Fix grammar, spelling, and punctuation; preserve meaning and sentence structure.
2. **Rewrite (`rewrite`):** Improve clarity and readability, remove repetition (`natural` / `concise` style).
3. **Tone transformation (`tone`):** `professional`, `formal`, `casual`, `friendly`, `confident`, `polite`, `concise`.
4. **Translation (`translate`):** Target languages `en` (English), `hi` (Hindi), `hinglish` (natural Hinglish).
5. **Summarization (`summarize`):** `short` and `detailed` styles.
6. **Text expansion (`expand`):** Expand rough notes into structured writing without inventing facts or commitments.
7. BYOK Gemini API key save / replace / validate / remove via Windows DPAPI (`safeStorage`).
8. Curated model dropdown (`gemini-3.5-flash-lite`, `gemini-3.6-flash`).
9. Original vs generated preview/comparison with explicit Accept & Insert, Copy, Replace Input, and Reject controls.

### Out of Scope
- Automatic submission of transcripts to Gemini.
- AI Writing controls in the Floating Widget.
- SQLite usage/token tracking tables or persisting AI outputs.
- LangGraph.js, multi-agent workflows, or Python.
- `apps/api` backend proxy, billing, or cloud sync.

---

## 4. Functional Requirements

| ID | Requirement |
| --- | --- |
| FR-01 | Support all six writing operations (`grammar`, `rewrite`, `tone`, `translate`, `summarize`, `expand`) via deterministic single-call prompts. |
| FR-02 | Every Gemini operation must be explicitly user-triggered; zero automatic transcript submission. |
| FR-03 | Encrypt Gemini API key at rest via `safeStorage` at `<userData>/secrets/gemini.enc` (`mode: 0o600`); refuse plaintext storage if encryption is unavailable. |
| FR-04 | Never return raw API keys to the renderer, IPC responses, logs, or DevTools. |
| FR-05 | Provide a curated model dropdown (`gemini-3.5-flash-lite`, `gemini-3.6-flash`); reject arbitrary free-text model IDs. |
| FR-06 | Support cancellation of an active request via `AbortController` + `config.abortSignal`. |
| FR-07 | Display original and generated text for comparison before any copy or insertion. |
| FR-08 | Never overwrite user text or insert into an external Windows app without explicit user approval. |
| FR-09 | Reuse existing `TextInsertionManager` through a narrow, validated method (`insertApprovedText`). |
| FR-10 | Prevent duplicate concurrent requests (max concurrency = 1). |
| FR-11 | Surface distinct states for missing key, invalid key, model unavailable, offline/network error, timeout, rate limit (429), busy, and cancelled. |
| FR-12 | Keep Deepgram, Whisper.cpp, History, and Text Insertion fully functional when Gemini is unconfigured, offline, or failing. |
| FR-13 | Zero silent fallback between Deepgram, Whisper.cpp, and Gemini. |

---

## 5. Non-Functional Requirements

- **Security:** Preserve `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`, `webSecurity: true`, existing CSP, and navigation guards.
- **Privacy:** User consent notice before transmission. Logs never contain API keys, prompts, user text, or generated text.
- **Reliability:** Bounded timeout (`30,000 ms`), max 1 retry for transient network / 5xx errors only (never retry 400/401/403/404/429 or aborts), idempotent teardown in `CleanupManager`.
- **Maintainability:** Reuses repository conventions (`apps/desktop/src/main/services/`, `packages/shared-types/`, `packages/shared-schemas/`, `ipc/`).

---

## 6. High-Level Design (HLD)

### 6.1 Component Architecture

```mermaid
flowchart LR
  subgraph Renderer["Renderer Process (Sandboxed)"]
    WP["AI Writing Page\n(Sidebar route: writing)"]
    HP["History Detail\n(Open in AI Writing)"]
    GS["Settings → GeminiSection\n(BYOK + Model Dropdown)"]
    FW["Floating Widget\n(Unchanged in Feature 11)"]
  end

  subgraph Preload["Preload Bridge (Zod-Validated)"]
    API["window.voiceflow.writing\n+ insertion.insertApprovedText"]
  end

  subgraph Main["Main Process"]
    IPC["writing-handlers.ts"]
    SVC["WritingIntelligenceService"]
    REG["WritingOperationRegistry\n+ GeminiModelRegistry"]
    PB["WritingPromptBuilder"]
    RV["WritingResponseValidator"]
    CRED["GeminiCredentialManager\n(safeStorage → gemini.enc)"]
    PROV["GeminiProvider\n(@google/genai)"]
    INS["TextInsertionManager\n(Existing Feature 8)"]
  end

  Cloud["Google Gemini API\n(HTTPS)"]
  Win["Active Windows App"]

  WP --> API
  HP --> WP
  GS --> API
  API --> IPC
  IPC --> CRED
  IPC --> SVC
  SVC --> REG
  SVC --> PB
  SVC --> RV
  SVC --> CRED
  SVC --> PROV
  PROV -->|"Explicit user trigger only"| Cloud
  WP -->|"Explicit Accept & Insert"| API
  API --> INS
  INS --> Win
```

### 6.2 Request & Approval Sequence

```mermaid
sequenceDiagram
  actor U as User
  participant R as Renderer (AI Writing Page)
  participant P as Preload (window.voiceflow.writing)
  participant M as Main (WritingIntelligenceService)
  participant C as GeminiCredentialManager
  participant G as Google Gemini API
  participant T as TextInsertionManager

  U->>R: Enter text or open from History, choose operation, click Generate
  R->>R: Verify consent notice visible & input non-empty
  R->>P: writing.execute(request)
  P->>M: IPC writing:execute (Zod validated)
  M->>M: Check concurrency slot (max 1) & input cap (<= 12,000 chars)
  M->>C: getApiKey() (DPAPI decrypt in main memory only)
  M->>M: Build delimited prompt + systemInstruction
  M->>G: ai.models.generateContent({ model, contents, config: { systemInstruction, abortSignal, maxOutputTokens } })
  alt Success
    G-->>M: response.text
    M->>M: Validate output (non-empty, within limit)
    M-->>P: WritingExecuteResult (ok: true, outputText)
    P-->>R: Show Original vs Generated comparison
    opt User clicks Accept & Insert
      U->>R: Approve insertion
      R->>P: insertion.insertApprovedText({ text })
      P->>T: Validate target + clipboard paste (existing pipeline)
    end
  else Cancelled / Timeout / Error
    G-->>M: AbortError / HTTP error
    M-->>P: WritingExecuteResult (ok: false, errorCode, userMessage)
    P-->>R: Display actionable error state
  end
```

---

## 7. Verified Existing Repository Facts vs Proposed Additions

| Area | Verified Existing Fact | Proposed Feature 11 Addition |
| --- | --- | --- |
| Credentials | `CredentialManager` in `apps/desktop/src/main/services/speech/credential-manager.ts` uses `safeStorage`, `SafeStorageLike`, and `<userData>/secrets/deepgram.enc` | `GeminiCredentialManager` reusing `SafeStorageLike` with `<userData>/secrets/gemini.enc` |
| Settings UI | `DeepgramSection.tsx` implements BYOK save/replace/validate/remove with `encryptionAvailable` guard | `GeminiSection.tsx` mirroring the same pattern + curated model dropdown |
| Insertion | `TextInsertionManager` handles Win32 focus, `ClipboardManager`, dedupe, and UIPI errors | Add narrow `insertApprovedText(text)` method (reuses existing pipeline) |
| Lifecycle | `CleanupManager` executes LIFO disposal on `before-quit` | Register `'writing-intelligence'` cleanup to abort any active request |
| History | `transcription_history` table (migration `007`) stores finalized STT segments | Unchanged; History detail adds an explicit "Improve with AI" button |
| Navigation | `AppRoute` supports `'dashboard' \| 'history' \| 'settings'` | Add `'writing'` route and sidebar link |
| Migrations | Latest migration is `008-speech-provider-settings.ts` | Optional `geminiModel` preference key (no usage table) |

---

## 8. Low-Level Design (LLD)

### 8.1 Proposed File Layout

```text
packages/shared-types/src/writing.ts
packages/shared-schemas/src/writing.ts

apps/desktop/src/main/
├── services/writing/
│   ├── gemini-models.ts               # Curated model registry (APPROVED Decision 2)
│   ├── gemini-config.ts               # Limits, timeouts, retry rules
│   ├── gemini-credential-manager.ts   # safeStorage DPAPI wrapper (gemini.enc)
│   ├── writing-operation-registry.ts  # 6 ops + allowed sub-options
│   ├── writing-prompt-builder.ts      # systemInstruction + delimited user text
│   ├── writing-response-validator.ts  # Non-empty & length validation
│   ├── gemini-provider.ts             # Official @google/genai client wrapper
│   ├── writing-intelligence-service.ts# Concurrency, AbortController, retry, dispose
│   └── writing-errors.ts              # Typed error codes & safe messages
└── ipc/writing-handlers.ts

apps/desktop/src/renderer/features/
├── writing/
│   ├── WritingPage.tsx
│   ├── ComparisonView.tsx
│   └── index.ts
└── settings/
    └── GeminiSection.tsx
```

### 8.2 Module Contracts

| Module | Responsibility | Public Interface | Dependencies | Error Handling | Test Requirements |
| --- | --- | --- | --- | --- | --- |
| `gemini-models.ts` | Curated allowlist of supported Flash model IDs | `GEMINI_MODELS`, `DEFAULT_GEMINI_MODEL_ID`, `isSupportedGeminiModel(id)` | `@voiceflow/shared-types` | Rejects unknown IDs | Allowlist check, default validity |
| `GeminiCredentialManager` | Encrypt/decrypt/delete Gemini key via DPAPI (`gemini.enc`) | `isEncryptionAvailable()`, `getStatus()`, `saveApiKey(raw)`, `getApiKey()`, `removeApiKey()` | `electron.safeStorage`, `node:fs`, `SafeStorageLike` | Throws if encryption unavailable; returns `null` on decrypt error | Save, read, replace, remove, unavailable encryption |
| `WritingOperationRegistry` | Define metadata and allowed options for the 6 operations | `getOperationSpec(op)`, `listOperations()` | `@voiceflow/shared-types` | Rejects invalid op/option | All 6 operations registered |
| `WritingPromptBuilder` | Build strict `systemInstruction` and wrap untrusted text in explicit delimiter tags | `build(request) -> { systemInstruction, contents }` | `WritingOperationRegistry` | Pure deterministic function | Output per op/tone/language/style; prompt-injection framing |
| `WritingResponseValidator` | Validate `response.text` before returning to renderer | `validate(rawText, maxChars) -> string` | Constants | Throws `EMPTY_RESPONSE` or `OUTPUT_TOO_LARGE` | Blank, null, oversized, normal text |
| `GeminiProvider` | Wrap `@google/genai` SDK (`generateContent` + key validation) | `generate(params)`, `validateApiKey(apiKey, model)` | `@google/genai` | Maps SDK/HTTP errors to `WritingErrorCode`; omits `temperature`/`top_p`/`top_k` | Mocked SDK success, 401/403/404/429/5xx, abort |
| `WritingIntelligenceService` | Enforce concurrency = 1, timeout, `AbortController`, transient retry, disposal | `execute(request)`, `cancel(requestId?)`, `validateApiKey()`, `dispose()` | CredentialManager, Provider, PromptBuilder, ResponseValidator | Never leaks raw stack traces, keys, or user text | All 6 ops, busy lock, cancel, timeout, retry, dispose, no logging |
| `writing-handlers.ts` | Zod-validate IPC calls and delegate to main services | `getCredentialStatus`, `saveApiKey`, `removeApiKey`, `validateApiKey`, `execute`, `cancel` | `@voiceflow/shared-schemas` | Rejects invalid payloads before service call | Schema rejection, valid delegation |

---

## 9. Verified `@google/genai` SDK Integration

Confirmations from official `@google/genai` SDK docs:
- Import: `import { GoogleGenAI } from '@google/genai';`
- Construction: `const ai = new GoogleGenAI({ apiKey });`
- Generation: `await ai.models.generateContent({ model, contents, config: { systemInstruction, abortSignal, maxOutputTokens } })`
- Output text: `response.text`
- **Cancellation caveat (`VERIFIED FACT`):** `config.abortSignal` aborts the client-side request and throws `AbortError`. It does **not** guarantee that Google's remote servers immediately halt processing an already-received request.
- **Parameter caveat (`VERIFIED FACT`):** Do **not** pass deprecated `temperature`, `top_p`, `top_k`, or prefilled model turns to `gemini-3.6-flash` or `gemini-3.5-flash-lite`.

### Request Limits & Retry Policy (`PROPOSED DETAIL`)

| Parameter | Initial Value | Rationale |
| --- | --- | --- |
| Default model | `gemini-3.5-flash-lite` | Fast Flash-Lite model from official curated list |
| Fallback user-selectable model | `gemini-3.6-flash` | Higher reasoning quality for complex rewrites |
| Max input length | `12,000` chars | Prevents accidental oversized pastes |
| Max output tokens | `2,048` (`1,024` for `summarize: short`) | Bounds latency and token consumption |
| Timeout | `30,000` ms | Enforced via `AbortController` + timer |
| Concurrency limit | `1` active request | Prevents duplicate/racing submissions |
| Retry policy | Max `1` retry on transient network / 5xx | Never retry 400, 401, 403, 404, 429, or user aborts |

---

## 10. IPC Contracts

New allowlisted channels in `IPC_CHANNELS`:

| Channel | Request Schema (Zod) | Response Schema (Zod) |
| --- | --- | --- |
| `writing:get-credential-status` | none | `{ configured: boolean, encryptionAvailable: boolean }` |
| `writing:save-api-key` | `ApiKeyInputSchema` | `{ configured, encryptionAvailable }` |
| `writing:remove-api-key` | none | `{ configured, encryptionAvailable }` |
| `writing:validate-api-key` | none | `{ ok: boolean, error: string \| null }` |
| `writing:execute` | `WritingExecuteRequestSchema` (discriminated union by `operation`, strict model allowlist, max `12,000` chars) | `WritingExecuteResultSchema` |
| `writing:cancel` | `{ requestId?: string }` | `{ cancelled: boolean }` |

Insertion reuse channel (narrowly scoped):
- `insertion:insert-approved-text` — validates non-empty string (`max 12,000` chars) and delegates to `TextInsertionManager.insertApprovedText(text)`.

---

## 11. Data & Migration Decisions

- **Zero persistence for usage/outputs (`APPROVED Decision 3`):** No `writing_usage_log` table, no prompt/output storage, no transcript modification.
- **Model preference:** If persisted across restarts, store `geminiModel` in existing `app_settings` table via `INSERT OR IGNORE` (validated against `GEMINI_MODELS` allowlist). No other tables or columns required.

---

## 12. Security & Privacy Review

| Threat | Mitigation |
| --- | --- |
| API key theft via renderer XSS | DPAPI-encrypted `gemini.enc` in main process only; zero key exposure to renderer/IPC/DevTools. |
| Key or text leakage in logs | Structured logger records operation type, model ID, duration, and error code only — never keys, prompts, or outputs. |
| Prompt injection inside transcripts | Strong `systemInstruction` + user text enclosed in explicit delimiter tags treated strictly as untrusted data. No tool/function calling enabled. |
| Accidental cloud transmission | 100% user-triggered; clear consent notice on UI before clicking **Generate**. |
| Runaway quota / oversized payload | `12,000` char input cap, `maxOutputTokens`, concurrency = 1, max 1 transient retry. |
| Unapproved external insertion | Mandatory preview/comparison + explicit **Accept & Insert** click. Reuses `TextInsertionManager` target checks & UIPI handling. |
| Unrelated provider breakage | Failures isolated to `WritingIntelligenceService`; Deepgram, Whisper.cpp, and History unaffected. |

**Data leaving the device:** Only the exact text submitted by the user when clicking **Generate**, plus operation parameters and system instruction, sent over HTTPS to Google's Gemini API using the user's BYOK API key.

---

## 13. UI/UX Flows

### 13.1 AI Writing Page (`writing` sidebar route)
- Text input box (editable or pre-populated from History detail).
- Operation selector + contextual option (`tone`, `targetLanguage`, `summaryStyle`, `rewriteStyle`).
- Curated model display/switch (or quick link to Settings).
- Consent disclosure: *"Submitted text is sent to Google Gemini API using your API key."*
- **Generate** button (becomes **Cancel** during loading).
- Side-by-side **Original** vs **Generated** comparison view.
- Actions: **Accept & Insert**, **Copy**, **Replace Input**, **Reject / Discard**.

### 13.2 History Detail Integration
- Explicit **"Improve with AI"** button opens the `AI Writing` page pre-filled with the selected transcript text.
- Nothing is sent to Gemini until the user explicitly chooses an operation and clicks **Generate**.

### 13.3 Floating Widget
- **No AI Writing controls** added in Feature 11. Existing capture, transcription, and insertion UX remain untouched.

---

## 14. Error-Handling Matrix

| Code | Trigger | User-Facing Message | Retry? |
| --- | --- | --- | --- |
| `MISSING_API_KEY` | No saved `gemini.enc` | "Add your Gemini API key in Settings to use AI Writing." | No |
| `INVALID_API_KEY` | HTTP 401 / 403 | "Your Gemini API key was rejected. Check or replace it in Settings." | No |
| `MODEL_UNAVAILABLE` | HTTP 404 / deprecated model | "The selected Gemini model is unavailable. Choose another model in Settings." | No |
| `RATE_LIMITED` | HTTP 429 | "Gemini rate limit reached. Wait a moment and try again." | No |
| `NETWORK_ERROR` | Offline / DNS / socket error | "Unable to reach Google Gemini. Check your internet connection." | Yes (1x) |
| `TIMEOUT` | Exceeds 30s | "The request timed out. Try shorter text or retry." | No |
| `CANCELLED` | User clicked Cancel | "Request cancelled." | No |
| `INPUT_TOO_LARGE` | `> 12,000` chars | "Input exceeds the 12,000-character limit." | No |
| `BUSY` | Another request active | "An AI writing request is already running. Cancel it or wait." | No |
| `EMPTY_RESPONSE` | Missing/blank `response.text` | "Gemini returned an empty response. Try again." | No |
| `PROVIDER_ERROR` | Other 5xx / SDK error | "Gemini could not complete this request right now." | Yes (1x on 5xx) |

---

## 15. Testing Strategy

### Automated Tests (Mocked Gemini — Zero API Quota)
- Credential save, replace, validate, remove, and `safeStorage` unavailable handling.
- All 6 writing operations (prompt builder, request/response schemas, service execution).
- Empty input, oversized input (`> 12,000` chars), malformed/empty provider output.
- Network error, timeout, HTTP 401/403/404/429/5xx, cancellation, concurrent `BUSY` lock.
- Prompt-injection delimiter verification.
- API key leakage & sensitive-text logging assertions.
- Preview/comparison UI, explicit Accept/Reject/Copy/Insert flow, History detail handoff.
- Regression checks ensuring Deepgram, Whisper.cpp, Floating Widget, and History remain unchanged.

### Controlled Real-Provider Smoke Tests (Manual, Minimal Quota)
1. Save valid Gemini key → Validate Connection → confirm key is never echoed.
2. Run 1 short English `grammar` request, 1 `translate` (`en` → `hi` and `hinglish`), and 1 `tone` (`professional`).
3. Verify Cancel on an in-flight request.
4. Verify **Accept & Insert** into Notepad via `TextInsertionManager`.
5. Remove key → confirm `gemini.enc` is deleted and missing-key state renders.

---

## 16. Implementation Phases (After Explicit Approval)

1. **Phase 11.1 — Contracts & Credentials:** Shared types/schemas, `gemini-models.ts`, `GeminiCredentialManager`, `Settings → GeminiSection.tsx`.
2. **Phase 11.2 — Core Service:** `WritingOperationRegistry`, `WritingPromptBuilder`, `WritingResponseValidator`, `GeminiProvider` (`@google/genai`), `WritingIntelligenceService`, unit tests.
3. **Phase 11.3 — IPC & Preload:** `writing-handlers.ts`, `register-handlers.ts`, `preload/index.ts`, `CleanupManager` registration, `TextInsertionManager.insertApprovedText`.
4. **Phase 11.4 — UI:** `WritingPage.tsx`, `ComparisonView.tsx`, sidebar route `writing`, History detail `"Improve with AI"` handoff, RTL tests.
5. **Phase 11.5 — Docs & Verification:** Update ADR-009, architecture/security/testing/roadmap/status docs; run `typecheck`, `lint`, `test`, `build`, and controlled Windows smoke tests.

---

## 17. Acceptance Criteria

- All four approved architectural decisions are implemented without drift.
- All six writing operations pass mocked tests and controlled real-key smoke tests.
- Gemini key is DPAPI-encrypted in `gemini.enc` and never exposed to renderer or logs.
- No automatic transcript submission; preview/comparison required before any Copy or Insert.
- Zero SQLite usage table and zero persistence of prompts/outputs.
- Floating Widget contains no AI Writing controls.
- Deepgram, Whisper.cpp, History, and Text Insertion regressions remain green.
- Full verification pipeline (`typecheck`, `lint`, `test`, `build`) passes with zero errors.

---

## 18. Remaining Technical Uncertainties

1. **Exact `@google/genai` version & Electron 45 bundling:** Confirm the latest `@google/genai` package version builds cleanly in `electron-vite` main-process SSR bundle (mark external in `electron.vite.config.ts` if needed) during Phase 11.1.
2. **Live account availability & quota:** Confirm `gemini-3.5-flash-lite` and `gemini-3.6-flash` are both enabled on the user's Google AI Studio free/paid tier during controlled smoke testing.
3. **Hinglish output quality:** Evaluate prompt phrasing for natural Roman-script Hinglish vs Devanagari output during manual smoke tests and tune `WritingPromptBuilder` if needed.
