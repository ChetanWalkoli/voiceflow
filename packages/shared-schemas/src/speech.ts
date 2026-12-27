import { z } from 'zod';

export const MAX_AUDIO_CHUNK_BYTES = 128 * 1024; // 128 KB (~4 seconds of 16kHz PCM16 mono)

export const SpeechLanguageSchema = z.enum(['en', 'hi', 'multi']);

export const SpeechSessionPurposeSchema = z.enum([
  'voice_typing',
  'conversation',
  'voice_command',
]);

export const SpeechSessionStateSchema = z.enum([
  'idle',
  'connecting',
  'listening',
  'finalizing',
  'error',
]);

export const TranscriptSegmentSchema = z.object({
  sessionId: z.string().min(1),
  sequence: z.number().int().nonnegative(),
  text: z.string(),
  isFinal: z.boolean(),
  speechFinal: z.boolean(),
  confidence: z.number().min(0).max(1).nullable(),
  start: z.number().nonnegative().nullable(),
  end: z.number().nonnegative().nullable(),
  timestamp: z.string().min(1),
});

export const SpeechSessionStatusSchema = z.object({
  state: SpeechSessionStateSchema,
  sessionId: z.string().min(1).nullable(),
  purpose: SpeechSessionPurposeSchema.nullable().optional(),
  language: SpeechLanguageSchema,
  error: z.string().min(1).nullable(),
  queuedBytes: z.number().int().nonnegative(),
});

export const DeepgramCredentialStatusSchema = z.object({
  configured: z.boolean(),
  encryptionAvailable: z.boolean(),
});

export const ValidateCredentialResultSchema = z.object({
  ok: z.boolean(),
  error: z.string().min(1).nullable(),
});

export const ApiKeyInputSchema = z
  .string()
  .trim()
  .min(16, 'API key appears too short.')
  .max(256, 'API key exceeds maximum allowed length.');

export const StartSpeechSessionRequestSchema = z
  .object({
    language: SpeechLanguageSchema.optional(),
    purpose: SpeechSessionPurposeSchema.optional(),
  })
  .strict();

export const StartSpeechSessionResultSchema = z.object({
  ok: z.boolean(),
  status: SpeechSessionStatusSchema,
});

export const SendAudioChunkRequestSchema = z
  .object({
    sessionId: z.string().min(1).max(128),
    sequence: z.number().int().nonnegative(),
    data: z
      .instanceof(Uint8Array)
      .refine((buf) => buf.byteLength > 0 && buf.byteLength <= MAX_AUDIO_CHUNK_BYTES, {
        message: 'Audio chunk size must be between 1 and 131072 bytes.',
      }),
  })
  .strict();
