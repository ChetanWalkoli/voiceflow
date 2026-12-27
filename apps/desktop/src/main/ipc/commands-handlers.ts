import {
  ExecuteVoiceCommandRequestSchema,
  UpdateVoiceCommandSettingsSchema,
  VoiceCommandSettingsSchema,
} from '@voiceflow/shared-schemas';
import type { VoiceCommandService } from '../services/commands/voice-command-service.js';

export function createVoiceCommandsIpcHandlers(service: VoiceCommandService) {
  return {
    getSettings: () => VoiceCommandSettingsSchema.parse(service.getSettings()),
    updateSettings: (rawInput: unknown) => {
      const parsed = UpdateVoiceCommandSettingsSchema.parse(rawInput);
      return VoiceCommandSettingsSchema.parse(service.updateSettings(parsed));
    },
    getCatalog: () => service.getCatalog(),
    execute: (rawRequest: unknown) => {
      const parsed = ExecuteVoiceCommandRequestSchema.parse(rawRequest);
      return service.execute(parsed.requestId, parsed.transcript);
    },
  };
}
