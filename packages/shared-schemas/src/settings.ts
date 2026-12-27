import { z } from 'zod';
import { MicrophoneIdSchema } from './audio.js';
import { WidgetCoordinateSchema } from './floating-widget.js';
import { AcceleratorSchema, ShortcutStatusSchema } from './shortcuts.js';
import { SpeechLanguageSchema } from './speech.js';
import { SpeechProviderIdSchema, WhisperModelIdSchema } from './whisper.js';

export const ThemeModeSchema = z.enum(['light', 'dark', 'system']);

export const InterfaceLanguageSchema = z.enum(['en', 'hi']);

export const AppSettingsSchema = z.object({
  theme: ThemeModeSchema,
  launchAtStartup: z.boolean(),
  minimizeToTray: z.boolean(),
  startMinimized: z.boolean(),
  language: InterfaceLanguageSchema,
  activationShortcutEnabled: z.boolean(),
  activationShortcut: AcceleratorSchema,
  widgetPositionX: WidgetCoordinateSchema.nullable(),
  widgetPositionY: WidgetCoordinateSchema.nullable(),
  selectedMicrophoneId: MicrophoneIdSchema,
  speechLanguage: SpeechLanguageSchema,
  speechProvider: SpeechProviderIdSchema,
  whisperModelId: WhisperModelIdSchema,
  useDictionaryForDeepgram: z.boolean(),
  useDictionaryForWhisper: z.boolean(),
  useDictionaryForGemini: z.boolean(),
  autoInsertEnabled: z.boolean(),
  lockTargetWindow: z.boolean(),
  restoreClipboardAfterInsert: z.boolean(),
  updatedAt: z.string().min(1),
});

export const UpdateAppSettingsRequestSchema = z
  .object({
    theme: ThemeModeSchema.optional(),
    launchAtStartup: z.boolean().optional(),
    minimizeToTray: z.boolean().optional(),
    startMinimized: z.boolean().optional(),
    language: InterfaceLanguageSchema.optional(),
    activationShortcutEnabled: z.boolean().optional(),
    activationShortcut: AcceleratorSchema.optional(),
    widgetPositionX: WidgetCoordinateSchema.nullable().optional(),
    widgetPositionY: WidgetCoordinateSchema.nullable().optional(),
    selectedMicrophoneId: MicrophoneIdSchema.optional(),
    speechLanguage: SpeechLanguageSchema.optional(),
    speechProvider: SpeechProviderIdSchema.optional(),
    whisperModelId: WhisperModelIdSchema.optional(),
    useDictionaryForDeepgram: z.boolean().optional(),
    useDictionaryForWhisper: z.boolean().optional(),
    useDictionaryForGemini: z.boolean().optional(),
    autoInsertEnabled: z.boolean().optional(),
    lockTargetWindow: z.boolean().optional(),
    restoreClipboardAfterInsert: z.boolean().optional(),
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
  'activationShortcutEnabled',
  'activationShortcut',
  'widgetPositionX',
  'widgetPositionY',
  'selectedMicrophoneId',
  'speechLanguage',
  'speechProvider',
  'whisperModelId',
  'useDictionaryForDeepgram',
  'useDictionaryForWhisper',
  'useDictionaryForGemini',
  'autoInsertEnabled',
  'lockTargetWindow',
  'restoreClipboardAfterInsert',
]);

export const UpdateShortcutResultSchema = z.object({
  ok: z.boolean(),
  status: ShortcutStatusSchema,
  settings: AppSettingsSchema,
});
