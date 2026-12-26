import { describe, expect, it } from 'vitest';
import {
  TranscriptionHistoryIdRequestSchema,
  TranscriptionHistoryQuerySchema,
  TranscriptionHistorySearchQuerySchema,
} from '../src/history.js';

describe('Transcription history schemas', () => {
  it('validates pagination bounds strictly', () => {
    expect(TranscriptionHistoryQuerySchema.parse({ page: 1, pageSize: 20 })).toEqual({
      page: 1,
      pageSize: 20,
    });
    expect(() =>
      TranscriptionHistoryQuerySchema.parse({ page: 0, pageSize: 20 }),
    ).toThrow();
    expect(() =>
      TranscriptionHistoryQuerySchema.parse({ page: 1, pageSize: 101 }),
    ).toThrow();
  });

  it('validates search query length and rejects unknown fields', () => {
    expect(
      TranscriptionHistorySearchQuerySchema.parse({ query: 'hello', page: 1 }),
    ).toEqual({ query: 'hello', page: 1, pageSize: 20 });
    expect(() =>
      TranscriptionHistorySearchQuerySchema.parse({ query: 'x'.repeat(201) }),
    ).toThrow();
    expect(() =>
      TranscriptionHistorySearchQuerySchema.parse({ query: 'hello', sql: 'DROP TABLE' }),
    ).toThrow();
  });

  it('rejects empty or oversized record IDs', () => {
    expect(TranscriptionHistoryIdRequestSchema.parse({ id: 'abc-123' })).toEqual({
      id: 'abc-123',
    });
    expect(() => TranscriptionHistoryIdRequestSchema.parse({ id: '   ' })).toThrow();
    expect(() =>
      TranscriptionHistoryIdRequestSchema.parse({ id: 'a'.repeat(129) }),
    ).toThrow();
  });
});
