import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron';
import {
  IPC_CHANNELS,
  type PingRequest,
  type ThemeMode,
  type UpdateAppSettingsRequest,
  type UpdateShortcutRequest,
  type VoiceflowApi,
} from '@voiceflow/shared-types';
import {
  AppInfoSchema,
  AppSettingsSchema,
  AppStatusSchema,
  FloatingWidgetStatusSchema,
  PingRequestSchema,
  PingResponseSchema,
  ShortcutStatusSchema,
  ThemeModeSchema,
  UpdateAppSettingsRequestSchema,
  UpdateShortcutRequestSchema,
  UpdateShortcutResultSchema,
} from '@voiceflow/shared-schemas';

const voiceflowApi: VoiceflowApi = {
  app: {
    getInfo: async () => {
      const result: unknown = await ipcRenderer.invoke(IPC_CHANNELS.APP_GET_INFO);
      return AppInfoSchema.parse(result);
    },
    getStatus: async () => {
      const result: unknown = await ipcRenderer.invoke(IPC_CHANNELS.APP_GET_STATUS);
      return AppStatusSchema.parse(result);
    },
    ping: async (request: PingRequest) => {
      const validatedRequest = PingRequestSchema.parse(request);
      const result: unknown = await ipcRenderer.invoke(
        IPC_CHANNELS.APP_PING,
        validatedRequest,
      );
      return PingResponseSchema.parse(result);
    },
  },
  settings: {
    getAll: async () => {
      const result: unknown = await ipcRenderer.invoke(IPC_CHANNELS.SETTINGS_GET_ALL);
      return AppSettingsSchema.parse(result);
    },
    update: async (request: UpdateAppSettingsRequest) => {
      const validatedRequest = UpdateAppSettingsRequestSchema.parse(request);
      const result: unknown = await ipcRenderer.invoke(
        IPC_CHANNELS.SETTINGS_UPDATE,
        validatedRequest,
      );
      return AppSettingsSchema.parse(result);
    },
    reset: async () => {
      const result: unknown = await ipcRenderer.invoke(IPC_CHANNELS.SETTINGS_RESET);
      return AppSettingsSchema.parse(result);
    },
  },
  shortcuts: {
    getStatus: async () => {
      const result: unknown = await ipcRenderer.invoke(IPC_CHANNELS.SHORTCUTS_GET_STATUS);
      return ShortcutStatusSchema.parse(result);
    },
    update: async (request: UpdateShortcutRequest) => {
      const validatedRequest = UpdateShortcutRequestSchema.parse(request);
      const result: unknown = await ipcRenderer.invoke(
        IPC_CHANNELS.SHORTCUTS_UPDATE,
        validatedRequest,
      );
      return UpdateShortcutResultSchema.parse(result);
    },
    reset: async () => {
      const result: unknown = await ipcRenderer.invoke(IPC_CHANNELS.SHORTCUTS_RESET);
      return UpdateShortcutResultSchema.parse(result);
    },
  },
  widget: {
    getStatus: async () => {
      const result: unknown = await ipcRenderer.invoke(IPC_CHANNELS.WIDGET_GET_STATUS);
      return FloatingWidgetStatusSchema.parse(result);
    },
    hide: async () => {
      await ipcRenderer.invoke(IPC_CHANNELS.WIDGET_HIDE);
    },
    openMain: async () => {
      await ipcRenderer.invoke(IPC_CHANNELS.WIDGET_OPEN_MAIN);
    },
    onThemeChanged: (listener: (theme: ThemeMode) => void) => {
      const handler = (_event: IpcRendererEvent, rawTheme: unknown) => {
        const parsed = ThemeModeSchema.safeParse(rawTheme);
        if (parsed.success) {
          listener(parsed.data);
        }
      };
      ipcRenderer.on(IPC_CHANNELS.WIDGET_THEME_CHANGED, handler);
      return () => {
        ipcRenderer.removeListener(IPC_CHANNELS.WIDGET_THEME_CHANGED, handler);
      };
    },
  },
};

contextBridge.exposeInMainWorld('voiceflow', voiceflowApi);
