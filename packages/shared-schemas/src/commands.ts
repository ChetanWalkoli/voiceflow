import { z } from 'zod';

export const VoiceCommandCategorySchema = z.enum([
  'navigation',
  'voice_typing',
  'conversation',
  'settings',
  'lifecycle',
]);

export const VoiceCommandRiskSchema = z.enum(['low', 'medium', 'high']);

export const VoiceCommandStateSchema = z.enum([
  'idle',
  'starting',
  'listening',
  'processing',
  'confirming',
  'executing',
  'success',
  'error',
  'cancelled',
]);

export const UpdateVoiceCommandSettingsSchema = z
  .object({
    enabled: z.boolean().optional(),
    spokenFeedbackEnabled: z.boolean().optional(),
  })
  .strict();

export const VoiceCommandSettingsSchema = z
  .object({
    enabled: z.boolean(),
    spokenFeedbackEnabled: z.boolean(),
    updatedAt: z.number().int().nonnegative(),
  })
  .strict();

export const ExecuteVoiceCommandRequestSchema = z
  .object({
    requestId: z.string().trim().min(1).max(128),
    transcript: z.string().trim().min(1).max(500),
  })
  .strict();
