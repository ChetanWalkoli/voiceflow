import {
  CreateDictionaryEntrySchema,
  DictionaryDeleteResultSchema,
  DictionaryEntrySchema,
  DictionaryIdRequestSchema,
  DictionaryImportResultSchema,
  DictionaryListQuerySchema,
  DictionaryPageSchema,
  DictionaryStatsSchema,
  UpdateDictionaryEntrySchema,
} from '@voiceflow/shared-schemas';
import type { DictionaryService } from '../services/dictionary/dictionary-service.js';

export function createDictionaryIpcHandlers(dictionaryService: DictionaryService) {
  return {
    list: (rawQuery: unknown) => {
      const parsed =
        rawQuery === undefined ? {} : DictionaryListQuerySchema.parse(rawQuery);
      return DictionaryPageSchema.parse(dictionaryService.list(parsed));
    },
    get: (rawRequest: unknown) => {
      const parsed = DictionaryIdRequestSchema.parse(rawRequest);
      const entry = dictionaryService.getById(parsed.id);
      return entry === null ? null : DictionaryEntrySchema.parse(entry);
    },
    add: (rawInput: unknown) => {
      const parsed = CreateDictionaryEntrySchema.parse(rawInput);
      return DictionaryEntrySchema.parse(dictionaryService.add(parsed));
    },
    update: (rawInput: unknown) => {
      const parsed = UpdateDictionaryEntrySchema.parse(rawInput);
      return DictionaryEntrySchema.parse(dictionaryService.update(parsed));
    },
    delete: (rawRequest: unknown) => {
      const parsed = DictionaryIdRequestSchema.parse(rawRequest);
      return DictionaryDeleteResultSchema.parse(dictionaryService.delete(parsed.id));
    },
    getStats: () => DictionaryStatsSchema.parse(dictionaryService.getStats()),
    exportToFile: () => dictionaryService.exportToFile(),
    importFromFile: async () =>
      DictionaryImportResultSchema.parse(await dictionaryService.importFromFile()),
  };
}
