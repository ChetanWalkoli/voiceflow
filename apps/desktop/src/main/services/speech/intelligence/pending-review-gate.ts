import type {
  SpeechLanguage,
  SpeechProviderId,
  TranscriptSegment,
} from '@voiceflow/shared-types';
import type { SpeechIntelligenceService } from './speech-intelligence-service.js';

export interface PendingReviewEntry {
  readonly id: string;
  readonly sessionId: string;
  readonly segment: TranscriptSegment;
  readonly language: SpeechLanguage;
}

export type ReviewResolution =
  | {
      readonly ok: true;
      readonly segment: TranscriptSegment;
      readonly language: SpeechLanguage;
    }
  | {
      readonly ok: false;
    };

/**
 * In-memory insertion & history gate for low-confidence finalized `voice_typing`
 * segments. Guarantees exact-once delivery on Correct or Dismiss, prevents
 * Whisper from ever being held, and discards stale/cancelled segments cleanly.
 */
export class PendingReviewGate {
  private readonly entries = new Map<string, PendingReviewEntry>();

  constructor(private readonly intelligence: SpeechIntelligenceService) {}

  shouldHold(segment: TranscriptSegment, providerId: SpeechProviderId): boolean {
    if (!segment.isFinal || !segment.text.trim()) {
      return false;
    }
    // Never invent or gate on confidence for Whisper local CLI
    if (providerId === 'whisper-local') {
      return false;
    }
    return this.intelligence.classifyConfidence(segment.confidence) === 'review';
  }

  hold(segment: TranscriptSegment, language: SpeechLanguage): string {
    const id = `${segment.sessionId}-${segment.sequence}`;
    this.entries.set(id, {
      id,
      sessionId: segment.sessionId,
      segment,
      language,
    });
    return id;
  }

  resolve(
    reviewId: string,
    action: 'correct' | 'dismiss',
    correctedText?: string,
  ): ReviewResolution {
    const entry = this.entries.get(reviewId);
    if (!entry) {
      return { ok: false };
    }
    // Atomically remove so repeated Apply/Dismiss can never insert twice.
    this.entries.delete(reviewId);

    if (action === 'correct') {
      const nextText = (correctedText ?? '').trim();
      if (!nextText) {
        return { ok: false };
      }
      return {
        ok: true,
        segment: {
          ...entry.segment,
          text: nextText,
        },
        language: entry.language,
      };
    }

    return {
      ok: true,
      segment: entry.segment,
      language: entry.language,
    };
  }

  hasPending(reviewId: string): boolean {
    return this.entries.has(reviewId);
  }

  clearSession(sessionId: string): void {
    for (const [id, entry] of this.entries) {
      if (entry.sessionId === sessionId) {
        this.entries.delete(id);
      }
    }
  }

  clearAll(): void {
    this.entries.clear();
  }
}
