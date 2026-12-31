# Voiceflow AI — Milestone 24: Performance Baseline

**Date:** 2026-12-31  
**Git Baseline:** `f4acca0` (`origin/main`, clean working tree)  
**Hardware / OS:** Microsoft Windows 11 Home Single Language 10.0.26300 (64-bit), 12th Gen Intel Core i5-12450HX (8 cores / 12 logical processors), 15.7 GB RAM  
**Runtime:** Node.js `v26.12.0`, pnpm `12.5.1`, Electron `45.8.2`

---

## 1. Measurement Methodology

- **Whisper audio pipeline:** Synthetic 16 kHz mono PCM16 chunk streams (8,192-byte chunks) for 30s, 60s, and 300s recordings, averaged over 25 iterations (10 for 300s).
- **SQLite query plans & timings:** `better-sqlite3` in-memory database seeded with 5,000 `transcription_history` rows, 2,000 `personal_dictionary` rows, and 1,000 `conversation_messages` rows; `EXPLAIN QUERY PLAN` + 100-iteration average timing.
- **Automated test suite:** `pnpm test` (`vitest` v5.1.2) from Milestone 23 verified run.
- **Live GUI/hardware metrics (cold Electron window start, real mic/Deepgram/Gemini network RTT, 30-min Task Manager idle):** Marked **Not measured** in this headless CLI session and listed in the manual Windows acceptance checklist.

---

## 2. Baseline Measurements

### A. Whisper Audio Processor (`isSilence()` + `toWavBuffer()`)
| Duration | PCM16 Size | Avg Latency (Measured) | Allocations per Finalize |
| --- | --- | --- | --- |
| 30s | 0.92 MB | `2.78 ms` | ~`2.75 MB` (3× copy) |
| 60s | 1.83 MB | `5.05 ms` | ~`5.49 MB` (3× copy) |
| 300s | 9.16 MB | `15.88 ms` | ~`27.47 MB` (3× copy) |

**Root cause:** `WhisperLocalProvider.finalizeAndClose()` calls `processor.isSilence()` (which calls `combinePcm()`) and then `processor.toWavBuffer()` (which calls `combinePcm()` a second time and then `Buffer.concat()`).

### B. SQLite Queries & Plans
| Query | Avg Latency (Measured) | `EXPLAIN QUERY PLAN` |
| --- | --- | --- |
| `history_page_20` | `0.121 ms` | `SCAN transcription_history USING INDEX idx_transcription_history_created_at ; USE TEMP B-TREE FOR LAST TERM OF ORDER BY` |
| `history_search_like` | `0.065 ms` | `SCAN transcription_history USING INDEX idx_transcription_history_created_at ; USE TEMP B-TREE FOR LAST TERM OF ORDER BY` |
| `dict_enabled_all` | **`1.746 ms`** | `SEARCH personal_dictionary USING INDEX idx_personal_dictionary_enabled (enabled=?) ; USE TEMP B-TREE FOR ORDER BY` |
| `conv_msgs_lookup` | `0.074 ms` | `SEARCH conversation_messages USING INDEX idx_conversation_messages_lookup (conversation_id=?)` |

### C. Test Suite Overhead (`PERF-01`)
| Suite | Duration (Measured) | Environment Overhead |
| --- | --- | --- |
| `@voiceflow/desktop` (67 files, 253 tests) | **`49.16 s`** | **64% (`jsdom` created 67 times, even for Node-only `tests/main/**`)** |

---

## 3. Identified Optimization Priorities

1. **`PERF-AUDIO-01` (High):** Eliminate double `combinePcm()` and `Buffer.concat()` in `WhisperAudioProcessor` (stream RMS over chunks + single-allocation WAV encoding).
2. **`PERF-DB-01` (Medium):** Add additive migration `017-performance-indexes.ts` with composite indexes `idx_transcription_history_created_at_id` and `idx_personal_dictionary_enabled_updated_at` to remove `USE TEMP B-TREE` sorts.
3. **`PERF-TEST-01` (Medium):** Split `apps/desktop/vitest.config.ts` into `node` (`tests/main/**`) and `jsdom` (`tests/renderer/**`) projects to eliminate ~31s of wasted DOM creation per test run.
4. **Evaluated & left unchanged:** `conversation_messages` lookup (`0.074 ms`, already indexed optimally), `UpdateBanner` (already state-isolated from `AppRouter`), `UpdateManager` (15s startup delay / 6h interval, zero polling, `unref()` timers), and `SpeechSessionManager` (bounded backpressure queue already in place).
