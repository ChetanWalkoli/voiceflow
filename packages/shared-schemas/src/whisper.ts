import { z } from 'zod';

export const SpeechProviderIdSchema = z.enum(['deepgram', 'whisper-local']);

export const WhisperModelIdSchema = z.enum(['tiny', 'base', 'small']);

export const WhisperDownloadStateSchema = z.enum([
  'not-installed',
  'downloading',
  'installed',
  'error',
]);

export const WhisperModelRequestSchema = z
  .object({
    modelId: WhisperModelIdSchema,
  })
  .strict();

export const WhisperModelInfoSchema = z.object({
  id: WhisperModelIdSchema,
  name: z.string().min(1),
  fileName: z.string().min(1),
  sizeLabel: z.string().min(1),
  approxBytes: z.number().int().positive(),
  multilingual: z.boolean(),
  downloadUrl: z.string().url(),
  state: WhisperDownloadStateSchema,
  downloadedBytes: z.number().int().nonnegative(),
  totalBytes: z.number().int().nonnegative(),
  error: z.string().nullable(),
});

export const WhisperRuntimeStatusSchema = z.object({
  binaryAvailable: z.boolean(),
  binaryPath: z.string().nullable(),
  modelsDirectory: z.string().min(1),
  models: z.array(WhisperModelInfoSchema),
});

export const WhisperDownloadProgressSchema = z.object({
  modelId: WhisperModelIdSchema,
  state: WhisperDownloadStateSchema,
  downloadedBytes: z.number().int().nonnegative(),
  totalBytes: z.number().int().nonnegative(),
  error: z.string().nullable(),
});
