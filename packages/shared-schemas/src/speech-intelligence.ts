import { z } from 'zod';

export const TranscriptConfidenceLevelSchema = z.enum([
  'high',
  'review',
  'unavailable',
]);

export const SpeechIntelligencePreferencesSchema = z
  .object({
    normalizationEnabled: z.boolean(),
    punctuationCleanupEnabled: z.boolean(),
    capitalizeSentencesEnabled: z.boolean(),
    dictionaryReplacementsEnabled: z.boolean(),
    confidenceIndicatorsEnabled: z.boolean(),
    reviewConfidenceThreshold: z.number().min(0.1).max(0.99),
    updatedAt: z.number().int().nonnegative(),
  })
  .strict();

export const UpdateSpeechIntelligencePreferencesSchema = z
  .object({
    normalizationEnabled: z.boolean().optional(),
    punctuationCleanupEnabled: z.boolean().optional(),
    capitalizeSentencesEnabled: z.boolean().optional(),
    dictionaryReplacementsEnabled: z.boolean().optional(),
    confidenceIndicatorsEnabled: z.boolean().optional(),
    reviewConfidenceThreshold: z.number().min(0.1).max(0.99).optional(),
  })
  .strict();

export const ResolveTranscriptReviewRequestSchema = z
  .object({
    reviewId: z.string().trim().min(1).max(256),
    action: z.enum(['correct', 'dismiss']),
    correctedText: z.string().trim().min(1).max(8000).optional(),
  })
  .strict();
