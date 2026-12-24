import { DEFAULT_APP_SETTINGS } from '@voiceflow/shared-types';
import type { DatabaseMigration } from '../migration-types.js';

/**
 * Adds nullable floating widget coordinates so user-dragged position persists
 * across restarts without overwriting existing preferences.
 */
export const floatingWidgetPositionMigration: DatabaseMigration = {
  version: 3,
  name: 'floating-widget-position',
  up: (db) => {
    const now = new Date().toISOString();
    const insertIgnore = db.prepare(
      'INSERT OR IGNORE INTO app_settings (key, value, updated_at) VALUES (?, ?, ?)',
    );

    insertIgnore.run(
      'widgetPositionX',
      JSON.stringify(DEFAULT_APP_SETTINGS.widgetPositionX),
      now,
    );
    insertIgnore.run(
      'widgetPositionY',
      JSON.stringify(DEFAULT_APP_SETTINGS.widgetPositionY),
      now,
    );
  },
};
