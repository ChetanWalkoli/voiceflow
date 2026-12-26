import { describe, expect, it, vi } from 'vitest';
import type { TranscriptionHistoryService } from '../../src/main/history/transcription-history-service.js';
import { createHistoryIpcHandlers } from '../../src/main/ipc/history-handlers.js';

describe('History IPC handlers', () => {
  it('validates requests and delegates to TranscriptionHistoryService', () => {
    const service = {
      getPage: vi.fn(() => ({
        items: [],
        total: 0,
        page: 1,
        pageSize: 20,
        totalPages: 0,
      })),
      search: vi.fn(() => ({
        items: [],
        total: 0,
        page: 1,
        pageSize: 20,
        totalPages: 0,
      })),
      getById: vi.fn(() => null),
      delete: vi.fn(() => ({ deleted: true, id: 'abc' })),
    } as unknown as TranscriptionHistoryService;

    const handlers = createHistoryIpcHandlers(service);

    handlers.getPage({ page: 2, pageSize: 10 });
    expect(service.getPage).toHaveBeenCalledWith({ page: 2, pageSize: 10 });

    handlers.search({ query: 'voiceflow' });
    expect(service.search).toHaveBeenCalledWith({
      query: 'voiceflow',
      page: 1,
      pageSize: 20,
    });

    handlers.getById({ id: 'abc' });
    expect(service.getById).toHaveBeenCalledWith('abc');

    expect(handlers.delete({ id: 'abc' })).toEqual({ deleted: true, id: 'abc' });
    expect(() => handlers.search({ query: 'x'.repeat(201) })).toThrow();
    expect(() => handlers.delete({ id: '' })).toThrow();
  });
});
