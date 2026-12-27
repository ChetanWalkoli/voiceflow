import { z } from 'zod';

const MAX_WRITING_INPUT_CHARS = 12_000;
const MAX_WRITING_OUTPUT_CHARS = 24_000;

export const WritingOperationSchema = z.enum([
  'grammar',
  'rewrite',
  'tone',
  'translate',
  'summarize',
  'expand',
]);

export const WritingToneSchema = z.enum([
  'professional',
  'formal',
  'casual',
  'friendly',
  'confident',
  'polite',
  'concise',
]);

export const WritingRewriteStyleSchema = z.enum(['natural', 'concise']);

export const WritingTargetLanguageSchema = z.enum(['en', 'hi', 'hinglish']);

export const WritingSummaryStyleSchema = z.enum(['short', 'detailed']);

export const GeminiModelIdSchema = z.enum([
  'gemini-3.5-flash-lite',
  'gemini-3.6-flash',
]);

export const GeminiApiKeyInputSchema = z
  .string()
  .trim()
  .min(16, 'API key appears too short.')
  .max(256, 'API key exceeds maximum allowed length.');

export const WritingErrorCodeSchema = z.enum([
  'GEMINI_API_KEY_MISSING',
  'GEMINI_API_KEY_INVALID',
  'GEMINI_CREDENTIAL_ENCRYPTION_UNAVAILABLE',
  'GEMINI_CREDENTIAL_DECRYPTION_FAILED',
  'GEMINI_MODEL_UNAVAILABLE',
  'GEMINI_RATE_LIMITED',
  'GEMINI_NETWORK_ERROR',
  'GEMINI_REQUEST_TIMEOUT',
  'GEMINI_REQUEST_CANCELLED',
  'WRITING_INPUT_INVALID',
  'WRITING_INPUT_TOO_LARGE',
  'WRITING_BUSY',
  'CONVERSATION_BUSY',
  'WRITING_EMPTY_RESPONSE',
  'WRITING_PROVIDER_ERROR',
]);

export const WritingErrorInfoSchema = z
  .object({
    code: WritingErrorCodeSchema,
    message: z.string().min(1),
    retryable: z.boolean(),
  })
  .strict();

export const GeminiCredentialStatusSchema = z
  .object({
    configured: z.boolean(),
    encryptionAvailable: z.boolean(),
    decryptable: z.boolean(),
  })
  .strict();

const WritingInputTextSchema = z
  .string()
  .max(MAX_WRITING_INPUT_CHARS, 'Input text exceeds the 12,000-character limit.')
  .refine((value) => value.trim().length > 0, {
    message: 'Input text cannot be empty or whitespace only.',
  });

export const WritingRequestSchema = z.discriminatedUnion('operation', [
  z
    .object({
      operation: z.literal('grammar'),
      inputText: WritingInputTextSchema,
      modelId: GeminiModelIdSchema,
    })
    .strict(),
  z
    .object({
      operation: z.literal('rewrite'),
      inputText: WritingInputTextSchema,
      modelId: GeminiModelIdSchema,
      style: WritingRewriteStyleSchema.optional(),
    })
    .strict(),
  z
    .object({
      operation: z.literal('tone'),
      inputText: WritingInputTextSchema,
      modelId: GeminiModelIdSchema,
      tone: WritingToneSchema,
    })
    .strict(),
  z
    .object({
      operation: z.literal('translate'),
      inputText: WritingInputTextSchema,
      modelId: GeminiModelIdSchema,
      targetLanguage: WritingTargetLanguageSchema,
    })
    .strict(),
  z
    .object({
      operation: z.literal('summarize'),
      inputText: WritingInputTextSchema,
      modelId: GeminiModelIdSchema,
      summaryStyle: WritingSummaryStyleSchema.optional(),
    })
    .strict(),
  z
    .object({
      operation: z.literal('expand'),
      inputText: WritingInputTextSchema,
      modelId: GeminiModelIdSchema,
    })
    .strict(),
]);

export const WritingCompletionStatusSchema = z.enum([
  'completed',
  'cancelled',
  'failed',
]);

export const WritingResultSchema = z
  .object({
    requestId: z.string().min(1).max(128),
    operation: WritingOperationSchema,
    modelId: GeminiModelIdSchema,
    status: WritingCompletionStatusSchema,
    outputText: z.string().max(MAX_WRITING_OUTPUT_CHARS).nullable(),
    error: WritingErrorInfoSchema.nullable(),
  })
  .strict();

export const GeminiModelDescriptorSchema = z
  .object({
    id: GeminiModelIdSchema,
    label: z.string().min(1),
    description: z.string().min(1),
    isDefault: z.boolean(),
  })
  .strict();

export const GeminiValidateRequestSchema = z
  .object({
    modelId: GeminiModelIdSchema.optional(),
  })
  .strict();

export const GeminiValidateResultSchema = z
  .object({
    ok: z.boolean(),
    error: WritingErrorInfoSchema.nullable(),
  })
  .strict();

export const WritingExecuteEnvelopeSchema = z
  .object({
    requestId: z.string().min(1).max(128).optional(),
    contextId: z.string().trim().min(1).max(128).optional(),
    payload: WritingRequestSchema,
  })
  .strict();

export const WritingCancelRequestSchema = z
  .object({
    requestId: z.string().min(1).max(128).optional(),
  })
  .strict();

export const WritingCancelResultSchema = z
  .object({
    cancelled: z.boolean(),
  })
  .strict();

export type ValidatedWritingRequest = z.infer<typeof WritingRequestSchema>;
export type ValidatedWritingResult = z.infer<typeof WritingResultSchema>;
