import type Database from 'better-sqlite3';
import {
  DEFAULT_APP_SETTINGS,
  type AppSettings,
  type UpdateAppSettingsRequest,
} from '@voiceflow/shared-types';
import {
  AcceleratorSchema,
  AppSettingsSchema,
  InterfaceLanguageSchema,
  MicrophoneIdSchema,
  SettingsKeySchema,
  SpeechLanguageSchema,
  SpeechProviderIdSchema,
  ThemeModeSchema,
  UpdateAppSettingsRequestSchema,
  WhisperModelIdSchema,
  WidgetCoordinateSchema,
} from '@voiceflow/shared-schemas';
import { logger } from '../../services/logger.js';

interface SettingRow {
  readonly key: string;
  readonly value: string;
  readonly updated_at: string;
}

type SettingKey = keyof Omit<AppSettings, 'updatedAt'>;

function assertBoolean(key: string, value: unknown): boolean {
  if (typeof value !== 'boolean') {
    throw new Error(`${key} must be a boolean.`);
  }
  return value;
}

function validateSettingValue<K extends SettingKey>(
  key: K,
  rawValue: unknown,
): AppSettings[K] {
  switch (key) {
    case 'theme':
      return ThemeModeSchema.parse(rawValue) as AppSettings[K];
    case 'language':
      return InterfaceLanguageSchema.parse(rawValue) as AppSettings[K];
    case 'activationShortcut':
      return AcceleratorSchema.parse(rawValue) as AppSettings[K];
    case 'widgetPositionX':
    case 'widgetPositionY':
      return WidgetCoordinateSchema.nullable().parse(rawValue) as AppSettings[K];
    case 'selectedMicrophoneId':
      return MicrophoneIdSchema.parse(rawValue) as AppSettings[K];
    case 'speechLanguage':
      return SpeechLanguageSchema.parse(rawValue) as AppSettings[K];
    case 'speechProvider':
      return SpeechProviderIdSchema.parse(rawValue) as AppSettings[K];
    case 'whisperModelId':
      return WhisperModelIdSchema.parse(rawValue) as AppSettings[K];
    case 'launchAtStartup':
    case 'minimizeToTray':
    case 'startMinimized':
    case 'activationShortcutEnabled':
    case 'useDictionaryForDeepgram':
    case 'useDictionaryForWhisper':
    case 'useDictionaryForGemini':
    case 'autoInsertEnabled':
    case 'lockTargetWindow':
    case 'restoreClipboardAfterInsert':
      return assertBoolean(key, rawValue) as AppSettings[K];
  }
}

function deserializeSettingValue<K extends SettingKey>(
  key: K,
  serialized: string,
): AppSettings[K] {
  const parsed: unknown = JSON.parse(serialized);
  return validateSettingValue(key, parsed);
}

/**
 * Parameterized, transactional repository for application settings stored in SQLite.
 * Missing keys fall back to centralized defaults without overwriting existing rows.
 */
export class SettingsRepository {
  constructor(private readonly db: Database.Database) {}

  getAll(): AppSettings {
    const rows = this.db
      .prepare('SELECT key, value, updated_at FROM app_settings')
      .all() as SettingRow[];

    let latestUpdatedAt = '';
    const merged: {
      theme: AppSettings['theme'];
      launchAtStartup: boolean;
      minimizeToTray: boolean;
      startMinimized: boolean;
      language: AppSettings['language'];
      activationShortcutEnabled: boolean;
      activationShortcut: string;
      widgetPositionX: number | null;
      widgetPositionY: number | null;
      selectedMicrophoneId: string | null;
      speechLanguage: AppSettings['speechLanguage'];
      speechProvider: AppSettings['speechProvider'];
      whisperModelId: AppSettings['whisperModelId'];
      useDictionaryForDeepgram: boolean;
      useDictionaryForWhisper: boolean;
      useDictionaryForGemini: boolean;
      autoInsertEnabled: boolean;
      lockTargetWindow: boolean;
      restoreClipboardAfterInsert: boolean;
    } = {
      ...DEFAULT_APP_SETTINGS,
    };

    for (const row of rows) {
      const keyResult = SettingsKeySchema.safeParse(row.key);
      if (!keyResult.success) {
        logger.warn({ key: row.key }, 'Ignoring unknown setting key in database');
        continue;
      }

      const key = keyResult.data;
      try {
        const value = deserializeSettingValue(key, row.value);
        Object.assign(merged, { [key]: value });
        if (row.updated_at > latestUpdatedAt) {
          latestUpdatedAt = row.updated_at;
        }
      } catch (error) {
        logger.warn(
          { err: error, key },
          'Invalid persisted setting value; falling back to default',
        );
      }
    }

    return AppSettingsSchema.parse({
      ...merged,
      updatedAt: latestUpdatedAt || new Date(0).toISOString(),
    });
  }

  get<K extends SettingKey>(key: K): AppSettings[K] {
    SettingsKeySchema.parse(key);
    return this.getAll()[key];
  }

  set<K extends SettingKey>(key: K, value: AppSettings[K]): AppSettings {
    SettingsKeySchema.parse(key);
    const validatedValue = validateSettingValue(key, value);
    const now = new Date().toISOString();

    this.db
      .prepare(
        `INSERT INTO app_settings (key, value, updated_at)
         VALUES (?, ?, ?)
         ON CONFLICT(key) DO UPDATE SET
           value = excluded.value,
           updated_at = excluded.updated_at`,
      )
      .run(key, JSON.stringify(validatedValue), now);

    return this.getAll();
  }

  update(partialSettings: UpdateAppSettingsRequest): AppSettings {
    const validated = UpdateAppSettingsRequestSchema.parse(partialSettings);
    const now = new Date().toISOString();

    const upsertStmt = this.db.prepare(
      `INSERT INTO app_settings (key, value, updated_at)
       VALUES (?, ?, ?)
       ON CONFLICT(key) DO UPDATE SET
         value = excluded.value,
         updated_at = excluded.updated_at`,
    );

    const applyUpdate = this.db.transaction(() => {
      for (const [rawKey, rawValue] of Object.entries(validated)) {
        if (rawValue === undefined) {
          continue;
        }
        const key = SettingsKeySchema.parse(rawKey);
        const value = validateSettingValue(key, rawValue);
        upsertStmt.run(key, JSON.stringify(value), now);
      }
    });

    applyUpdate();
    return this.getAll();
  }

  resetToDefaults(): AppSettings {
    const now = new Date().toISOString();

    const upsertStmt = this.db.prepare(
      `INSERT INTO app_settings (key, value, updated_at)
       VALUES (?, ?, ?)
       ON CONFLICT(key) DO UPDATE SET
         value = excluded.value,
         updated_at = excluded.updated_at`,
    );

    const applyReset = this.db.transaction(() => {
      for (const [rawKey, value] of Object.entries(DEFAULT_APP_SETTINGS)) {
        const key = SettingsKeySchema.parse(rawKey);
        upsertStmt.run(key, JSON.stringify(value), now);
      }
    });

    applyReset();
    return this.getAll();
  }
}
