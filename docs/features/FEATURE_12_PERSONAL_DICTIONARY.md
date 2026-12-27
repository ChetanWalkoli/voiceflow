# Feature 12 — Personal Dictionary & Vocabulary Intelligence

## 1. Objective
Give Voiceflow AI users full local control over custom vocabulary (names, technical terms, product names, abbreviations, Hindi/Devanagari & Hinglish terms) to improve:
1. **Deepgram Nova-3** real-time recognition via verified `keyterm` query hints.
2. **whisper.cpp** offline CLI transcription via verified `--prompt` initial prompt bias (`shell: false`).
3. **Gemini AI Writing** via bounded, untrusted `<untrusted_dictionary_terms>` spelling reference data.

## 2. Non-Goals & Privacy Rules
- No cloud synchronization, accounts, or team dictionaries.
- No automatic learning from transcripts, clipboard, or edits.
- No silent overwriting of duplicate terms or historical transcripts.
- Dictionary terms are **never logged**.
- Deepgram/Gemini only receive bounded enabled terms during explicit user-triggered requests.

## 3. Data Model — Migration `009-personal-dictionary.ts`
Table `personal_dictionary`:
- `id TEXT PRIMARY KEY` (UUID)
- `term TEXT NOT NULL`
- `normalized_term TEXT NOT NULL UNIQUE` (Unicode NFC + trimmed + deterministic lowercasing unless `case_sensitive = 1`)
- `category TEXT NOT NULL` (`personal | technical | abbreviation | organization | product | custom`)
- `description TEXT` (max 500 chars)
- `pronunciation TEXT` (max 200 chars)
- `aliases_json TEXT NOT NULL DEFAULT '[]'` (max 10 aliases)
- `preferred_replacement TEXT` (max 100 chars)
- `case_sensitive INTEGER NOT NULL DEFAULT 0`
- `enabled INTEGER NOT NULL DEFAULT 1`
- `created_at INTEGER NOT NULL`, `updated_at INTEGER NOT NULL`

Indexes: `idx_personal_dictionary_category`, `idx_personal_dictionary_enabled`, `idx_personal_dictionary_updated_at`.

## 4. Limits
- `maxEntries`: `1,000`
- `maxTermLength`: `100`
- `maxAliasesPerEntry`: `10`
- `maxDescriptionLength`: `500`
- `maxPronunciationLength`: `200`
- `maxDeepgramKeyterms`: `50`
- `maxWhisperPromptTerms`: `25`
- `maxGeminiTerms`: `40`

## 5. Architecture
```text
DictionaryPage / History Detail ("Add to Dictionary")
  -> Preload (window.voiceflow.dictionary, Zod-validated)
  -> Main (dictionary-handlers.ts)
     -> DictionaryService (limits, conflict checks, safe JSON import/export via Electron dialogs)
        -> DictionaryRepository (parameterized SQLite)
        -> DictionaryNormalizer (Unicode NFC, English/Hindi safe)
        -> DictionaryContextBuilder (Deepgram keyterms, Whisper --prompt, Gemini XML block)
```

## 6. Known Limitations
- STT vocabulary hints improve bias but cannot guarantee 100% recognition accuracy across all accents/noise.
- Export/import uses Electron's native file dialogs; no arbitrary renderer file paths are accepted.
- Export writes atomically via a `.tmp` file + `renameSync`; imports enforce a `2 MB` file-size limit and skip duplicates safely without overwriting existing entries.
- History integration pre-fills the selected term into the Dictionary editor for explicit review & alias entry rather than applying automated find-and-replace.
- **Migration `010-dictionary-settings.ts`:** `useDictionaryForDeepgram` defaults to `false` (cloud opt-in), `useDictionaryForGemini` defaults to `false` (cloud opt-in), and `useDictionaryForWhisper` defaults to `true` (local offline).
- **Verified `whisper-cli.exe` flag:** Confirmed locally via `C:\Users\Chetan\AppData\Roaming\Voiceflow AI\bin\whisper\whisper-cli.exe --help` that `--prompt PROMPT` is supported (`initial prompt (max n_text_ctx/2 tokens)`).
- **Deepgram aggregate limit:** Enforces both `50` max terms and a conservative `1,600`-character aggregate ceiling approximating Deepgram Nova-3's recommended 500-token limit.
