import Database from 'better-sqlite3';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { PERSONALIZATION_LIMITS } from '@voiceflow/shared-types';
import { personalizationMigration } from '../../src/main/database/migrations/011-personalization.js';
import { PersonalizationRepository } from '../../src/main/services/personalization/personalization-repository.js';
import { PersonalizationService } from '../../src/main/services/personalization/personalization-service.js';

describe('PersonalizationRepository & PersonalizationService', () => {
  let db: Database.Database;
  let repository: PersonalizationRepository;
  let service: PersonalizationService;

  beforeEach(() => {
    db = new Database(':memory:');
    personalizationMigration.up(db);
    repository = new PersonalizationRepository(db);
    service = new PersonalizationService(repository);
  });

  afterEach(() => {
    db.close();
  });

  it('returns privacy-conscious defaults on a fresh database', () => {
    const prefs = service.getPreferences();
    expect(prefs.personalizationEnabled).toBe(true);
    expect(prefs.applicationContextEnabled).toBe(false);
    expect(prefs.defaultContextId).toBe('general');
    expect(prefs.customRules).toEqual([]);
  });

  it('updates and resets writing preferences without affecting unrelated fields', () => {
    const updated = service.updatePreferences({
      preferredLanguage: 'hinglish',
      defaultTone: 'friendly',
      formality: 'casual',
      customRules: [{ id: 'rule-1', text: 'Use short sentences.', enabled: true }],
    });

    expect(updated.preferredLanguage).toBe('hinglish');
    expect(updated.defaultTone).toBe('friendly');
    expect(updated.formality).toBe('casual');
    expect(updated.applicationContextEnabled).toBe(false);
    expect(updated.customRules).toHaveLength(1);

    const reset = service.resetPreferences();
    expect(reset.preferredLanguage).toBe('auto');
    expect(reset.defaultTone).toBe('professional');
    expect(reset.applicationContextEnabled).toBe(false);
    expect(reset.customRules).toEqual([]);
  });

  it('supports custom writing context CRUD and includes built-in contexts', () => {
    const initial = service.listContexts();
    expect(initial.some((ctx) => ctx.id === 'general' && ctx.isBuiltIn)).toBe(true);
    expect(initial.some((ctx) => ctx.id === 'email' && ctx.isBuiltIn)).toBe(true);

    const created = service.createContext({
      name: 'Client Updates',
      description: 'Weekly stakeholder summary',
      preferredLanguage: 'en',
      tone: 'formal',
      formality: 'very-formal',
      responseLength: 'concise',
      writingStyle: 'structured',
      customInstructions: 'Highlight milestones first.',
      enabled: true,
    });

    expect(created.isBuiltIn).toBe(false);
    expect(service.listContexts().some((ctx) => ctx.id === created.id)).toBe(true);

    const edited = service.updateContext({
      id: created.id,
      name: 'Executive Updates',
      enabled: false,
    });
    expect(edited.name).toBe('Executive Updates');
    expect(edited.enabled).toBe(false);

    const deleted = service.deleteContext(created.id);
    expect(deleted).toEqual({ deleted: true, id: created.id });
    expect(service.listContexts().some((ctx) => ctx.id === created.id)).toBe(false);
  });

  it('enforces the maximum custom context limit', () => {
    for (let i = 0; i < PERSONALIZATION_LIMITS.maxCustomContexts; i += 1) {
      service.createContext({ name: `Context ${i + 1}` });
    }

    expect(() => service.createContext({ name: 'Overflow Context' })).toThrow(
      /Maximum custom writing contexts reached/,
    );
  });

  it('falls back defaultContextId to general when the default custom context is deleted', () => {
    const created = service.createContext({ name: 'My Default' });
    service.updatePreferences({ defaultContextId: created.id });
    expect(service.getPreferences().defaultContextId).toBe(created.id);

    service.deleteContext(created.id);
    expect(service.getPreferences().defaultContextId).toBe('general');
  });

  it('rejects duplicate context names case-insensitively including built-in names', () => {
    expect(() => service.createContext({ name: 'Email' })).toThrow(/already exists/i);
    service.createContext({ name: 'Project Alpha' });
    expect(() => service.createContext({ name: 'project alpha' })).toThrow(
      /already exists/i,
    );
  });

  it('enforces the 2,000-character combined custom rules limit', () => {
    const ruleChunk = 'x'.repeat(200);
    const rules = Array.from({ length: 11 }, (_, idx) => ({
      id: `r-${idx}`,
      text: ruleChunk,
      enabled: true,
    }));

    expect(() => service.updatePreferences({ customRules: rules })).toThrow(
      /combined limit/i,
    );
  });

  it('upgrades an existing v10 schema with personal dictionary data intact and is idempotent', async () => {
    const { personalDictionaryMigration } = await import(
      '../../src/main/database/migrations/009-personal-dictionary.js'
    );
    const upgradeDb = new Database(':memory:');
    try {
      personalDictionaryMigration.up(upgradeDb);
      upgradeDb
        .prepare(
          `INSERT INTO personal_dictionary (
            id, term, normalized_term, category, aliases_json, enabled, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .run('dict-1', 'Voiceflow', 'voiceflow', 'product', '[]', 1, 1, 1);

      // Apply migration 11 twice to prove idempotency
      personalizationMigration.up(upgradeDb);
      personalizationMigration.up(upgradeDb);

      const dictCount = upgradeDb
        .prepare('SELECT COUNT(*) AS count FROM personal_dictionary')
        .get() as { count: number };
      expect(dictCount.count).toBe(1);

      const upgradeService = new PersonalizationService(
        new PersonalizationRepository(upgradeDb),
      );
      upgradeService.resetPreferences();

      const afterReset = upgradeDb
        .prepare('SELECT COUNT(*) AS count FROM personal_dictionary')
        .get() as { count: number };
      expect(afterReset.count).toBe(1);
    } finally {
      upgradeDb.close();
    }
  });
});
