import { UpdatePreferencesInputSchema } from '@voiceflow/shared-schemas';
import type {
  UpdatePreferences,
  UpdateStateSnapshot,
} from '@voiceflow/shared-types';
import type { UpdateManager } from '../services/updates/update-manager.js';

export function createUpdatesIpcHandlers(updateManager: UpdateManager) {
  return {
    getState: (): UpdateStateSnapshot => updateManager.getState(),
    getPreferences: (): UpdatePreferences => updateManager.getPreferences(),
    updatePreferences: (rawInput: unknown): UpdatePreferences => {
      const validated = UpdatePreferencesInputSchema.parse(rawInput);
      return updateManager.updatePreferences(validated);
    },
    checkForUpdates: async (): Promise<UpdateStateSnapshot> =>
      updateManager.checkForUpdates(),
    downloadUpdate: async (): Promise<UpdateStateSnapshot> =>
      updateManager.downloadUpdate(),
    quitAndInstall: async (): Promise<{ readonly started: boolean }> =>
      updateManager.quitAndInstall(),
  };
}
