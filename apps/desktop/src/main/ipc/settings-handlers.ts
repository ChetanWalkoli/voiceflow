import type { AppSettings } from '@voiceflow/shared-types';
import {
  AppSettingsSchema,
  UpdateAppSettingsRequestSchema,
} from '@voiceflow/shared-schemas';
import type { SettingsRepository } from '../database/repositories/settings-repository.js';

export interface SettingsIpcHandlers {
  readonly getAll: () => AppSettings;
  readonly update: (rawRequest: unknown) => AppSettings;
  readonly reset: () => AppSettings;
}

export function createSettingsIpcHandlers(
  repository: SettingsRepository,
): SettingsIpcHandlers {
  return {
    getAll: () => {
      return AppSettingsSchema.parse(repository.getAll());
    },

    update: (rawRequest: unknown) => {
      const validated = UpdateAppSettingsRequestSchema.parse(rawRequest);
      return AppSettingsSchema.parse(repository.update(validated));
    },

    reset: () => {
      return AppSettingsSchema.parse(repository.resetToDefaults());
    },
  };
}
