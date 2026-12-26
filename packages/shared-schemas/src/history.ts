import { z } from 'zod';
import { SpeechLanguageSchema } from './speech.js';

const DEFAULT_HISTORY_PAGE = 1;
const DEFAULT_HISTORY_PAGE_SIZE = 20;
const MAX_HISTORY_PAGE_SIZE = 100;
const MAX_HISTORY_QUERY_LENGTH = 200;

export const TranscriptionHistoryIdSchema = z
  .string()
  .trim()
  .min(1, 'Transcription ID is required.')
  .max(128, 'Transcription ID is too long.');

export const HistoryPageNumberSchema = z
  .number()
  .int()
  .min(1)
  .default(DEFAULT_HISTORY_PAGE);

export const HistoryPageSizeSchema = z
  .number()
  .int()
  .min(1)
  .max(MAX_HISTORY_PAGE_SIZE)
  .default(DEFAULT_HISTORY_PAGE_SIZE);

export const TranscriptionHistoryQuerySchema = z
  .object({
    page: HistoryPageNumberSchema.optional(),
    pageSize: HistoryPageSizeSchema.optional(),
  })
  .strict();

export const TranscriptionHistorySearchQuerySchema = z
  .object({
    query: z
      .string()
      .max(MAX_HISTORY_QUERY_LENGTH, 'Search query is too long.'),
    page: HistoryPageNumberSchema.optional(),
    pageSize: HistoryPageSizeSchema.optional(),
  })
  .strict();

export const TranscriptionHistoryIdRequestSchema = z
  .object({
    id: TranscriptionHistoryIdSchema,
  })
  .strict();

export const TranscriptionHistoryItemSchema = z.object({
  id: TranscriptionHistoryIdSchema,
  sessionId: z.string().min(1).max(128),
  sequence: z.number().int().nonnegative(),
  preview: z.string(),
  textLength: z.number().int().nonnegative(),
  language: SpeechLanguageSchema,
  createdAt: z.number().int().nonnegative(),
  updatedAt: z.number().int().nonnegative(),
});

export const TranscriptionHistoryDetailSchema = z.object({
  id: TranscriptionHistoryIdSchema,
  sessionId: z.string().min(1).max(128),
  sequence: z.number().int().nonnegative(),
  text: z.string().min(1),
  language: SpeechLanguageSchema,
  createdAt: z.number().int().nonnegative(),
  updatedAt: z.number().int().nonnegative(),
});

export const TranscriptionHistoryPageSchema = z.object({
  items: z.array(TranscriptionHistoryItemSchema),
  total: z.number().int().nonnegative(),
  page: z.number().int().min(1),
  pageSize: z.number().int().min(1).max(MAX_HISTORY_PAGE_SIZE),
  totalPages: z.number().int().nonnegative(),
});

export const DeleteTranscriptionResultSchema = z.object({
  deleted: z.boolean(),
  id: TranscriptionHistoryIdSchema,
});
