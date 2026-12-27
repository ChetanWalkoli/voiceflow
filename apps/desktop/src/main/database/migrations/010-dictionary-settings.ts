import { DEFAULT_APP_SETTINGS } from '@voiceflow/shared-types';
import type { DatabaseMigration } from '../migration-types.js';

/**
 * Adds privacy-conscious personal dictionary integration toggles.
 * Cloud providers (Deepgram, Gemini) default to false (explicit opt-in);
 * local offline Whisper defaults to true.
 */
export const dictionarySettingsMigration: DatabaseMigration = {
  version: 10,
  name: 'dictionary-settings',
  up: (db) => {
    const now = new Date().toISOString();
    const insertIgnore = db.prepare(
      'INSERT OR IGNORE INTO app_settings (key, value, updated_at) VALUES (?, ?, ?)',
    );

    insertIgnore.run(
      'useDictionaryForDeepgram',
      JSON.stringify(DEFAULT_APP_SETTINGS.useDictionaryForDeepgram),
      now,
    );
    insertIgnore.run(
      'useDictionaryForWhisper',
      JSON.stringify(DEFAULT_APP_SETTINGS.useDictionaryForWhisper),
      now,
    );
    insertIgnore.run(
      'useDictionaryForGemini',
      JSON.stringify(DEFAULT_APP_SETTINGS.useDictionaryForGemini),
      now,
    );
  },
};
