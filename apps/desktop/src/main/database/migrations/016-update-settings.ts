import type { DatabaseMigration } from '../migration-types.js';

/**
 * Adds isolated user-controlled auto-update preferences.
 * Defaults prioritize user control: automatic check enabled,
 * automatic download & install disabled, stable channel.
 */
export const updateSettingsMigration: DatabaseMigration = {
  version: 16,
  name: 'update-settings',
  up: (db) => {
    db.exec(`
      CREATE TABLE IF NOT EXISTS update_settings (
        id TEXT PRIMARY KEY CHECK (id = 'default'),
        auto_check_enabled INTEGER NOT NULL DEFAULT 1 CHECK (auto_check_enabled IN (0, 1)),
        channel TEXT NOT NULL DEFAULT 'stable' CHECK (channel IN ('stable', 'beta')),
        notifications_enabled INTEGER NOT NULL DEFAULT 1 CHECK (notifications_enabled IN (0, 1)),
        auto_download INTEGER NOT NULL DEFAULT 0 CHECK (auto_download IN (0, 1)),
        auto_install INTEGER NOT NULL DEFAULT 0 CHECK (auto_install IN (0, 1)),
        updated_at TEXT NOT NULL
      );
    `);
  },
};
