import { z } from 'zod';

export const UpdateStatusSchema = z.enum([
  'idle',
  'checking',
  'up-to-date',
  'available',
  'downloading',
  'downloaded',
  'installing',
  'error',
]);

export const UpdateChannelSchema = z.enum(['stable', 'beta']);

export const UpdateErrorCategorySchema = z.enum([
  'offline',
  'dns',
  'network',
  'timeout',
  'metadata-invalid',
  'metadata-unavailable',
  'signature-failed',
  'checksum-failed',
  'disk-space',
  'unsupported-version',
  'dev-mode',
  'busy',
  'install-failed',
  'unknown',
]);

export const UpdateDownloadProgressSchema = z.object({
  percent: z.number().min(0).max(100),
  transferredBytes: z.number().min(0),
  totalBytes: z.number().min(0),
  bytesPerSecond: z.number().min(0),
});

export const UpdatePreferencesSchema = z.object({
  autoCheckEnabled: z.boolean(),
  channel: UpdateChannelSchema,
  notificationsEnabled: z.boolean(),
  autoDownload: z.boolean(),
  autoInstall: z.boolean(),
  updatedAt: z.string().min(1),
});

export const UpdatePreferencesInputSchema = z
  .object({
    autoCheckEnabled: z.boolean().optional(),
    channel: UpdateChannelSchema.optional(),
    notificationsEnabled: z.boolean().optional(),
    autoDownload: z.boolean().optional(),
    autoInstall: z.boolean().optional(),
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one update preference must be provided.',
  });

export const UpdateStateSnapshotSchema = z.object({
  status: UpdateStatusSchema,
  currentVersion: z.string().min(1),
  availableVersion: z.string().min(1).nullable(),
  releaseNotes: z.string().max(16_000).nullable(),
  releaseDate: z.string().nullable(),
  downloadProgress: UpdateDownloadProgressSchema.nullable(),
  lastCheckedAt: z.string().nullable(),
  channel: UpdateChannelSchema,
  error: z.string().max(1_000).nullable(),
  errorCategory: UpdateErrorCategorySchema.nullable(),
  isDevMode: z.boolean(),
  cancellationSupported: z.boolean(),
  codeSigningConfigured: z.boolean(),
});
