import { z } from 'zod';

const MAX_RULES = 20;
const MAX_RULE_LEN = 200;
const MAX_CTX_NAME = 60;
const MAX_CTX_DESC = 200;
const MAX_CTX_INSTR = 500;

export const ApplicationCategorySchema = z.enum([
  'code-editor',
  'email',
  'document-editor',
  'messaging',
  'general-text-editor',
  'browser',
  'unknown',
]);

export const AppContextDetectionStatusSchema = z.enum([
  'disabled',
  'detected',
  'unavailable',
]);

export const AppContextSourceSchema = z.enum(['detected', 'default', 'fallback']);

export const DetectedAppContextSchema = z
  .object({
    status: AppContextDetectionStatusSchema,
    category: ApplicationCategorySchema,
    resolvedContextId: z.string().trim().min(1).max(128),
    source: AppContextSourceSchema,
  })
  .strict();

export const WritingPreferredLanguageSchema = z.enum([
  'en',
  'hi',
  'hinglish',
  'auto',
]);

export const WritingPreferenceToneSchema = z.enum([
  'professional',
  'friendly',
  'conversational',
  'casual',
  'formal',
  'neutral',
  'persuasive',
  'empathetic',
]);

export const WritingFormalitySchema = z.enum([
  'very-casual',
  'casual',
  'balanced',
  'professional',
  'very-formal',
]);

export const WritingLengthSchema = z.enum([
  'very-concise',
  'concise',
  'balanced',
  'detailed',
]);

export const WritingStyleSchema = z.enum([
  'natural',
  'direct',
  'clear-simple',
  'structured',
  'technical',
  'academic',
]);

export const WritingRuleSchema = z
  .object({
    id: z.string().trim().min(1).max(128),
    text: z.string().trim().min(1).max(MAX_RULE_LEN),
    enabled: z.boolean(),
  })
  .strict();

export const WritingPreferencesSchema = z.object({
  preferredLanguage: WritingPreferredLanguageSchema,
  defaultTone: WritingPreferenceToneSchema,
  formality: WritingFormalitySchema,
  responseLength: WritingLengthSchema,
  writingStyle: WritingStyleSchema,
  personalizationEnabled: z.boolean(),
  applicationContextEnabled: z.boolean(),
  defaultContextId: z.string().trim().min(1).max(128),
  customRules: z.array(WritingRuleSchema).max(MAX_RULES),
  updatedAt: z.number().int().nonnegative(),
});

export const UpdateWritingPreferencesSchema = z
  .object({
    preferredLanguage: WritingPreferredLanguageSchema.optional(),
    defaultTone: WritingPreferenceToneSchema.optional(),
    formality: WritingFormalitySchema.optional(),
    responseLength: WritingLengthSchema.optional(),
    writingStyle: WritingStyleSchema.optional(),
    personalizationEnabled: z.boolean().optional(),
    applicationContextEnabled: z.boolean().optional(),
    defaultContextId: z.string().trim().min(1).max(128).optional(),
    customRules: z.array(WritingRuleSchema).max(MAX_RULES).optional(),
  })
  .strict();

export const WritingContextDescriptorSchema = z.object({
  id: z.string().trim().min(1).max(128),
  name: z.string().trim().min(1).max(MAX_CTX_NAME),
  description: z.string().max(MAX_CTX_DESC),
  isBuiltIn: z.boolean(),
  preferredLanguage: WritingPreferredLanguageSchema,
  tone: WritingPreferenceToneSchema,
  formality: WritingFormalitySchema,
  responseLength: WritingLengthSchema,
  writingStyle: WritingStyleSchema,
  customInstructions: z.string().max(MAX_CTX_INSTR).nullable(),
  enabled: z.boolean(),
});

export const CreateCustomContextSchema = z
  .object({
    name: z.string().trim().min(1).max(MAX_CTX_NAME),
    description: z.string().trim().max(MAX_CTX_DESC).nullable().optional(),
    preferredLanguage: WritingPreferredLanguageSchema.optional(),
    tone: WritingPreferenceToneSchema.optional(),
    formality: WritingFormalitySchema.optional(),
    responseLength: WritingLengthSchema.optional(),
    writingStyle: WritingStyleSchema.optional(),
    customInstructions: z.string().trim().max(MAX_CTX_INSTR).nullable().optional(),
    enabled: z.boolean().optional(),
  })
  .strict();

export const UpdateCustomContextSchema = z
  .object({
    id: z.string().trim().min(1).max(128),
    name: z.string().trim().min(1).max(MAX_CTX_NAME).optional(),
    description: z.string().trim().max(MAX_CTX_DESC).nullable().optional(),
    preferredLanguage: WritingPreferredLanguageSchema.optional(),
    tone: WritingPreferenceToneSchema.optional(),
    formality: WritingFormalitySchema.optional(),
    responseLength: WritingLengthSchema.optional(),
    writingStyle: WritingStyleSchema.optional(),
    customInstructions: z.string().trim().max(MAX_CTX_INSTR).nullable().optional(),
    enabled: z.boolean().optional(),
  })
  .strict();

export const PersonalizationIdRequestSchema = z
  .object({
    id: z.string().trim().min(1).max(128),
  })
  .strict();

export const DeleteCustomContextResultSchema = z.object({
  deleted: z.boolean(),
  id: z.string().trim().min(1).max(128),
});
