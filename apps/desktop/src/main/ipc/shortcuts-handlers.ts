import {
  DEFAULT_ACTIVATION_SHORTCUT,
  type ShortcutStatus,
  type UpdateShortcutResult,
} from '@voiceflow/shared-types';
import {
  ShortcutStatusSchema,
  UpdateShortcutRequestSchema,
  UpdateShortcutResultSchema,
} from '@voiceflow/shared-schemas';
import type { SettingsRepository } from '../database/repositories/settings-repository.js';
import type { ShortcutManager } from '../shortcuts/shortcut-manager.js';

export interface ShortcutsIpcHandlers {
  readonly getStatus: () => ShortcutStatus;
  readonly update: (rawRequest: unknown) => UpdateShortcutResult;
  readonly reset: () => UpdateShortcutResult;
}

export function createShortcutsIpcHandlers(
  shortcutManager: ShortcutManager,
  settingsRepository: SettingsRepository,
): ShortcutsIpcHandlers {
  return {
    getStatus: () => {
      return ShortcutStatusSchema.parse(shortcutManager.getStatus());
    },

    update: (rawRequest: unknown) => {
      const validated = UpdateShortcutRequestSchema.parse(rawRequest);
      const currentSettings = settingsRepository.getAll();

      const nextEnabled = validated.enabled ?? currentSettings.activationShortcutEnabled;
      const nextAccelerator =
        validated.accelerator ?? currentSettings.activationShortcut;

      const outcome = shortcutManager.updateConfig({
        enabled: nextEnabled,
        accelerator: nextAccelerator,
      });

      const settings = outcome.ok
        ? settingsRepository.update({
            activationShortcutEnabled: nextEnabled,
            activationShortcut: nextAccelerator,
          })
        : currentSettings;

      return UpdateShortcutResultSchema.parse({
        ok: outcome.ok,
        status: outcome.status,
        settings,
      });
    },

    reset: () => {
      const outcome = shortcutManager.updateConfig({
        enabled: true,
        accelerator: DEFAULT_ACTIVATION_SHORTCUT,
      });

      const settings = outcome.ok
        ? settingsRepository.update({
            activationShortcutEnabled: true,
            activationShortcut: DEFAULT_ACTIVATION_SHORTCUT,
          })
        : settingsRepository.getAll();

      return UpdateShortcutResultSchema.parse({
        ok: outcome.ok,
        status: outcome.status,
        settings,
      });
    },
  };
}
