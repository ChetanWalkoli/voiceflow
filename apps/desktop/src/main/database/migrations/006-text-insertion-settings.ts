import { DEFAULT_APP_SETTINGS } from '@voiceflow/shared-types';
import type { DatabaseMigration } from '../migration-types.js';

/**
 * Adds persistent text insertion preferences without overwriting any existing
 * user configuration.
 */
export const textInsertionSettingsMigration: DatabaseMigration = {
  version: 6,
  name: 'text-insertion-settings',
  up: (db) => {
    const now = new Date().toISOString();
    const insertIgnore = db.prepare(
      'INSERT OR IGNORE INTO app_settings (key, value, updated_at) VALUES (?, ?, ?)',
    );

    insertIgnore.run(
      'autoInsertEnabled',
      JSON.stringify(DEFAULT_APP_SETTINGS.autoInsertEnabled),
      now,
    );
    insertIgnore.run(
      'lockTargetWindow',
      JSON.stringify(DEFAULT_APP_SETTINGS.lockTargetWindow),
      now,
    );
    insertIgnore.run(
      'restoreClipboardAfterInsert',
      JSON.stringify(DEFAULT_APP_SETTINGS.restoreClipboardAfterInsert),
      now,
    );
  },
};
