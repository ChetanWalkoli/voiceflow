import { z } from 'zod';

export const FloatingWidgetStateSchema = z.enum(['idle', 'ready', 'unavailable']);

export const FloatingWidgetStatusSchema = z.object({
  visible: z.boolean(),
  state: FloatingWidgetStateSchema,
  error: z.string().min(1).nullable(),
});

export const WidgetCoordinateSchema = z.number().int().finite().min(-20000).max(20000);
