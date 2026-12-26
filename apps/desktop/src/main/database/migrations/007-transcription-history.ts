import type { DatabaseMigration } from '../migration-types.js';

/**
 * Creates the local transcription_history table for finalized Deepgram segments.
 * Raw audio, API keys, and interim transcripts are never stored.
 */
export const transcriptionHistoryMigration: DatabaseMigration = {
  version: 7,
  name: 'transcription-history',
  up: (db) => {
    db.exec(`
      CREATE TABLE IF NOT EXISTS transcription_history (
        id TEXT PRIMARY KEY,
        session_id TEXT NOT NULL,
        sequence INTEGER NOT NULL CHECK (sequence >= 0),
        text TEXT NOT NULL CHECK (length(trim(text)) > 0),
        language TEXT NOT NULL CHECK (language IN ('en', 'hi', 'multi')),
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL,
        UNIQUE (session_id, sequence)
      );

      CREATE INDEX IF NOT EXISTS idx_transcription_history_created_at
        ON transcription_history (created_at DESC, id DESC);

      CREATE INDEX IF NOT EXISTS idx_transcription_history_session_id
        ON transcription_history (session_id);
    `);
  },
};
