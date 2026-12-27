# Feature 18 — Voice Intelligence & Adaptive Speech Recognition

## 1. Objective

Upgrade Voiceflow's speech recognition pipeline to deliver more accurate, readable, and personalized finalized transcriptions across English, Hindi, Hinglish, Devanagari, and technical vocabulary while preserving:

- Strict separation of **raw provider transcription → deterministic normalization → optional user-approved AI writing**.
- Honest provider capability reporting (never inventing confidence scores or streaming support for Whisper).
- Full offline compatibility (zero Gemini or network dependency for normalization).
- Strict 3-way speech routing isolation (`voice_typing`, `conversation`, `voice_command`).

## 2. High-Level Design (HLD)

```mermaid
flowchart LR
  Provider["Deepgram / Whisper"] --> Validate["Transcript Validation"]
  Validate --> Intel["SpeechIntelligenceService"]
  Intel --> Norm["TranscriptNormalizer (final only)"]
  Dict["Personal Dictionary"] -.->|safe word-boundary replacements| Norm
  Prefs[("speech_intelligence_settings (Migration 015)")] --> Intel
  Norm --> Route{"SpeechSessionPurpose"}
  Route -->|voice_typing| VT["Widget + History + TextInsertionManager"]
  Route -->|conversation| Conv["ConversationService"]
  Route -->|voice_command| Cmd["VoiceCommandService"]
```

## 3. Provider Capability Matrix (Verified Against Current Integration)

| Capability | Deepgram (`nova-3` WS) | Whisper (`whisper.cpp` CLI) |
| --- | --- | --- |
| Streaming transcription | Yes | No |
| Batch transcription | No | Yes |
| Partial (interim) transcripts | Yes | No |
| Final transcripts | Yes | Yes |
| Language selection | Yes (`en`, `hi`, `multi`) | Yes (`en`, `hi`, `multi`) |
| Vocabulary hints | Yes (`keyterm` query params) | Yes (`--prompt` bounded string) |
| Confidence score | Yes (when returned by API) | **No** (`unavailable` — never invented) |
| Word-level confidence | Supported by API schema | **No** |
| Punctuation | Provider + local cleanup | Local deterministic cleanup |
| Cancellation | Yes | Yes (process kill) |

## 4. Low-Level Design (LLD)

### Main-Process Modules (`apps/desktop/src/main/services/speech/intelligence/`)
- `provider-capability-registry.ts` — Static honest capability descriptors for `deepgram` and `whisper-local`.
- `transcript-normalizer.ts` — Pure deterministic normalizer for **finalized** segments only:
  - Unicode NFKC normalization preserving Devanagari combining marks (`\p{M}`).
  - Whitespace and repeated punctuation cleanup.
  - Preserves URLs, email addresses, and code-like identifiers.
  - Safe word-boundary Personal Dictionary preferred replacements (disabled entries ignored).
  - Latin-only sentence capitalization and terminal period (never aggressively alters Hinglish/Devanagari).
  - Safe fallback to raw provider transcript on any exception.
- `speech-intelligence-service.ts` — Persists `speech_intelligence_settings`, classifies confidence (`high` | `review` | `unavailable`), exposes provider capabilities, and processes finalized segments.

### Migration `015-speech-intelligence.ts`
- Singleton table `speech_intelligence_settings` (`id = 'default'`):
  - `normalization_enabled INTEGER DEFAULT 1`
  - `punctuation_cleanup_enabled INTEGER DEFAULT 1`
  - `capitalize_sentences_enabled INTEGER DEFAULT 1`
  - `dictionary_replacements_enabled INTEGER DEFAULT 1`
  - `confidence_indicators_enabled INTEGER DEFAULT 1`
  - `review_confidence_threshold REAL DEFAULT 0.75`
  - `updated_at INTEGER`
- Zero raw audio, raw transcript archives, or telemetry stored.

## 5. Low-Confidence Transcript Review & Manual Correction UI
- **Floating Widget (`FloatingWidget.tsx`):** Strictly in-memory (no new SQLite migration) review bar appears **only** for finalized `voice_typing` segments when:
  - Provider is **not** `whisper-local` (never invents confidence for Whisper).
  - `confidenceIndicatorsEnabled` is `true` in Feature 18 settings.
  - Provider supplies a valid finite confidence value in `[0, 1]` strictly below the configured `reviewConfidenceThreshold`.
- Users can click **Correct** (inline input, validates non-empty, replaces segment text in place), **Dismiss** (preserves original text and hides warning), and after applying a correction optionally click **Add to Dictionary** (calls existing `api.dictionary.add`, duplicate-safe).
- High-confidence segments and Whisper segments retain their normal display with zero false warnings.

## 6. Privacy & Security Guarantees
- Zero automatic Gemini calls or rewriting.
- Zero background listening or external application inspection.
- No invented confidence scores when a provider omits confidence metadata.
- Original provider transcript is preserved if normalization throws or is disabled.
