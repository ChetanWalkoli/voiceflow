import type { DatabaseMigration } from '../migration-types.js';

/**
 * Adds composite indexes to eliminate TEMP B-TREE sorting on:
 * - transcription_history pagination/search (ORDER BY created_at DESC, id DESC)
 * - personal_dictionary enabled lookup (WHERE enabled = 1 ORDER BY updated_at DESC)
 */
export const performanceIndexesMigration: DatabaseMigration = {
  version: 17,
  name: 'performance-indexes',
  up: (db) => {
    db.exec(`
      CREATE INDEX IF NOT EXISTS idx_transcription_history_created_at_id
        ON transcription_history(created_at DESC, id DESC);

      CREATE INDEX IF NOT EXISTS idx_personal_dictionary_enabled_updated_at
        ON personal_dictionary(enabled, updated_at DESC);
    `);
  },
};
