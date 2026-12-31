import type Database from 'better-sqlite3';
import {
  DEFAULT_UPDATE_PREFERENCES,
  type UpdateChannel,
  type UpdatePreferences,
  type UpdatePreferencesInput,
} from '@voiceflow/shared-types';
import {
  UpdateChannelSchema,
  UpdatePreferencesInputSchema,
  UpdatePreferencesSchema,
} from '@voiceflow/shared-schemas';

interface UpdateSettingsRow {
  readonly auto_check_enabled: number;
  readonly channel: string;
  readonly notifications_enabled: number;
  readonly auto_download: number;
  readonly auto_install: number;
  readonly updated_at: string;
}

/**
 * Isolated SQLite repository for auto-update preferences.
 * Gracefully falls back to safe defaults if stored values are missing or malformed.
 */
export class UpdateSettingsRepository {
  constructor(private readonly db: Database.Database) {}

  get(): UpdatePreferences {
    const row = this.db
      .prepare(
        `SELECT auto_check_enabled, channel, notifications_enabled, auto_download, auto_install, updated_at
         FROM update_settings WHERE id = 'default'`,
      )
      .get() as UpdateSettingsRow | undefined;

    if (!row) {
      return {
        ...DEFAULT_UPDATE_PREFERENCES,
        updatedAt: new Date(0).toISOString(),
      };
    }

    const parsedChannel = UpdateChannelSchema.safeParse(row.channel);
    const channel: UpdateChannel = parsedChannel.success
      ? parsedChannel.data
      : DEFAULT_UPDATE_PREFERENCES.channel;

    return UpdatePreferencesSchema.parse({
      autoCheckEnabled: row.auto_check_enabled === 1,
      channel,
      notificationsEnabled: row.notifications_enabled === 1,
      autoDownload: row.auto_download === 1,
      autoInstall: row.auto_install === 1,
      updatedAt: row.updated_at || new Date(0).toISOString(),
    });
  }

  update(input: UpdatePreferencesInput): UpdatePreferences {
    const validated = UpdatePreferencesInputSchema.parse(input);
    const current = this.get();
    const now = new Date().toISOString();

    const next: UpdatePreferences = {
      autoCheckEnabled: validated.autoCheckEnabled ?? current.autoCheckEnabled,
      channel: validated.channel ?? current.channel,
      notificationsEnabled:
        validated.notificationsEnabled ?? current.notificationsEnabled,
      autoDownload: validated.autoDownload ?? current.autoDownload,
      autoInstall: validated.autoInstall ?? current.autoInstall,
      updatedAt: now,
    };

    this.db
      .prepare(
        `INSERT INTO update_settings (
           id, auto_check_enabled, channel, notifications_enabled, auto_download, auto_install, updated_at
         ) VALUES ('default', ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           auto_check_enabled = excluded.auto_check_enabled,
           channel = excluded.channel,
           notifications_enabled = excluded.notifications_enabled,
           auto_download = excluded.auto_download,
           auto_install = excluded.auto_install,
           updated_at = excluded.updated_at`,
      )
      .run(
        next.autoCheckEnabled ? 1 : 0,
        next.channel,
        next.notificationsEnabled ? 1 : 0,
        next.autoDownload ? 1 : 0,
        next.autoInstall ? 1 : 0,
        next.updatedAt,
      );

    return next;
  }
}
