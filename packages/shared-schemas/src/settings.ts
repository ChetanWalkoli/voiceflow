import { z } from 'zod';

export const ThemeModeSchema = z.enum(['light', 'dark', 'system']);

export const InterfaceLanguageSchema = z.enum(['en', 'hi']);

export const AppSettingsSchema = z.object({
  theme: ThemeModeSchema,
  launchAtStartup: z.boolean(),
  minimizeToTray: z.boolean(),
  startMinimized: z.boolean(),
  language: InterfaceLanguageSchema,
  updatedAt: z.string().min(1),
});

export const UpdateAppSettingsRequestSchema = z
  .object({
    theme: ThemeModeSchema.optional(),
    launchAtStartup: z.boolean().optional(),
    minimizeToTray: z.boolean().optional(),
    startMinimized: z.boolean().optional(),
    language: InterfaceLanguageSchema.optional(),
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one setting must be provided for update.',
  });

export const SettingsKeySchema = z.enum([
  'theme',
  'launchAtStartup',
  'minimizeToTray',
  'startMinimized',
  'language',
]);
