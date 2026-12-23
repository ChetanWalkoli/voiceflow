import { z } from 'zod';

export const AppInfoSchema = z.object({
  name: z.string().min(1),
  version: z.string().min(1),
  platform: z.string().min(1),
  arch: z.string().min(1),
  electronVersion: z.string().min(1),
  chromeVersion: z.string().min(1),
  nodeVersion: z.string().min(1),
});

export const AppStatusSchema = z.object({
  ready: z.boolean(),
  phase: z.string().min(1),
  mode: z.enum(['development', 'production', 'test']),
  uptimeSeconds: z.number().nonnegative(),
});

export const PingRequestSchema = z.object({
  message: z.string().min(1).max(200),
});

export const PingResponseSchema = z.object({
  ok: z.literal(true),
  echo: z.string().min(1).max(200),
  timestamp: z.string().min(1),
});
