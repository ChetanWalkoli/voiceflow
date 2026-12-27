import { z } from 'zod';

export const InsertionStateSchema = z.enum([
  'idle',
  'target-captured',
  'sent',
  'failed',
  'target-unavailable',
  'disabled',
]);

export const TargetWindowInfoSchema = z.object({
  handle: z.string().min(1),
  title: z.string(),
  processId: z.number().int().nonnegative(),
  capturedAt: z.string().min(1),
});

export const TextInsertionStatusSchema = z.object({
  state: InsertionStateSchema,
  target: TargetWindowInfoSchema.nullable(),
  lastSentAt: z.string().min(1).nullable(),
  error: z.string().min(1).nullable(),
});

export const InsertApprovedTextRequestSchema = z
  .object({
    text: z
      .string()
      .max(24_000, 'Text exceeds maximum insertion size.')
      .refine((value) => value.trim().length > 0, {
        message: 'Text cannot be empty.',
      }),
  })
  .strict();

export const TextInsertionResultSchema = z
  .object({
    ok: z.boolean(),
    status: TextInsertionStatusSchema,
    errorCode: z
      .enum([
        'disabled',
        'empty-text',
        'duplicate',
        'session-cancelled',
        'no-target',
        'target-unavailable',
        'platform-unsupported',
        'clipboard-error',
        'input-failed',
      ])
      .nullable(),
  })
  .strict();
