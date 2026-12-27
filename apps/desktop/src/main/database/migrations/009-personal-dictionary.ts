import type { DatabaseMigration } from '../migration-types.js';

/**
 * Creates the local personal_dictionary table for custom vocabulary terms,
 * aliases, pronunciation hints, and preferred spellings. Supports English,
 * Hindi (Devanagari), and Hinglish via Unicode NFC normalized uniqueness.
 */
export const personalDictionaryMigration: DatabaseMigration = {
  version: 9,
  name: 'personal-dictionary',
  up: (db) => {
    db.exec(`
      CREATE TABLE IF NOT EXISTS personal_dictionary (
        id TEXT PRIMARY KEY,
        term TEXT NOT NULL CHECK (length(trim(term)) > 0),
        normalized_term TEXT NOT NULL UNIQUE,
        category TEXT NOT NULL CHECK (
          category IN ('personal', 'technical', 'abbreviation', 'organization', 'product', 'custom')
        ),
        description TEXT,
        pronunciation TEXT,
        aliases_json TEXT NOT NULL DEFAULT '[]',
        preferred_replacement TEXT,
        case_sensitive INTEGER NOT NULL DEFAULT 0 CHECK (case_sensitive IN (0, 1)),
        enabled INTEGER NOT NULL DEFAULT 1 CHECK (enabled IN (0, 1)),
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_personal_dictionary_category
        ON personal_dictionary (category);

      CREATE INDEX IF NOT EXISTS idx_personal_dictionary_enabled
        ON personal_dictionary (enabled);

      CREATE INDEX IF NOT EXISTS idx_personal_dictionary_updated_at
        ON personal_dictionary (updated_at DESC, id DESC);
    `);
  },
};
