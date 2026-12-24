import { DEFAULT_APP_SETTINGS } from '@voiceflow/shared-types';
import type { DatabaseMigration } from '../migration-types.js';

/**
 * Adds persistent speech recognition language preference without overwriting
 * any existing user settings.
 */
export const speechLanguageSettingsMigration: DatabaseMigration = {
  version: 5,
  name: 'speech-language-settings',
  up: (db) => {
    const now = new Date().toISOString();
    db.prepare(
      'INSERT OR IGNORE INTO app_settings (key, value, updated_at) VALUES (?, ?, ?)',
    ).run('speechLanguage', JSON.stringify(DEFAULT_APP_SETTINGS.speechLanguage), now);
  },
};
