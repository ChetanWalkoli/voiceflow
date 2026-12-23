import { DEFAULT_APP_SETTINGS } from '@voiceflow/shared-types';
import type { DatabaseMigration } from '../migration-types.js';

/**
 * Adds persistent global shortcut preferences for existing installations
 * without overwriting any user-configured values.
 */
export const globalShortcutSettingsMigration: DatabaseMigration = {
  version: 2,
  name: 'global-shortcut-settings',
  up: (db) => {
    const now = new Date().toISOString();
    const insertIgnore = db.prepare(
      'INSERT OR IGNORE INTO app_settings (key, value, updated_at) VALUES (?, ?, ?)',
    );

    insertIgnore.run(
      'activationShortcutEnabled',
      JSON.stringify(DEFAULT_APP_SETTINGS.activationShortcutEnabled),
      now,
    );
    insertIgnore.run(
      'activationShortcut',
      JSON.stringify(DEFAULT_APP_SETTINGS.activationShortcut),
      now,
    );
  },
};
