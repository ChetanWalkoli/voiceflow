import type { DatabaseMigration } from '../migration-types.js';

/**
 * Adds privacy-conscious Voice Commands settings (disabled by default).
 * Never persists spoken command transcripts or command history.
 */
export const voiceCommandsMigration: DatabaseMigration = {
  version: 13,
  name: 'voice-commands',
  up: (db) => {
    db.exec(`
      CREATE TABLE IF NOT EXISTS voice_command_settings (
        id TEXT PRIMARY KEY CHECK (id = 'default'),
        enabled INTEGER NOT NULL DEFAULT 0 CHECK (enabled IN (0, 1)),
        spoken_feedback_enabled INTEGER NOT NULL DEFAULT 1 CHECK (spoken_feedback_enabled IN (0, 1)),
        updated_at INTEGER NOT NULL
      );
    `);
  },
};
