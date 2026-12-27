# Feature 17 — Smart Command Discovery & Personalized Suggestions

## 1. Objective

Improve discoverability and personalization of Feature 16's deterministic voice command engine without compromising privacy, security, or deterministic execution.

**Core principle:** Suggestions may be contextual and personalized; command execution remains strictly deterministic through `VoiceCommandService`.

## 2. High-Level Design (HLD)

```mermaid
flowchart LR
  subgraph Renderer["Renderer (sandboxed)"]
    Page["CommandDiscoveryPage"]
    Store["App Route"]
  end

  subgraph Preload["Preload (contextBridge)"]
    API["window.voiceflow.commandDiscovery"]
  end

  subgraph Main["Electron Main Process"]
    IPC["command-discovery-handlers.ts"]
    SVC["CommandDiscoveryService"]
    REPO["CommandDiscoveryRepository"]
    REG["VoiceCommandRegistry"]
    CMD["VoiceCommandService"]
    DB[("SQLite (Migration 014)")]
  end

  Page --> API --> IPC --> SVC
  Store -->|current route| Page
  SVC --> REPO --> DB
  SVC --> REG
  CMD -->|exact built-in first, then enabled alias| SVC
  CMD -->|opt-in aggregate increment| SVC
```

## 3. Low-Level Design (LLD)

### Database Schema — Migration `014-command-discovery.ts`

- `command_discovery_settings` (singleton `id = 'default'`):
  - `contextual_suggestions_enabled INTEGER NOT NULL DEFAULT 1`
  - `personal_aliases_enabled INTEGER NOT NULL DEFAULT 1`
  - `usage_based_suggestions_enabled INTEGER NOT NULL DEFAULT 0` (opt-in OFF by default)
  - `updated_at INTEGER NOT NULL`
- `personal_command_aliases`:
  - `id TEXT PRIMARY KEY`
  - `command_id TEXT NOT NULL`
  - `phrase TEXT NOT NULL`
  - `normalized_phrase TEXT NOT NULL UNIQUE`
  - `enabled INTEGER NOT NULL DEFAULT 1`
  - `created_at INTEGER NOT NULL`
  - `updated_at INTEGER NOT NULL`
- `command_usage_aggregates`:
  - `command_id TEXT PRIMARY KEY`
  - `execution_count INTEGER NOT NULL DEFAULT 0`
  - `last_executed_at INTEGER NOT NULL`

Zero raw audio, spoken phrases, transcripts, failed attempts, or external window titles are stored.

### Alias Resolution Precedence

1. Normalize input via existing Unicode-safe `normalizeCommandText` (preserving Devanagari `\p{M}`).
2. Check exact built-in command match first.
3. If no built-in match and `personalAliasesEnabled` is `true`, check exact enabled personal alias.
4. Reject aliases at creation time if they are empty, exceed 100 chars, exceed 50 total, duplicate an existing alias, collide with a built-in alias, or target an unknown command ID.
5. No fuzzy execution — fuzzy matching is never used to authorize command execution.

### Suggestion Ranking (Deterministic, Local-Only)

1. Current Voiceflow route relevance (explicit static mapping per `AppRoute`).
2. Aggregate successful execution count (ONLY when `usageBasedSuggestionsEnabled` is `true`).
3. Stable lexicographical tie-break by `commandId`.

## 4. Privacy & Security Guarantees

- Works 100% locally with no Gemini, Deepgram, microphone, or internet connection required.
- Opt-in usage tracking defaults to `false`; disabling stops future writes immediately.
- Zero background OS polling, window-title reading, OCR, screenshots, or telemetry.
- Aliases can only map to approved built-in command IDs — never scripts, shell commands, URLs, or arbitrary actions.
