import type { DatabaseMigration } from '../migration-types.js';

/**
 * Adds local command discovery settings, personal command aliases, and
 * opt-in aggregate command usage counters (disabled by default).
 * Never stores spoken phrases, transcripts, audio, or external app activity.
 */
export const commandDiscoveryMigration: DatabaseMigration = {
  version: 14,
  name: 'command-discovery',
  up: (db) => {
    db.exec(`
      CREATE TABLE IF NOT EXISTS command_discovery_settings (
        id TEXT PRIMARY KEY CHECK (id = 'default'),
        contextual_suggestions_enabled INTEGER NOT NULL DEFAULT 1 CHECK (contextual_suggestions_enabled IN (0, 1)),
        personal_aliases_enabled INTEGER NOT NULL DEFAULT 1 CHECK (personal_aliases_enabled IN (0, 1)),
        usage_based_suggestions_enabled INTEGER NOT NULL DEFAULT 0 CHECK (usage_based_suggestions_enabled IN (0, 1)),
        updated_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS personal_command_aliases (
        id TEXT PRIMARY KEY,
        command_id TEXT NOT NULL,
        phrase TEXT NOT NULL,
        normalized_phrase TEXT NOT NULL UNIQUE,
        enabled INTEGER NOT NULL DEFAULT 1 CHECK (enabled IN (0, 1)),
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_personal_command_aliases_command_id
        ON personal_command_aliases (command_id);

      CREATE TABLE IF NOT EXISTS command_usage_aggregates (
        command_id TEXT PRIMARY KEY,
        execution_count INTEGER NOT NULL DEFAULT 0 CHECK (execution_count >= 0),
        last_executed_at INTEGER NOT NULL
      );
    `);
  },
};
