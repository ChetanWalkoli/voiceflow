import { describe, expect, it, vi } from 'vitest';
import type { DictionaryService } from '../../src/main/services/dictionary/dictionary-service.js';
import { createDictionaryIpcHandlers } from '../../src/main/ipc/dictionary-handlers.js';

describe('Dictionary IPC handlers', () => {
  it('validates payloads strictly and delegates CRUD operations', () => {
    const sampleEntry = {
      id: 'entry-1',
      term: 'TypeScript',
      normalizedTerm: 'typescript',
      category: 'technical' as const,
      description: null,
      pronunciation: null,
      aliases: [],
      preferredReplacement: null,
      caseSensitive: false,
      enabled: true,
      createdAt: 1,
      updatedAt: 1,
    };

    const service = {
      list: vi.fn(() => ({
        items: [sampleEntry],
        total: 1,
        page: 1,
        pageSize: 25,
        totalPages: 1,
      })),
      getById: vi.fn(() => sampleEntry),
      add: vi.fn(() => sampleEntry),
      update: vi.fn(() => sampleEntry),
      delete: vi.fn(() => ({ deleted: true, id: 'entry-1' })),
      getStats: vi.fn(() => ({
        total: 1,
        enabled: 1,
        disabled: 0,
        byCategory: {
          personal: 0,
          technical: 1,
          abbreviation: 0,
          organization: 0,
          product: 0,
          custom: 0,
        },
      })),
      exportToFile: vi.fn(),
      importFromFile: vi.fn(),
    } as unknown as DictionaryService;

    const handlers = createDictionaryIpcHandlers(service);
    expect(handlers.list({ page: 1 }).total).toBe(1);
    expect(handlers.add({ term: 'TypeScript', category: 'technical' }).term).toBe(
      'TypeScript',
    );
    expect(handlers.delete({ id: 'entry-1' }).deleted).toBe(true);
    expect(() => handlers.add({ term: '', category: 'technical' })).toThrow();
    expect(() =>
      handlers.add({ term: 'Valid', category: 'invalid' as never }),
    ).toThrow();
    expect(() => handlers.add({ term: 'Valid', extra: true } as never)).toThrow();
  });
});
