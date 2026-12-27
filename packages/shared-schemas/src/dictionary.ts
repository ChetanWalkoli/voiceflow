import { z } from 'zod';

const MAX_TERM = 100;
const MAX_ALIASES = 10;
const MAX_DESC = 500;
const MAX_PRONUNCIATION = 200;
const MAX_PAGE_SIZE = 100;

export const DictionaryCategorySchema = z.enum([
  'personal',
  'technical',
  'abbreviation',
  'organization',
  'product',
  'custom',
]);

export const DictionaryIdSchema = z
  .string()
  .trim()
  .min(1, 'Dictionary entry ID is required.')
  .max(128, 'Dictionary entry ID is too long.');

const DictionaryTermSchema = z
  .string()
  .trim()
  .min(1, 'Term cannot be empty.')
  .max(MAX_TERM, `Term must be at most ${MAX_TERM} characters.`);

const DictionaryAliasSchema = z
  .string()
  .trim()
  .min(1, 'Alias cannot be empty.')
  .max(MAX_TERM, `Alias must be at most ${MAX_TERM} characters.`);

export const CreateDictionaryEntrySchema = z
  .object({
    term: DictionaryTermSchema,
    category: DictionaryCategorySchema.optional(),
    description: z.string().trim().max(MAX_DESC).nullable().optional(),
    pronunciation: z.string().trim().max(MAX_PRONUNCIATION).nullable().optional(),
    aliases: z.array(DictionaryAliasSchema).max(MAX_ALIASES).optional(),
    preferredReplacement: z.string().trim().max(MAX_TERM).nullable().optional(),
    caseSensitive: z.boolean().optional(),
    enabled: z.boolean().optional(),
  })
  .strict();

export const UpdateDictionaryEntrySchema = z
  .object({
    id: DictionaryIdSchema,
    term: DictionaryTermSchema.optional(),
    category: DictionaryCategorySchema.optional(),
    description: z.string().trim().max(MAX_DESC).nullable().optional(),
    pronunciation: z.string().trim().max(MAX_PRONUNCIATION).nullable().optional(),
    aliases: z.array(DictionaryAliasSchema).max(MAX_ALIASES).optional(),
    preferredReplacement: z.string().trim().max(MAX_TERM).nullable().optional(),
    caseSensitive: z.boolean().optional(),
    enabled: z.boolean().optional(),
  })
  .strict();

export const DictionaryIdRequestSchema = z
  .object({
    id: DictionaryIdSchema,
  })
  .strict();

export const DictionaryListQuerySchema = z
  .object({
    query: z.string().max(MAX_TERM).optional(),
    category: DictionaryCategorySchema.optional(),
    enabled: z.boolean().optional(),
    page: z.number().int().min(1).default(1),
    pageSize: z.number().int().min(1).max(MAX_PAGE_SIZE).default(25),
  })
  .strict();

export const DictionaryEntrySchema = z.object({
  id: DictionaryIdSchema,
  term: DictionaryTermSchema,
  normalizedTerm: z.string().min(1),
  category: DictionaryCategorySchema,
  description: z.string().nullable(),
  pronunciation: z.string().nullable(),
  aliases: z.array(z.string()),
  preferredReplacement: z.string().nullable(),
  caseSensitive: z.boolean(),
  enabled: z.boolean(),
  createdAt: z.number().int().nonnegative(),
  updatedAt: z.number().int().nonnegative(),
});

export const DictionaryPageSchema = z.object({
  items: z.array(DictionaryEntrySchema),
  total: z.number().int().nonnegative(),
  page: z.number().int().min(1),
  pageSize: z.number().int().min(1).max(MAX_PAGE_SIZE),
  totalPages: z.number().int().nonnegative(),
});

export const DictionaryStatsSchema = z.object({
  total: z.number().int().nonnegative(),
  enabled: z.number().int().nonnegative(),
  disabled: z.number().int().nonnegative(),
  byCategory: z.object({
    personal: z.number().int().nonnegative(),
    technical: z.number().int().nonnegative(),
    abbreviation: z.number().int().nonnegative(),
    organization: z.number().int().nonnegative(),
    product: z.number().int().nonnegative(),
    custom: z.number().int().nonnegative(),
  }),
});

export const DictionaryDeleteResultSchema = z.object({
  deleted: z.boolean(),
  id: DictionaryIdSchema,
});

export const DictionaryExportPayloadSchema = z
  .object({
    schemaVersion: z.literal(1),
    exportedAt: z.string().min(1),
    entries: z.array(CreateDictionaryEntrySchema).max(1000),
  })
  .strict();

export const DictionaryImportResultSchema = z.object({
  ok: z.boolean(),
  cancelled: z.boolean(),
  imported: z.number().int().nonnegative(),
  skippedDuplicates: z.number().int().nonnegative(),
  invalidCount: z.number().int().nonnegative(),
  error: z.string().nullable(),
});
