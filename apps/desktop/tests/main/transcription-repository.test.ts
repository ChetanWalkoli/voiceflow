import Database from 'better-sqlite3';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { transcriptionHistoryMigration } from '../../src/main/database/migrations/007-transcription-history.js';
import { TranscriptionRepository } from '../../src/main/database/repositories/transcription-repository.js';

describe('TranscriptionRepository', () => {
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

  it('inserts, retrieves, paginates newest-first, and skips duplicate session/sequence', () => {
    const first = repository.insert({
      id: 'id-1',
      sessionId: 'sess-1',
      sequence: 0,
      text: 'Hello world from Voiceflow',
      language: 'en',
      createdAt: 1000,
      updatedAt: 1000,
    });
    const duplicate = repository.insert({
      id: 'id-dup',
      sessionId: 'sess-1',
      sequence: 0,
      text: 'Should be ignored',
      language: 'en',
      createdAt: 1500,
      updatedAt: 1500,
    });
    const second = repository.insert({
      id: 'id-2',
      sessionId: 'sess-1',
      sequence: 1,
      text: 'नमस्ते दुनिया',
      language: 'hi',
      createdAt: 2000,
      updatedAt: 2000,
    });

    expect(first?.text).toBe('Hello world from Voiceflow');
    expect(duplicate).toBeNull();
    expect(second?.language).toBe('hi');

    const page1 = repository.getPage({ page: 1, pageSize: 1 });
    expect(page1.total).toBe(2);
    expect(page1.totalPages).toBe(2);
    expect(page1.items[0]?.id).toBe('id-2');

    const page2 = repository.getPage({ page: 2, pageSize: 1 });
    expect(page2.items[0]?.id).toBe('id-1');
    expect(repository.getById('id-2')?.text).toBe('नमस्ते दुनिया');
    expect(repository.getById('missing')).toBeNull();
  });

  it('performs case-insensitive escaped LIKE search across English and Hindi', () => {
    repository.insert({
      id: 'id-1',
      sessionId: 'sess-1',
      sequence: 0,
      text: 'Discount is 100% ready for Electron_app',
      language: 'en',
      createdAt: 1000,
      updatedAt: 1000,
    });
    repository.insert({
      id: 'id-2',
      sessionId: 'sess-2',
      sequence: 0,
      text: 'Aaj ka kaam बहुत अच्छा रहा',
      language: 'multi',
      createdAt: 2000,
      updatedAt: 2000,
    });

    const pctSearch = repository.search({ query: '100%' });
    expect(pctSearch.total).toBe(1);
    expect(pctSearch.items[0]?.id).toBe('id-1');

    const caseSearch = repository.search({ query: 'ELECTRON_APP' });
    expect(caseSearch.total).toBe(1);

    const hindiSearch = repository.search({ query: 'अच्छा' });
    expect(hindiSearch.total).toBe(1);
    expect(hindiSearch.items[0]?.id).toBe('id-2');
  });

  it('deletes existing entries and reports missing entries accurately', () => {
    repository.insert({
      id: 'id-del',
      sessionId: 'sess-1',
      sequence: 0,
      text: 'Delete me',
      language: 'en',
      createdAt: 1000,
      updatedAt: 1000,
    });

    expect(repository.delete('id-del')).toEqual({ deleted: true, id: 'id-del' });
    expect(repository.delete('id-del')).toEqual({ deleted: false, id: 'id-del' });
    expect(repository.getById('id-del')).toBeNull();
  });
});
