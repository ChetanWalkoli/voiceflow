# Voiceflow AI — Milestone 24: Performance Results (Before vs. After)

**Date:** 2026-12-31  
**Git Baseline:** `f4acca0` (`origin/main`)  
**Hardware / OS:** Windows 11 Home Single Language 10.0.26300 (64-bit), Intel Core i5-12450HX (8C/12T), 15.7 GB RAM, Node.js `v26.12.0`

---

## 1. Whisper Audio Processor (`PERF-AUDIO-01`)

| Metric | Baseline (Measured) | Optimized (Measured) | Delta | Status |
| --- | --- | --- | --- | --- |
| 30s finalize (`isSilence` + `toWavBuffer`) | `2.78 ms` | `1.51 ms` | **−45.7%** | Measured |
| 60s finalize (`isSilence` + `toWavBuffer`) | `5.05 ms` | `1.57 ms` | **−68.9%** | Measured |
| 300s (5m) finalize (`isSilence` + `toWavBuffer`) | `15.88 ms` | `9.89 ms` | **−37.7%** | Measured |
| 300s memory allocations per finalize | ~`27.47 MB` (3× copy) | ~`9.16 MB` (1× copy) | **−66.7%** | Measured |

---

## 2. SQLite Query Performance (`PERF-DB-01`, Migration `017`)

Dataset: 5,000 `transcription_history` rows, 2,000 `personal_dictionary` rows, 1,000 `conversation_messages` rows (100-iteration average).

| Query | Baseline (Measured) | Optimized (Measured) | Delta | Query Plan Change | Status |
| --- | --- | --- | --- | --- | --- |
| `history_page_20` | `0.121 ms` | `0.011 ms` | **−90.9% (11.0×)** | Removed `USE TEMP B-TREE` | Measured |
| `history_search_like` | `0.065 ms` | `0.015 ms` | **−76.9% (4.3×)** | Removed `USE TEMP B-TREE` | Measured |
| `dict_enabled_all` | `1.746 ms` | `0.845 ms` | **−51.6% (2.1×)** | Removed `USE TEMP B-TREE` | Measured |
| `conv_msgs_lookup` | `0.074 ms` | `0.040 ms` | Already optimal | Unchanged (`idx_conversation_messages_lookup`) | Measured |

---

## 3. Developer & CI Test Suite (`PERF-TEST-01`)

| Suite | Baseline (Measured) | Optimized (Measured) | Delta | Status |
| --- | --- | --- | --- | --- |
| `@voiceflow/desktop` (67 files) | `49.16 s` (64% `jsdom`) | **`6.82 s`** (35% env) | **−86.1% (7.2×)** | Measured |

---

## 4. Not Measured (Requires Live Windows GUI / External Services)

| Metric | Status | Reason |
| --- | --- | --- |
| Cold Electron window startup / tray / widget paint | Not measured | Headless CLI session |
| Real microphone / Deepgram WebSocket / Gemini network RTT | Not measured | Requires live hardware & API keys |
| 15–30 min Task Manager RSS / CPU idle soak | Not measured | Manual Windows acceptance test |

---

## 5. Manual Windows Acceptance Checklist

- [ ] Launch installed Voiceflow AI after reboot and confirm snappy window, tray, and floating widget startup.
- [ ] Run repeated Deepgram and offline Whisper voice-typing sessions (English/Hindi/Hinglish); confirm review gating and insertion remain intact.
- [ ] Run repeated Gemini writing and conversation sessions; confirm cancellation and TTS cleanup.
- [ ] Leave idle 15–30 minutes and verify Task Manager CPU/RAM stabilize with zero orphaned `whisper-cli.exe` processes.
- [ ] Close widget/main window during active work and verify clean shutdown.
