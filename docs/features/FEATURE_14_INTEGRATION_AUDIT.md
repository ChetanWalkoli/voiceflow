# Feature 14 — Integration Audit & Concurrency Hardening

## 1. Purpose

Audit Feature 14 (**AI Voice Conversations**) against existing Features 6–13 to ensure strict workflow isolation, authoritative single microphone ownership, safe audio cleanup, reliable Gemini streaming cancellation, and stale-event-safe TTS interruption.

## 2. Confirmed Integration Findings

| Severity | Finding | Root Cause | Resolution |
| --- | --- | --- | --- |
| **Critical** | Conversation transcripts were routed into `TextInsertionManager` and `TranscriptionHistoryService`. | `AppLifecycle` forwarded every `SpeechSessionManager` final transcript unconditionally to insertion and history. | Added typed `SpeechSessionPurpose` (`'voice_typing' \| 'conversation'`). `AppLifecycle` now routes `'conversation'` transcripts exclusively to the main window; `'voice_typing'` keeps Feature 8/9 behavior unchanged. |
| **Critical** | No authoritative microphone owner check with actionable conflict error. | `SpeechSessionManager` tracked only session state, not which feature owned the active session. | Added `purpose` ownership state in `SpeechSessionManager` with `getActivePurpose()`. Starting a second workflow while active returns `ok: false` with a clear conflict error without replacing the active owner. |
| **High** | Switching conversations or unmounting `ConversationsPage` did not cancel an active Gemini request or stop active conversation mic capture. | Cleanup only called `ttsRef.current?.cancel()`. | Updated `ConversationsPage` to cancel active generation and stop active conversation speech sessions on conversation switch and unmount. |
| **Medium** | Delayed `SpeechSynthesis` events (`onstart`/`onend`/`onerror`) from a cancelled utterance could overwrite a newer utterance's speaking state. | `BrowserTtsService` had no utterance generation token. | Added incrementing `utteranceToken` in `BrowserTtsService` so stale callbacks are ignored. |
| **Medium** | `ConversationService` reused `WRITING_BUSY` instead of a conversation-specific error code. | Shared error union lacked `CONVERSATION_BUSY`. | Added `CONVERSATION_BUSY` to `WritingErrorCode` while preserving `WRITING_BUSY` for Feature 11 compatibility. |

## 3. Speech Routing Isolation

- **Voice Typing (`voice_typing`):** `AudioEngine → SpeechSessionManager → Deepgram/Whisper → Widget + TranscriptionHistoryService + TextInsertionManager → External App`.
- **AI Conversations (`conversation`):** `AudioEngine → SpeechSessionManager → Deepgram/Whisper → Main Window (ConversationsPage) → ConversationService → Gemini → BrowserTtsService`.
- **Guarantee:** Conversation transcripts **never** invoke `TextInsertionManager`, `ClipboardManager`, `Win32Bridge`, or `TranscriptionHistoryService`.

## 4. Microphone Ownership Rules

1. Authoritative owner (`'voice_typing' | 'conversation' | null`) lives in main-process `SpeechSessionManager`.
2. Only one active owner at a time; conflicting starts fail cleanly without silent replacement.
3. Ownership is released idempotently on stop, finalize, provider error, or `dispose()`.
4. `sendAudioChunk` rejects chunks when stopped or when `sessionId` does not match the active session.

## 5. Deferred / Known Limitations

- Automatic hands-free VAD and wake-word detection remain deferred.
- Browser-native `SpeechSynthesis` voices vary across Windows installations.
- Live hardware verification (microphone, Notepad paste isolation, Deepgram/Whisper audio, Windows TTS voices) must be executed manually on Windows.
