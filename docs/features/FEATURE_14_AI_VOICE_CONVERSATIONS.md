# Feature 14 — AI Voice Conversations

## 1. Objective

Transform Voiceflow AI into a two-way conversational voice assistant that reuses existing speech recognition (Deepgram realtime / whisper.cpp offline batch), Gemini BYOK credentials (`GeminiCredentialManager` + `@google/genai`), SQLite persistence, and typed IPC/preload security boundaries.

## 2. High-Level Design (HLD)

### Overall Architecture

```mermaid
flowchart LR
  subgraph Renderer["Renderer (React + TS, sandboxed)"]
    UI["ConversationsPage"]
    TTS["TtsService (SpeechSynthesis)"]
    Audio["AudioEngine (16kHz PCM16)"]
  end

  subgraph Preload["Preload (contextBridge)"]
    API["window.voiceflow.conversation"]
  end

  subgraph Main["Electron Main Process"]
    IPC["conversation-handlers.ts"]
    SVC["ConversationService"]
    REPO["ConversationRepository"]
    GEM["GeminiConversationProvider"]
    CREDS["GeminiCredentialManager"]
    STT["SpeechSessionManager (Deepgram / Whisper)"]
    DB[("SQLite (Migration 012)")]
  end

  UI --> API
  Audio -->|PCM16 chunks| STT
  STT -->|transcript events| UI
  API --> IPC --> SVC
  SVC --> REPO --> DB
  SVC --> GEM
  SVC --> CREDS
  GEM -->|stream deltas| IPC --> UI
  UI --> TTS
```

### Conversation Data Flow

```mermaid
sequenceDiagram
  actor User
  participant UI as ConversationsPage
  participant Audio as AudioEngine
  participant STT as SpeechSessionManager
  participant Main as ConversationService
  participant Gem as GeminiConversationProvider
  participant DB as SQLite
  participant TTS as Browser TTS

  User->>UI: Start Listening
  UI->>Audio: capture 16kHz PCM16
  UI->>STT: startSession()
  STT-->>UI: interim/final TranscriptSegment
  User->>UI: Finish Turn
  UI->>STT: stopSession()
  UI->>Main: sendMessage({ conversationId, requestId, content, modelId })
  Main->>DB: insert user message (transactional)
  Main->>Gem: streamReply(history, prompt)
  Gem-->>Main: text deltas
  Main-->>UI: conversation:stream-event (guarded by requestId)
  Main->>DB: insert assistant message
  Main-->>UI: final ConversationTurnResult
  UI->>TTS: speak(assistantText)
```

### Conversation Lifecycle State Machine

```mermaid
stateDiagram-v2
  [*] --> idle
  idle --> listening: Start Listening
  listening --> transcribing: Finish Turn
  transcribing --> processing: Transcript Ready
  processing --> responding: First Stream Delta
  responding --> speaking: TTS Started
  speaking --> idle: Speech Finished
  listening --> idle: Cancel
  transcribing --> idle: Cancel
  processing --> interrupted: Cancel Generation
  responding --> interrupted: Cancel Generation
  speaking --> interrupted: Interrupt Speech
  interrupted --> idle: Reset
  listening --> error: Provider Error
  processing --> error: Gemini Error
  responding --> error: Stream Error
  error --> idle: Dismiss / Retry
```

### Interruption & Cancellation Flow

- **Cancel while generating:** Calls `conversation.cancel({ requestId })` which aborts the active `AbortController` in `ConversationService`; late deltas are discarded by `requestId` mismatch.
- **Interrupt while speaking:** Calls `ttsService.cancel()` synchronously in the renderer, clears speaking state, and transitions back to `idle` so the user can immediately start a new turn.
- **Stale event protection:** Every stream event carries `conversationId` and `requestId`. The renderer ignores events whose IDs do not match the currently active request.

### Security & Privacy Guarantees

- Reuses `GeminiCredentialManager` (`safeStorage`/DPAPI). No API keys ever enter the renderer, IPC responses, or logs.
- Raw microphone audio is never persisted.
- Conversation text is never logged.
- User messages and prior history are passed inside delimited `<untrusted_conversation_history>` / `<untrusted_user_message>` boundaries separate from `systemInstruction`.
- No autonomous tool execution, OS control, background wake-word listening, or automatic text insertion.

## 3. Low-Level Design (LLD)

### Database Schema — Migration `012-conversations.ts`

- `conversations`: `id TEXT PRIMARY KEY`, `title TEXT NOT NULL`, `status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','archived'))`, `model_id TEXT NOT NULL DEFAULT 'gemini-3.5-flash-lite'`, `created_at INTEGER NOT NULL`, `updated_at INTEGER NOT NULL`.
- `conversation_messages`: `id TEXT PRIMARY KEY`, `conversation_id TEXT NOT NULL REFERENCES conversations(id) ON DELETE CASCADE`, `role TEXT NOT NULL CHECK (role IN ('user','assistant'))`, `content TEXT NOT NULL`, `sequence INTEGER NOT NULL`, `created_at INTEGER NOT NULL`, `UNIQUE(conversation_id, sequence)`.
- `conversation_settings`: singleton `id TEXT PRIMARY KEY CHECK (id = 'default')`, `tts_enabled INTEGER NOT NULL DEFAULT 1`, `tts_voice_uri TEXT`, `tts_rate REAL NOT NULL DEFAULT 1.0`, `tts_pitch REAL NOT NULL DEFAULT 1.0`, `updated_at INTEGER NOT NULL`.
- Indexes: `idx_conversations_updated_at (updated_at DESC, id DESC)`, `idx_conversation_messages_lookup (conversation_id, sequence ASC)`.

### Main-Process Modules (`apps/desktop/src/main/services/conversation/`)

- `conversation-repository.ts` — Parameterized SQLite CRUD, pagination, search, transactional message appends, cascade delete, TTS settings persistence.
- `conversation-context-builder.ts` — Builds bounded multi-turn context window (max 20 recent messages, max 16,000 chars) and escapes XML delimiters.
- `conversation-prompt-builder.ts` — Produces conversational `systemInstruction` and structured `contents`.
- `gemini-conversation-provider.ts` — Dedicated `@google/genai` streaming adapter with abort, timeout, and sanitized error mapping.
- `conversation-service.ts` — Orchestrates conversations, single active request lock, streaming event callback, cancellation, and cleanup.

### IPC Channels (`conversation:*`)

- `conversation:list` / `conversation:create` / `conversation:get` / `conversation:rename` / `conversation:delete`
- `conversation:get-messages` / `conversation:delete-message`
- `conversation:send-message` / `conversation:cancel`
- `conversation:get-settings` / `conversation:update-settings`
- `conversation:stream-event` (main → renderer push)

### Renderer Modules (`apps/desktop/src/renderer/features/conversations/`)

- `tts-service.ts` — Browser-native `SpeechSynthesis` abstraction (`speak`, `cancel`, `pause`, `resume`, `getVoices`, `setVoice`, `setRate`, `setPitch`, `isAvailable`).
- `ConversationsPage.tsx` — Dedicated sidebar page with conversation list, search, rename, delete (confirmed), message timeline, push-to-talk controls (`Start Listening`, `Finish Turn`, `Cancel`, `Interrupt`), and TTS settings panel.

## 4. Deferred / Out of Scope

- Continuous always-on listening / automatic VAD / wake-word detection.
- Paid cloud TTS providers or voice cloning.
- Autonomous computer control, tool calling, or cloud conversation sync.
- Multi-agent workflows.
