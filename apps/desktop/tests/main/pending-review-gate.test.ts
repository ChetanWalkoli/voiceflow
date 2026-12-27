import Database from 'better-sqlite3';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { TranscriptSegment } from '@voiceflow/shared-types';
import { speechIntelligenceMigration } from '../../src/main/database/migrations/015-speech-intelligence.js';
import { PendingReviewGate } from '../../src/main/services/speech/intelligence/pending-review-gate.js';
import { SpeechIntelligenceService } from '../../src/main/services/speech/intelligence/speech-intelligence-service.js';

function makeSegment(overrides: Partial<TranscriptSegment> = {}): TranscriptSegment {
  return {
    sessionId: 'sess-1',
    sequence: 0,
    text: 'voice flow ai',
    isFinal: true,
    speechFinal: true,
    confidence: 0.45,
    start: 0,
    end: 1,
    timestamp: new Date(0).toISOString(),
    ...overrides,
  };
}

describe('PendingReviewGate — exact-once insertion & history gating', () => {
  let db: Database.Database;
  let intelligence: SpeechIntelligenceService;
  let gate: PendingReviewGate;

  beforeEach(() => {
    db = new Database(':memory:');
    speechIntelligenceMigration.up(db);
    intelligence = new SpeechIntelligenceService({ db });
    gate = new PendingReviewGate(intelligence);
  });

  afterEach(() => {
    db.close();
  });

  it('does not hold high-confidence, missing-confidence, or Whisper segments', () => {
    expect(gate.shouldHold(makeSegment({ confidence: 0.9 }), 'deepgram')).toBe(false);
    expect(gate.shouldHold(makeSegment({ confidence: 0.75 }), 'deepgram')).toBe(false);
    expect(gate.shouldHold(makeSegment({ confidence: null }), 'deepgram')).toBe(false);
    expect(gate.shouldHold(makeSegment({ confidence: 0.2 }), 'whisper-local')).toBe(false);
    expect(gate.shouldHold(makeSegment({ isFinal: false, confidence: 0.2 }), 'deepgram')).toBe(false);
  });

  it('holds low-confidence Deepgram segment and resolves Correct exactly once', () => {
    const seg = makeSegment({ confidence: 0.42 });
    expect(gate.shouldHold(seg, 'deepgram')).toBe(true);

    const reviewId = gate.hold(seg, 'en');
    expect(gate.hasPending(reviewId)).toBe(true);

    const resolved = gate.resolve(reviewId, 'correct', 'Voiceflow AI');
    expect(resolved.ok).toBe(true);
    if (resolved.ok) {
      expect(resolved.segment.text).toBe('Voiceflow AI');
      expect(resolved.language).toBe('en');
    }

    // Duplicate Apply/Dismiss must never succeed or re-insert
    expect(gate.resolve(reviewId, 'correct', 'Voiceflow AI')).toEqual({ ok: false });
    expect(gate.resolve(reviewId, 'dismiss')).toEqual({ ok: false });
    expect(gate.hasPending(reviewId)).toBe(false);
  });

  it('resolves Dismiss with original text exactly once', () => {
    const seg = makeSegment({ sequence: 2, text: 'raw phrase', confidence: 0.4 });
    const reviewId = gate.hold(seg, 'hi');

    const resolved = gate.resolve(reviewId, 'dismiss');
    expect(resolved.ok).toBe(true);
    if (resolved.ok) {
      expect(resolved.segment.text).toBe('raw phrase');
      expect(resolved.language).toBe('hi');
    }
    expect(gate.resolve(reviewId, 'dismiss')).toEqual({ ok: false });
  });

  it('discards pending items on session reset and shutdown without inserting', () => {
    const idA = gate.hold(makeSegment({ sessionId: 'old', sequence: 0 }), 'en');
    const idB = gate.hold(makeSegment({ sessionId: 'new', sequence: 0 }), 'en');

    gate.clearSession('old');
    expect(gate.hasPending(idA)).toBe(false);
    expect(gate.resolve(idA, 'dismiss')).toEqual({ ok: false });
    expect(gate.hasPending(idB)).toBe(true);

    gate.clearAll();
    expect(gate.hasPending(idB)).toBe(false);
  });
});
