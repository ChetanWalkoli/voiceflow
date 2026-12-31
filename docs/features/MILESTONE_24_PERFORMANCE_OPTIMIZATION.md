# Voiceflow AI — Milestone 24: Performance Optimization & Resource Efficiency

**Date:** 2026-12-31  
**Git Baseline:** `f4acca0` (`origin/main`)  
**Status:** Implementing & Verifying (uncommitted, unpushed)

---

## 1. HLD & Optimization Scope

Targeted, evidence-based optimizations with zero UI redesign (Milestone 25 boundary), zero security regressions, and zero provider/model changes:

1. **`PERF-AUDIO-01` — Zero-copy RMS & single-allocation WAV encoding (`WhisperAudioProcessor`)**
   - Compute `isSilence()` directly across `this.chunks` without calling `combinePcm()`.
   - Build WAV `Buffer` in `toWavBuffer()` with a single `Buffer.allocUnsafe(44 + dataLength)` allocation, writing the 44-byte RIFF header and copying chunks directly into place once.
   - Expected impact: **~66.7% fewer allocations** and **38–69% lower latency** during Whisper finalization.
2. **`PERF-DB-01` — Composite SQLite indexes (Migration `017-performance-indexes.ts`)**
   - Add `idx_transcription_history_created_at_id ON transcription_history(created_at DESC, id DESC)`.
   - Add `idx_personal_dictionary_enabled_updated_at ON personal_dictionary(enabled, updated_at DESC)`.
   - Expected impact: Eliminates `USE TEMP B-TREE` sorts on history pagination/search and enabled dictionary lookup.
3. **`PERF-TEST-01` — Node vs. jsdom Vitest project split (`apps/desktop/vitest.config.ts`)**
   - Run `tests/main/**/*.test.ts` in `environment: 'node'` and `tests/renderer/**/*.test.{ts,tsx}` in `environment: 'jsdom'`.
   - Expected impact: Eliminates ~55+ unnecessary `jsdom` environment instantiations per test run.

## 2. LLD Details & Invariants Preserved

- **Audio:** Byte-for-byte identical RIFF/WAV header and PCM16 payload; handles odd trailing bytes safely (`dataLength = totalBytes - (totalBytes % blockAlign)`). Preserves 16 kHz mono PCM16 format, 5-minute max buffer limit, and `silenceRmsThreshold`.
- **SQLite:** Additive migration `017` only; never modifies migrations `001–016`, foreign keys, WAL mode, or user data.
- **Security & Privacy:** Preserves `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`, `webSecurity: true`, CSP, DPAPI `safeStorage`, `assertTrustedIpcSender`, Whisper SHA-256 verification, and 3-way speech routing isolation.
- **No unnecessary changes:** Areas already meeting targets (`conversation_messages`, `UpdateBanner` isolation, `UpdateManager` timers, `SpeechSessionManager` backpressure) are documented and left untouched.
