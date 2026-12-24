import { DEFAULT_APP_SETTINGS } from '@voiceflow/shared-types';
import type { DatabaseMigration } from '../migration-types.js';

/**
 * Adds preferred microphone device ID without overwriting existing settings.
 */
export const microphoneSettingsMigration: DatabaseMigration = {
  version: 4,
  name: 'microphone-settings',
  up: (db) => {
    const now = new Date().toISOString();
    db.prepare(
      'INSERT OR IGNORE INTO app_settings (key, value, updated_at) VALUES (?, ?, ?)',
    ).run(
      'selectedMicrophoneId',
      JSON.stringify(DEFAULT_APP_SETTINGS.selectedMicrophoneId),
      now,
    );
  },
};
