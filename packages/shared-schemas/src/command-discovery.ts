import { z } from 'zod';

const MAX_ALIAS_LEN = 100;

export const CommandDiscoveryRouteSchema = z.enum([
  'dashboard',
  'conversations',
  'writing',
  'commands',
  'history',
  'dictionary',
  'settings',
]);

export const CommandDiscoverySettingsSchema = z
  .object({
    contextualSuggestionsEnabled: z.boolean(),
    personalAliasesEnabled: z.boolean(),
    usageBasedSuggestionsEnabled: z.boolean(),
    updatedAt: z.number().int().nonnegative(),
  })
  .strict();

export const UpdateCommandDiscoverySettingsSchema = z
  .object({
    contextualSuggestionsEnabled: z.boolean().optional(),
    personalAliasesEnabled: z.boolean().optional(),
    usageBasedSuggestionsEnabled: z.boolean().optional(),
  })
  .strict();

export const CreateCommandAliasSchema = z
  .object({
    commandId: z.string().trim().min(1).max(128),
    phrase: z.string().trim().min(1).max(MAX_ALIAS_LEN),
    enabled: z.boolean().optional(),
  })
  .strict();

export const UpdateCommandAliasSchema = z
  .object({
    id: z.string().trim().min(1).max(128),
    phrase: z.string().trim().min(1).max(MAX_ALIAS_LEN).optional(),
    enabled: z.boolean().optional(),
  })
  .strict();

export const CommandAliasIdRequestSchema = z
  .object({
    id: z.string().trim().min(1).max(128),
  })
  .strict();

export const GetCommandSuggestionsRequestSchema = z
  .object({
    route: CommandDiscoveryRouteSchema,
    limit: z.number().int().min(1).max(20).optional(),
  })
  .strict();
