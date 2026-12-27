import type { DatabaseMigration } from '../migration-types.js';

/**
 * Adds local AI Voice Conversations storage and browser-native TTS settings.
 * Never stores raw microphone audio or temporary streaming buffers.
 */
export const conversationsMigration: DatabaseMigration = {
  version: 12,
  name: 'conversations',
  up: (db) => {
    db.exec(`
      CREATE TABLE IF NOT EXISTS conversations (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'archived')),
        model_id TEXT NOT NULL DEFAULT 'gemini-3.5-flash-lite',
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_conversations_updated_at
        ON conversations (updated_at DESC, id DESC);

      CREATE TABLE IF NOT EXISTS conversation_messages (
        id TEXT PRIMARY KEY,
        conversation_id TEXT NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
        role TEXT NOT NULL CHECK (role IN ('user', 'assistant')),
        content TEXT NOT NULL,
        sequence INTEGER NOT NULL,
        created_at INTEGER NOT NULL,
        UNIQUE (conversation_id, sequence)
      );

      CREATE INDEX IF NOT EXISTS idx_conversation_messages_lookup
        ON conversation_messages (conversation_id, sequence ASC);

      CREATE TABLE IF NOT EXISTS conversation_settings (
        id TEXT PRIMARY KEY CHECK (id = 'default'),
        tts_enabled INTEGER NOT NULL DEFAULT 1 CHECK (tts_enabled IN (0, 1)),
        tts_voice_uri TEXT,
        tts_rate REAL NOT NULL DEFAULT 1.0 CHECK (tts_rate >= 0.5 AND tts_rate <= 2.0),
        tts_pitch REAL NOT NULL DEFAULT 1.0 CHECK (tts_pitch >= 0.5 AND tts_pitch <= 2.0),
        updated_at INTEGER NOT NULL
      );
    `);
  },
};
