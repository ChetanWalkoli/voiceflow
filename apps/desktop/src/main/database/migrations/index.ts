import type { DatabaseMigration } from '../migration-types.js';
import { initialSettingsMigration } from './001-initial-settings.js';

export const DATABASE_MIGRATIONS: readonly DatabaseMigration[] = [
  initialSettingsMigration,
];
