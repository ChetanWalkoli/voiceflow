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
