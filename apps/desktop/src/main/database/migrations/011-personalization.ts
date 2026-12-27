import type { DatabaseMigration } from '../migration-types.js';

/**
 * Adds local writing personalization preferences and custom writing contexts.
 * Application context detection defaults to disabled (0) for privacy.
 * Never stores prompts, transcripts, or generated outputs.
 */
export const personalizationMigration: DatabaseMigration = {
  version: 11,
  name: 'personalization',
  up: (db) => {
    db.exec(`
      CREATE TABLE IF NOT EXISTS writing_preferences (
        id TEXT PRIMARY KEY CHECK (id = 'default'),
        preferred_language TEXT NOT NULL DEFAULT 'auto',
        default_tone TEXT NOT NULL DEFAULT 'professional',
        formality TEXT NOT NULL DEFAULT 'balanced',
        response_length TEXT NOT NULL DEFAULT 'concise',
        writing_style TEXT NOT NULL DEFAULT 'natural',
        personalization_enabled INTEGER NOT NULL DEFAULT 1 CHECK (personalization_enabled IN (0, 1)),
        application_context_enabled INTEGER NOT NULL DEFAULT 0 CHECK (application_context_enabled IN (0, 1)),
        default_context_id TEXT NOT NULL DEFAULT 'general',
        custom_rules_json TEXT NOT NULL DEFAULT '[]',
        updated_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS custom_writing_contexts (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        description TEXT,
        preferred_language TEXT NOT NULL DEFAULT 'auto',
        tone TEXT NOT NULL DEFAULT 'professional',
        formality TEXT NOT NULL DEFAULT 'balanced',
        response_length TEXT NOT NULL DEFAULT 'concise',
        writing_style TEXT NOT NULL DEFAULT 'natural',
        custom_instructions TEXT,
        enabled INTEGER NOT NULL DEFAULT 1 CHECK (enabled IN (0, 1)),
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_custom_writing_contexts_updated_at
        ON custom_writing_contexts (updated_at DESC, id DESC);
    `);
  },
};
