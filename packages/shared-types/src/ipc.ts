import type { FloatingWidgetStatus } from './floating-widget.js';
import type { AppSettings, ThemeMode, UpdateAppSettingsRequest } from './settings.js';
import type {
  ShortcutStatus,
  UpdateShortcutRequest,
  UpdateShortcutResult,
} from './shortcuts.js';

export const IPC_CHANNELS = {
  APP_GET_INFO: 'app:get-info',
  APP_GET_STATUS: 'app:get-status',
  APP_PING: 'app:ping',
  SETTINGS_GET_ALL: 'settings:get-all',
  SETTINGS_UPDATE: 'settings:update',
  SETTINGS_RESET: 'settings:reset',
  SHORTCUTS_GET_STATUS: 'shortcuts:get-status',
  SHORTCUTS_UPDATE: 'shortcuts:update',
  SHORTCUTS_RESET: 'shortcuts:reset',
  WIDGET_GET_STATUS: 'widget:get-status',
  WIDGET_HIDE: 'widget:hide',
  WIDGET_OPEN_MAIN: 'widget:open-main',
  WIDGET_THEME_CHANGED: 'widget:theme-changed',
} as const;

export type IpcChannel = (typeof IPC_CHANNELS)[keyof typeof IPC_CHANNELS];

export interface AppInfo {
  readonly name: string;
  readonly version: string;
  readonly platform: string;
  readonly arch: string;
  readonly electronVersion: string;
  readonly chromeVersion: string;
  readonly nodeVersion: string;
}

export interface AppStatus {
  readonly ready: boolean;
  readonly phase: string;
  readonly mode: 'development' | 'production' | 'test';
  readonly uptimeSeconds: number;
}

export interface PingRequest {
  readonly message: string;
}

export interface PingResponse {
  readonly ok: true;
  readonly echo: string;
  readonly timestamp: string;
}

export interface VoiceflowApi {
  readonly app: {
    getInfo: () => Promise<AppInfo>;
    getStatus: () => Promise<AppStatus>;
    ping: (request: PingRequest) => Promise<PingResponse>;
  };
  readonly settings: {
    getAll: () => Promise<AppSettings>;
    update: (request: UpdateAppSettingsRequest) => Promise<AppSettings>;
    reset: () => Promise<AppSettings>;
  };
  readonly shortcuts: {
    getStatus: () => Promise<ShortcutStatus>;
    update: (request: UpdateShortcutRequest) => Promise<UpdateShortcutResult>;
    reset: () => Promise<UpdateShortcutResult>;
  };
  readonly widget: {
    getStatus: () => Promise<FloatingWidgetStatus>;
    hide: () => Promise<void>;
    openMain: () => Promise<void>;
    onThemeChanged: (listener: (theme: ThemeMode) => void) => () => void;
  };
}
