# Feature 16 — Voice Commands & Desktop Assistant Actions

## 1. Objective

Provide a deterministic, privacy-first voice command system that allows users to control **Voiceflow AI itself** via explicit command activation and finalized speech recognition (reusing Deepgram / Whisper and `AudioEngine`).

**Scope boundary:** Controls Voiceflow only — not a general-purpose computer-control agent, shell runner, or LLM action executor.

## 2. High-Level Design (HLD)

```mermaid
flowchart TD
  A[User explicitly activates Command Mode] --> B[SpeechSessionManager purpose: voice_command]
  B --> C[Existing AudioEngine 16kHz PCM16]
  C --> D[Deepgram or Whisper STT]
  D -->|Final transcript only| E[Command Normalizer]
  E --> F[Deterministic Command Parser]
  F -->|Unknown| G[Show unsupported command + examples]
  F -->|Ambiguous| H[Ask user to clarify]
  F -->|Matched| I[Authoritative Main-Process Registry]
  I --> J[Action Executor Allowlist]
  J --> K[Voiceflow Action: Navigate / Theme / Session / TTS]
```

### Three-Way Speech Routing Isolation

| Purpose | Destination | Never Touches |
| --- | --- | --- |
| `voice_typing` | Widget, `TranscriptionHistoryService`, `TextInsertionManager` | `ConversationService`, `VoiceCommandService` |
| `conversation` | Main Window (`ConversationsPage`), `ConversationService` | `TextInsertionManager`, `TranscriptionHistoryService`, `VoiceCommandService` |
| `voice_command` | `VoiceCommandService` → visual/optional TTS result | `TextInsertionManager`, `ClipboardManager`, `Win32Bridge`, `TranscriptionHistoryService`, `ConversationService`, Gemini |

## 3. Low-Level Design (LLD)

### Shared Types & Schemas
- `SpeechSessionPurpose`: `'voice_typing' | 'conversation' | 'voice_command'`
- `VoiceCommandCategory`: `'navigation' | 'voice_typing' | 'conversation' | 'settings' | 'lifecycle'`
- `VoiceCommandRisk`: `'low' | 'medium' | 'high'`
- `VoiceCommandState`: `'idle' | 'starting' | 'listening' | 'processing' | 'confirming' | 'executing' | 'success' | 'error' | 'cancelled'`
- `VoiceCommandParseResult`: `{ status: 'matched' | 'unknown' | 'ambiguous', command, candidates, normalizedInput }`
- `VoiceCommandExecutionResult`: `{ ok, state, commandId, action, message, spokenFeedback, error }`

### Main-Process Modules (`apps/desktop/src/main/services/commands/`)
- `command-normalizer.ts` — case-insensitive, whitespace, punctuation, and Unicode normalization.
- `command-registry.ts` — immutable built-in catalog with unique IDs, alias collision check, risk levels, and English/Hinglish aliases.
- `command-parser.ts` — deterministic exact/alias parser returning matched, unknown, or ambiguous results (no LLM guessing).
- `voice-command-service.ts` — persists `voice_command_settings`, validates enabled state, enforces safe allowlisted action execution, and emits typed action events to the main window / widget.

### Migration `013-voice-commands.ts`
- `voice_command_settings` singleton row (`id = 'default'`): `enabled INTEGER DEFAULT 0`, `spoken_feedback_enabled INTEGER DEFAULT 1`, `updated_at INTEGER`.
- Zero command history or transcript persistence.

### Initial Command Catalog
- **Navigation (`low`):** Open dashboard, Open AI writing, Open history, Open conversations, Open settings, Open personalization, Open dictionary, Open microphone/Gemini/Deepgram settings.
- **Voice Typing (`medium`):** Start voice typing (releases command mic ownership first), Stop voice typing.
- **Conversations (`low`/`medium`):** Start new conversation, Stop speaking (cancel TTS), Stop response (cancel active Gemini generation).
- **Settings (`low`):** Enable dark mode, Enable light mode.
- **Lifecycle (`low`):** Hide Voiceflow, Show Voiceflow.

## 4. Activation & Global Shortcut Decision
- **Supported entry points:**
  1. **Floating Widget `Command` button** (distinct from `Start Mic`, shows `Command Mode: Listening / Connecting / Processing`, displays `Cancel` while active, and blocks start when disabled in Settings).
  2. **Settings → Voice Commands** (enable toggle, spoken feedback toggle, test command input, and built-in catalog).
- **Separate global shortcut decision:** `ShortcutManager` is intentionally designed around a single global activation shortcut (`CommandOrControl+Shift+Space`). Rather than introducing competing global hotkey registration state without an agreed default keybinding, command mode uses explicit widget activation and Settings controls in Feature 16. A secondary configurable shortcut can be added in a future phase if requested.

## 5. Security & Privacy Guarantees
- Disabled by default (`enabled: false`).
- Zero always-on microphone, wake-word detection, or background listening.
- Zero arbitrary shell, PowerShell, filesystem, registry, or process-execution commands.
- Renderer cannot register arbitrary executable actions or call generic `executeAction(name, args)`.
- Command transcripts are never persisted, never sent to Gemini, and never inserted into external applications.
