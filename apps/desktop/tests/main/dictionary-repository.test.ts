import Database from 'better-sqlite3';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { personalDictionaryMigration } from '../../src/main/database/migrations/009-personal-dictionary.js';
import { DictionaryRepository } from '../../src/main/services/dictionary/dictionary-repository.js';
import { DictionaryService } from '../../src/main/services/dictionary/dictionary-service.js';

describe('Personal Dictionary repository & service', () => {
  let db: Database.Database;
  let repository: DictionaryRepository;
  let service: DictionaryService;

  beforeEach(() => {
    db = new Database(':memory:');
    personalDictionaryMigration.up(db);
    repository = new DictionaryRepository(db);
    service = new DictionaryService(repository, {
      showSaveDialog: async () => ({ canceled: true, filePath: '' }),
      showOpenDialog: async () => ({ canceled: true, filePaths: [] }),
    });
  });

  afterEach(() => {
    db.close();
  });

  it('adds, prevents normalized duplicates, updates, searches English/Hindi/aliases, and deletes', () => {
    const ts = service.add({
      term: 'TypeScript',
      category: 'technical',
      aliases: ['Type script', 'TS'],
      preferredReplacement: 'TypeScript',
    });

    // Duplicate after case-insensitive normalization must throw
    expect(() => service.add({ term: 'typescript', category: 'technical' })).toThrow(
      /already exists/i,
    );

    const hindi = service.add({
      term: 'चेतन',
      category: 'personal',
      aliases: ['Chetan'],
    });

    expect(service.getStats().total).toBe(2);
    expect(service.list({ query: 'Type script' }).items[0]?.id).toBe(ts.id);
    expect(service.list({ query: 'चेतन' }).items[0]?.id).toBe(hindi.id);
    expect(service.list({ category: 'personal' }).total).toBe(1);

    const disabled = service.update({ id: ts.id, enabled: false });
    expect(disabled.enabled).toBe(false);
    expect(service.list({ enabled: true }).total).toBe(1);

    expect(service.delete(ts.id)).toEqual({ deleted: true, id: ts.id });
    expect(service.getById(ts.id)).toBeNull();
  });

  it('imports valid JSON payload, skips duplicates safely, and rejects invalid schema', () => {
    service.add({ term: 'Voiceflow', category: 'product' });

    const invalid = service.importPayload({ schemaVersion: 99, entries: [] });
    expect(invalid.ok).toBe(false);

    const imported = service.importPayload({
      schemaVersion: 1,
      exportedAt: new Date().toISOString(),
      entries: [
        { term: 'voiceflow', category: 'product' },
        { term: 'LangGraph', category: 'technical' },
      ],
    });
    expect(imported).toMatchObject({
      ok: true,
      imported: 1,
      skippedDuplicates: 1,
    });
  });
});
