import {
  TranscriptionHistoryIdRequestSchema,
  TranscriptionHistoryQuerySchema,
  TranscriptionHistorySearchQuerySchema,
} from '@voiceflow/shared-schemas';
import type { TranscriptionHistoryService } from '../history/transcription-history-service.js';

export function createHistoryIpcHandlers(historyService: TranscriptionHistoryService) {
  return {
    getPage: (rawRequest: unknown) => {
      const parsed =
        rawRequest === undefined
          ? {}
          : TranscriptionHistoryQuerySchema.parse(rawRequest);
      return historyService.getPage({
        page: parsed.page,
        pageSize: parsed.pageSize,
      });
    },
    search: (rawRequest: unknown) => {
      const parsed = TranscriptionHistorySearchQuerySchema.parse(rawRequest);
      return historyService.search({
        query: parsed.query,
        page: parsed.page,
        pageSize: parsed.pageSize,
      });
    },
    getById: (rawRequest: unknown) => {
      const parsed = TranscriptionHistoryIdRequestSchema.parse(rawRequest);
      return historyService.getById(parsed.id);
    },
    delete: (rawRequest: unknown) => {
      const parsed = TranscriptionHistoryIdRequestSchema.parse(rawRequest);
      return historyService.delete(parsed.id);
    },
  };
}
