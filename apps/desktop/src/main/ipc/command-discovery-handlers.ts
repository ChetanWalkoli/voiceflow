import {
  CommandAliasIdRequestSchema,
  CommandDiscoverySettingsSchema,
  CreateCommandAliasSchema,
  GetCommandSuggestionsRequestSchema,
  UpdateCommandAliasSchema,
  UpdateCommandDiscoverySettingsSchema,
} from '@voiceflow/shared-schemas';
import type { CommandDiscoveryService } from '../services/commands/command-discovery-service.js';

export function createCommandDiscoveryIpcHandlers(service: CommandDiscoveryService) {
  return {
    getSettings: () => CommandDiscoverySettingsSchema.parse(service.getSettings()),
    updateSettings: (rawInput: unknown) => {
      const parsed = UpdateCommandDiscoverySettingsSchema.parse(rawInput);
      return CommandDiscoverySettingsSchema.parse(service.updateSettings(parsed));
    },
    listAliases: () => service.listAliases(),
    createAlias: (rawInput: unknown) => {
      const parsed = CreateCommandAliasSchema.parse(rawInput);
      return service.createAlias(parsed);
    },
    updateAlias: (rawInput: unknown) => {
      const parsed = UpdateCommandAliasSchema.parse(rawInput);
      return service.updateAlias(parsed);
    },
    deleteAlias: (rawRequest: unknown) => {
      const parsed = CommandAliasIdRequestSchema.parse(rawRequest);
      return service.deleteAlias(parsed.id);
    },
    getSuggestions: (rawRequest: unknown) => {
      const parsed = GetCommandSuggestionsRequestSchema.parse(rawRequest);
      return service.getSuggestions(parsed.route, parsed.limit);
    },
    getUsage: () => service.getUsage(),
    clearUsage: () => service.clearUsage(),
  };
}
