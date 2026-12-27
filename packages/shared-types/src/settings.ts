import type { SpeechLanguage } from './speech.js';
import type { SpeechProviderId, WhisperModelId } from './whisper.js';

export type ThemeMode = 'light' | 'dark' | 'system';

export type ResolvedTheme = 'light' | 'dark';

export type InterfaceLanguage = 'en' | 'hi';

export const DEFAULT_ACTIVATION_SHORTCUT = 'CommandOrControl+Shift+Space';

export interface AppSettings {
  readonly theme: ThemeMode;
  readonly launchAtStartup: boolean;
  readonly minimizeToTray: boolean;
  readonly startMinimized: boolean;
  readonly language: InterfaceLanguage;
  readonly activationShortcutEnabled: boolean;
  readonly activationShortcut: string;
  readonly widgetPositionX: number | null;
  readonly widgetPositionY: number | null;
  readonly selectedMicrophoneId: string | null;
  readonly speechLanguage: SpeechLanguage;
  readonly speechProvider: SpeechProviderId;
  readonly whisperModelId: WhisperModelId;
  readonly useDictionaryForDeepgram: boolean;
  readonly useDictionaryForWhisper: boolean;
  readonly useDictionaryForGemini: boolean;
  readonly autoInsertEnabled: boolean;
  readonly lockTargetWindow: boolean;
  readonly restoreClipboardAfterInsert: boolean;
  readonly updatedAt: string;
}

export interface UpdateAppSettingsRequest {
  readonly theme?: ThemeMode | undefined;
  readonly launchAtStartup?: boolean | undefined;
  readonly minimizeToTray?: boolean | undefined;
  readonly startMinimized?: boolean | undefined;
  readonly language?: InterfaceLanguage | undefined;
  readonly activationShortcutEnabled?: boolean | undefined;
  readonly activationShortcut?: string | undefined;
  readonly widgetPositionX?: number | null | undefined;
  readonly widgetPositionY?: number | null | undefined;
  readonly selectedMicrophoneId?: string | null | undefined;
  readonly speechLanguage?: SpeechLanguage | undefined;
  readonly speechProvider?: SpeechProviderId | undefined;
  readonly whisperModelId?: WhisperModelId | undefined;
  readonly useDictionaryForDeepgram?: boolean | undefined;
  readonly useDictionaryForWhisper?: boolean | undefined;
  readonly useDictionaryForGemini?: boolean | undefined;
  readonly autoInsertEnabled?: boolean | undefined;
  readonly lockTargetWindow?: boolean | undefined;
  readonly restoreClipboardAfterInsert?: boolean | undefined;
}

export const DEFAULT_APP_SETTINGS: Omit<AppSettings, 'updatedAt'> = {
  theme: 'system',
  launchAtStartup: false,
  minimizeToTray: false,
  startMinimized: false,
  language: 'en',
  activationShortcutEnabled: true,
  activationShortcut: DEFAULT_ACTIVATION_SHORTCUT,
  widgetPositionX: null,
  widgetPositionY: null,
  selectedMicrophoneId: null,
  speechLanguage: 'en',
  speechProvider: 'deepgram',
  whisperModelId: 'base',
  useDictionaryForDeepgram: false,
  useDictionaryForWhisper: true,
  useDictionaryForGemini: false,
  autoInsertEnabled: true,
  lockTargetWindow: true,
  restoreClipboardAfterInsert: true,
} as const;
