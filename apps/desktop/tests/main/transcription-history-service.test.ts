import Database from 'better-sqlite3';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { TranscriptSegment } from '@voiceflow/shared-types';
import { transcriptionHistoryMigration } from '../../src/main/database/migrations/007-transcription-history.js';
import { TranscriptionRepository } from '../../src/main/database/repositories/transcription-repository.js';
import { TranscriptionHistoryService } from '../../src/main/history/transcription-history-service.js';

function makeSegment(overrides: Partial<TranscriptSegment> = {}): TranscriptSegment {
  return {
    sessionId: 'sess-1',
    sequence: 0,
    text: 'Finalized segment',
    isFinal: true,
    speechFinal: true,
    confidence: 0.95,
    start: 0,
    end: 1.5,
    timestamp: '2026-12-27T00:00:00.000Z',
    ...overrides,
  };
}

describe('TranscriptionHistoryService', () => {
  let db: Database.Database;
  let repository: TranscriptionRepository;

  beforeEach(() => {
    db = new Database(':memory:');
    transcriptionHistoryMigration.up(db);
    repository = new TranscriptionRepository(db);
  });

  afterEach(() => {
    db.close();
  });

  it('persists finalized segments only and skips interim, empty, and duplicate events', () => {
    const onUpdated = vi.fn();
    const service = new TranscriptionHistoryService({ repository, onUpdated });
    service.trackSessionLanguage('sess-1', 'multi');

    expect(service.recordSegment(makeSegment({ isFinal: false }))).toBeNull();
    expect(service.recordSegment(makeSegment({ text: '   ' }))).toBeNull();

    const saved = service.recordSegment(makeSegment({ sequence: 0, text: 'Hello ji' }));
    expect(saved).not.toBeNull();
    expect(saved?.language).toBe('multi');

    // Duplicate session + sequence
    expect(service.recordSegment(makeSegment({ sequence: 0, text: 'Hello ji' }))).toBeNull();
    expect(onUpdated).toHaveBeenCalledTimes(1);

    const page = service.getPage();
    expect(page.total).toBe(1);
    expect(page.items[0]?.preview).toBe('Hello ji');
  });

  it('swallows database errors without crashing active transcription', () => {
    const failingRepo = {
      insert: vi.fn(() => {
        throw new Error('SQLITE_BUSY');
      }),
    } as unknown as TranscriptionRepository;

    const service = new TranscriptionHistoryService({ repository: failingRepo });
    expect(() => service.recordSegment(makeSegment())).not.toThrow();
    expect(service.recordSegment(makeSegment())).toBeNull();
  });
});
