import { DEFAULT_APP_SETTINGS } from '@voiceflow/shared-types';
import type { DatabaseMigration } from '../migration-types.js';

/**
 * Adds persistent speech provider selection ('deepgram' | 'whisper-local')
 * and selected Whisper model ID without overwriting existing user preferences.
 */
export const speechProviderSettingsMigration: DatabaseMigration = {
  version: 8,
  name: 'speech-provider-settings',
  up: (db) => {
    const now = new Date().toISOString();
    const insertIgnore = db.prepare(
      'INSERT OR IGNORE INTO app_settings (key, value, updated_at) VALUES (?, ?, ?)',
    );

    insertIgnore.run(
      'speechProvider',
      JSON.stringify(DEFAULT_APP_SETTINGS.speechProvider),
      now,
    );
    insertIgnore.run(
      'whisperModelId',
      JSON.stringify(DEFAULT_APP_SETTINGS.whisperModelId),
      now,
    );
  },
};
