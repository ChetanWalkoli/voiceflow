import {
  CreateCustomContextSchema,
  DeleteCustomContextResultSchema,
  DetectedAppContextSchema,
  PersonalizationIdRequestSchema,
  UpdateCustomContextSchema,
  UpdateWritingPreferencesSchema,
  WritingContextDescriptorSchema,
  WritingPreferencesSchema,
} from '@voiceflow/shared-schemas';
import type { PersonalizationService } from '../services/personalization/personalization-service.js';

export function createPersonalizationIpcHandlers(service: PersonalizationService) {
  return {
    getPreferences: () => WritingPreferencesSchema.parse(service.getPreferences()),
    updatePreferences: (rawInput: unknown) => {
      const parsed = UpdateWritingPreferencesSchema.parse(rawInput);
      return WritingPreferencesSchema.parse(service.updatePreferences(parsed));
    },
    resetPreferences: () => WritingPreferencesSchema.parse(service.resetPreferences()),
    listContexts: () =>
      service.listContexts().map((ctx) => WritingContextDescriptorSchema.parse(ctx)),
    createContext: (rawInput: unknown) => {
      const parsed = CreateCustomContextSchema.parse(rawInput);
      return WritingContextDescriptorSchema.parse(service.createContext(parsed));
    },
    updateContext: (rawInput: unknown) => {
      const parsed = UpdateCustomContextSchema.parse(rawInput);
      return WritingContextDescriptorSchema.parse(service.updateContext(parsed));
    },
    deleteContext: (rawRequest: unknown) => {
      const parsed = PersonalizationIdRequestSchema.parse(rawRequest);
      return DeleteCustomContextResultSchema.parse(service.deleteContext(parsed.id));
    },
    detectAppContext: () =>
      DetectedAppContextSchema.parse(service.detectAppContext()),
  };
}
