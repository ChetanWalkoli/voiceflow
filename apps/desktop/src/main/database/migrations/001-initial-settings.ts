import type { DatabaseMigration } from '../migration-types.js';

export const initialSettingsMigration: DatabaseMigration = {
  version: 1,
  name: 'initial-app-settings',
  up: (db) => {
    db.exec(`
      CREATE TABLE IF NOT EXISTS app_settings (
        key TEXT PRIMARY KEY NOT NULL,
        value TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
    `);
  },
};
