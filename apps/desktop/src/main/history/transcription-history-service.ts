import { randomUUID } from 'node:crypto';
import type {
  DeleteTranscriptionResult,
  SpeechLanguage,
  TranscriptSegment,
  TranscriptionHistoryDetail,
  TranscriptionHistoryPage,
} from '@voiceflow/shared-types';
import type { TranscriptionRepository } from '../database/repositories/transcription-repository.js';
import { logger } from '../services/logger.js';

export interface TranscriptionHistoryServiceOptions {
  readonly repository: TranscriptionRepository;
  readonly onUpdated?: () => void;
}

/**
 * Coordinates persistence of finalized Deepgram transcript segments into SQLite.
 * Guarantees interim/empty/duplicate segments are skipped and storage errors never
 * crash active microphone capture or speech sessions. Never logs transcript text.
 */
export class TranscriptionHistoryService {
  private readonly repository: TranscriptionRepository;
  private onUpdated: (() => void) | undefined;
  private readonly sessionLanguages = new Map<string, SpeechLanguage>();

  constructor(options: TranscriptionHistoryServiceOptions) {
    this.repository = options.repository;
    this.onUpdated = options.onUpdated;
  }

  setUpdatedListener(listener: (() => void) | undefined): void {
    this.onUpdated = listener;
  }

  trackSessionLanguage(sessionId: string, language: SpeechLanguage): void {
    this.sessionLanguages.set(sessionId, language);
  }

  forgetSession(sessionId: string): void {
    this.sessionLanguages.delete(sessionId);
  }

  recordSegment(
    segment: TranscriptSegment,
    fallbackLanguage: SpeechLanguage = 'en',
  ): TranscriptionHistoryDetail | null {
    if (!segment.isFinal) {
      return null;
    }

    const trimmed = segment.text.trim();
    if (!trimmed) {
      return null;
    }

    const parsedTimestamp = Date.parse(segment.timestamp);
    const now = Number.isFinite(parsedTimestamp) ? parsedTimestamp : Date.now();
    const language = this.sessionLanguages.get(segment.sessionId) ?? fallbackLanguage;

    try {
      const saved = this.repository.insert({
        id: randomUUID(),
        sessionId: segment.sessionId,
        sequence: segment.sequence,
        text: trimmed,
        language,
        createdAt: now,
        updatedAt: now,
      });

      if (saved) {
        logger.debug(
          { id: saved.id, sessionId: saved.sessionId, sequence: saved.sequence, language },
          'Finalized transcript segment persisted',
        );
        this.onUpdated?.();
      }

      return saved;
    } catch (error) {
      logger.error(
        { err: error, sessionId: segment.sessionId, sequence: segment.sequence },
        'Failed to persist finalized transcript segment',
      );
      return null;
    }
  }

  getPage(options: { page?: number | undefined; pageSize?: number | undefined } = {}): TranscriptionHistoryPage {
    return this.repository.getPage(options);
  }

  search(options: {
    query: string;
    page?: number | undefined;
    pageSize?: number | undefined;
  }): TranscriptionHistoryPage {
    return this.repository.search(options);
  }

  getById(id: string): TranscriptionHistoryDetail | null {
    return this.repository.getById(id);
  }

  delete(id: string): DeleteTranscriptionResult {
    const result = this.repository.delete(id);
    if (result.deleted) {
      logger.debug({ id }, 'Transcription history entry deleted');
      this.onUpdated?.();
    }
    return result;
  }
}
