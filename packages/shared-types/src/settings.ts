export type ThemeMode = 'light' | 'dark' | 'system';

export type ResolvedTheme = 'light' | 'dark';

export type InterfaceLanguage = 'en' | 'hi';

export interface AppSettings {
  readonly theme: ThemeMode;
  readonly launchAtStartup: boolean;
  readonly minimizeToTray: boolean;
  readonly startMinimized: boolean;
  readonly language: InterfaceLanguage;
  readonly updatedAt: string;
}

export interface UpdateAppSettingsRequest {
  readonly theme?: ThemeMode | undefined;
  readonly launchAtStartup?: boolean | undefined;
  readonly minimizeToTray?: boolean | undefined;
  readonly startMinimized?: boolean | undefined;
  readonly language?: InterfaceLanguage | undefined;
}

export const DEFAULT_APP_SETTINGS: Omit<AppSettings, 'updatedAt'> = {
  theme: 'system',
  launchAtStartup: false,
  minimizeToTray: false,
  startMinimized: false,
  language: 'en',
} as const;
