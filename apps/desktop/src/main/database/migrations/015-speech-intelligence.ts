import type { DatabaseMigration } from '../migration-types.js';

/**
 * Adds user-controlled deterministic speech recognition & normalization settings.
 * Never persists raw audio, transcript archives, or recognition telemetry.
 */
export const speechIntelligenceMigration: DatabaseMigration = {
  version: 15,
  name: 'speech-intelligence',
  up: (db) => {
    db.exec(`
      CREATE TABLE IF NOT EXISTS speech_intelligence_settings (
        id TEXT PRIMARY KEY CHECK (id = 'default'),
        normalization_enabled INTEGER NOT NULL DEFAULT 1 CHECK (normalization_enabled IN (0, 1)),
        punctuation_cleanup_enabled INTEGER NOT NULL DEFAULT 1 CHECK (punctuation_cleanup_enabled IN (0, 1)),
        capitalize_sentences_enabled INTEGER NOT NULL DEFAULT 1 CHECK (capitalize_sentences_enabled IN (0, 1)),
        dictionary_replacements_enabled INTEGER NOT NULL DEFAULT 1 CHECK (dictionary_replacements_enabled IN (0, 1)),
        confidence_indicators_enabled INTEGER NOT NULL DEFAULT 1 CHECK (confidence_indicators_enabled IN (0, 1)),
        review_confidence_threshold REAL NOT NULL DEFAULT 0.75 CHECK (review_confidence_threshold >= 0.1 AND review_confidence_threshold <= 0.99),
        updated_at INTEGER NOT NULL
      );
    `);
  },
};
