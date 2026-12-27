# Feature 13 — Context-Aware Writing & Personalization

## 1. Objective
Extend Voiceflow AI's Gemini Writing Intelligence (Feature 11) and Personal Dictionary (Feature 12) with user-controlled writing preferences, built-in and custom writing contexts, and bounded personalization context.

## 2. Privacy & Security Guarantees
- **Application context detection is disabled by default** (`applicationContextEnabled: false`) and no background monitoring, screenshots, OCR, keylogging, clipboard scraping, or raw window title transmission is implemented.
- **No automatic Gemini requests** — text and personalization context are sent only when the user explicitly clicks **Improve with AI**.
- **Untrusted prompt boundary** — resolved preferences, custom rules, and custom context instructions are placed inside `<untrusted_writing_context>` tags inside `contents` (escaping closing delimiters), never concatenated into privileged `systemInstruction`.
- **Zero persistence of prompts or outputs** — only preferences and custom context definitions are stored locally in SQLite.
- Resetting personalization **never** deletes Personal Dictionary entries.

## 3. Data Model — Migration `011-personalization.ts`
- `writing_preferences` (singleton row `id = 'default'`): `preferred_language`, `default_tone`, `formality`, `response_length`, `writing_style`, `personalization_enabled`, `application_context_enabled`, `default_context_id`, `custom_rules_json`, `updated_at`.
- `custom_writing_contexts`: `id`, `name`, `description`, `preferred_language`, `tone`, `formality`, `response_length`, `writing_style`, `custom_instructions`, `enabled`, `created_at`, `updated_at`.

## 4. Context Resolution Precedence
1. Explicit operation-specific option selected by the user (e.g., `tone` or `targetLanguage`).
2. Explicitly selected writing context (built-in or custom).
3. User's saved writing preferences.
4. Built-in `general` fallback (if a selected custom context was deleted).

## 5. Application Context Detection Status
- **Status: Deferred** (not implemented in Feature 13).
- **Rationale:** Avoiding background OS window polling, executable inspection, OCR, screenshots, and clipboard scraping keeps the desktop app privacy-first and lightweight.
- **Current workflow:** Manual context selection (built-in and custom contexts) works independently on the AI Writing page and in Settings → Personalization. `applicationContextEnabled` remains `false` by default in migration `011-personalization.ts`. No background monitoring was introduced.
