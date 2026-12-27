import { z } from 'zod';

const MAX_TITLE = 80;
const MAX_MESSAGE = 8000;
const MAX_PAGE_SIZE = 100;

export const ConversationStatusSchema = z.enum(['active', 'archived']);
export const ConversationMessageRoleSchema = z.enum(['user', 'assistant']);
export const ConversationModelIdSchema = z.enum([
  'gemini-3.5-flash-lite',
  'gemini-3.6-flash',
]);

export const ConversationIdRequestSchema = z
  .object({
    id: z.string().trim().min(1).max(128),
  })
  .strict();

export const ConversationListQuerySchema = z
  .object({
    search: z.string().trim().max(200).optional(),
    page: z.number().int().min(1).optional(),
    pageSize: z.number().int().min(1).max(MAX_PAGE_SIZE).optional(),
  })
  .strict();

export const CreateConversationSchema = z
  .object({
    title: z.string().trim().min(1).max(MAX_TITLE).optional(),
    modelId: ConversationModelIdSchema.optional(),
  })
  .strict();

export const RenameConversationSchema = z
  .object({
    id: z.string().trim().min(1).max(128),
    title: z.string().trim().min(1).max(MAX_TITLE),
  })
  .strict();

export const ConversationMessagesQuerySchema = z
  .object({
    conversationId: z.string().trim().min(1).max(128),
    page: z.number().int().min(1).optional(),
    pageSize: z.number().int().min(1).max(MAX_PAGE_SIZE).optional(),
  })
  .strict();

export const SendConversationMessageSchema = z
  .object({
    conversationId: z.string().trim().min(1).max(128),
    requestId: z.string().trim().min(1).max(128),
    content: z.string().trim().min(1).max(MAX_MESSAGE),
    modelId: ConversationModelIdSchema.optional(),
  })
  .strict();

export const CancelConversationSchema = z
  .object({
    requestId: z.string().trim().min(1).max(128).optional(),
  })
  .strict();

export const UpdateConversationSettingsSchema = z
  .object({
    ttsEnabled: z.boolean().optional(),
    ttsVoiceUri: z.string().trim().min(1).max(300).nullable().optional(),
    ttsRate: z.number().min(0.5).max(2.0).optional(),
    ttsPitch: z.number().min(0.5).max(2.0).optional(),
  })
  .strict();
