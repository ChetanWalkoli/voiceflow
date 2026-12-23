import { create } from 'zustand';
import {
  DEFAULT_APP_SETTINGS,
  type AppInfo,
  type AppRoute,
  type AppSettings,
  type AppStatus,
  type ThemeMode,
  type UpdateAppSettingsRequest,
} from '@voiceflow/shared-types';
import { getVoiceflowApi } from '../lib/ipc-client';

const FALLBACK_SETTINGS: AppSettings = {
  ...DEFAULT_APP_SETTINGS,
  updatedAt: new Date(0).toISOString(),
};

function hasEffectiveChange(
  current: AppSettings,
  partial: UpdateAppSettingsRequest,
): boolean {
  for (const [key, value] of Object.entries(partial)) {
    if (value === undefined) {
      continue;
    }
    if (current[key as keyof UpdateAppSettingsRequest] !== value) {
      return true;
    }
  }
  return false;
}

interface AppState {
  route: AppRoute;
  theme: ThemeMode;
  settings: AppSettings;
  settingsLoaded: boolean;
  isLoadingSettings: boolean;
  isSavingSettings: boolean;
  settingsError: string | null;
  appInfo: AppInfo | null;
  appStatus: AppStatus | null;
  statusError: string | null;
  isLoadingStatus: boolean;
  setRoute: (route: AppRoute) => void;
  setTheme: (theme: ThemeMode) => Promise<void>;
  toggleTheme: () => Promise<void>;
  loadSettings: () => Promise<void>;
  updateSettings: (partial: UpdateAppSettingsRequest) => Promise<void>;
  resetSettings: () => Promise<void>;
  loadSystemStatus: () => Promise<void>;
}

export const useAppStore = create<AppState>((set, get) => ({
  route: 'dashboard',
  theme: FALLBACK_SETTINGS.theme,
  settings: FALLBACK_SETTINGS,
  settingsLoaded: false,
  isLoadingSettings: false,
  isSavingSettings: false,
  settingsError: null,
  appInfo: null,
  appStatus: null,
  statusError: null,
  isLoadingStatus: false,

  setRoute: (route) => set({ route }),

  setTheme: async (theme) => {
    await get().updateSettings({ theme });
  },

  toggleTheme: async () => {
    const currentTheme = get().theme;
    const nextTheme: ThemeMode = currentTheme === 'dark' ? 'light' : 'dark';
    await get().updateSettings({ theme: nextTheme });
  },

  loadSettings: async () => {
    if (get().isLoadingSettings) {
      return;
    }

    const api = getVoiceflowApi();
    if (!api) {
      set({
        settingsLoaded: true,
        isLoadingSettings: false,
        settingsError: 'Settings IPC bridge unavailable in this environment.',
      });
      return;
    }

    set({ isLoadingSettings: true, settingsError: null });
    try {
      const settings = await api.settings.getAll();
      set({
        settings,
        theme: settings.theme,
        settingsLoaded: true,
        isLoadingSettings: false,
        settingsError: null,
      });
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Failed to load persisted settings.';
      set({
        settingsLoaded: true,
        isLoadingSettings: false,
        settingsError: message,
      });
    }
  },

  updateSettings: async (partial) => {
    const current = get().settings;
    if (!hasEffectiveChange(current, partial)) {
      return;
    }

    const api = getVoiceflowApi();
    if (!api) {
      const nextTheme = partial.theme ?? current.theme;
      set({
        settings: {
          theme: partial.theme ?? current.theme,
          launchAtStartup: partial.launchAtStartup ?? current.launchAtStartup,
          minimizeToTray: partial.minimizeToTray ?? current.minimizeToTray,
          startMinimized: partial.startMinimized ?? current.startMinimized,
          language: partial.language ?? current.language,
          updatedAt: current.updatedAt,
        },
        theme: nextTheme,
        settingsError: 'Settings IPC bridge unavailable; changes are not persisted.',
      });
      return;
    }

    set({ isSavingSettings: true, settingsError: null });
    try {
      const updated = await api.settings.update(partial);
      set({
        settings: updated,
        theme: updated.theme,
        isSavingSettings: false,
        settingsError: null,
      });
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Failed to persist settings.';
      set({ isSavingSettings: false, settingsError: message });
    }
  },

  resetSettings: async () => {
    const api = getVoiceflowApi();
    if (!api) {
      set({
        settings: FALLBACK_SETTINGS,
        theme: FALLBACK_SETTINGS.theme,
        settingsError: 'Settings IPC bridge unavailable; reset applied locally only.',
      });
      return;
    }

    set({ isSavingSettings: true, settingsError: null });
    try {
      const reset = await api.settings.reset();
      set({
        settings: reset,
        theme: reset.theme,
        isSavingSettings: false,
        settingsError: null,
      });
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Failed to reset settings.';
      set({ isSavingSettings: false, settingsError: message });
    }
  },

  loadSystemStatus: async () => {
    const api = getVoiceflowApi();
    if (!api) {
      set({
        statusError: 'Desktop IPC bridge unavailable in this environment.',
        isLoadingStatus: false,
      });
      return;
    }

    set({ isLoadingStatus: true, statusError: null });
    try {
      const [appInfo, appStatus] = await Promise.all([
        api.app.getInfo(),
        api.app.getStatus(),
      ]);
      set({ appInfo, appStatus, isLoadingStatus: false, statusError: null });
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Failed to load application status.';
      set({ statusError: message, isLoadingStatus: false });
    }
  },
}));
