import { create } from 'zustand';
import {
  DEFAULT_APP_SETTINGS,
  type AppInfo,
  type AppRoute,
  type AppSettings,
  type AppStatus,
  type ShortcutStatus,
  type ThemeMode,
  type UpdateAppSettingsRequest,
  type UpdateShortcutRequest,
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
  shortcutStatus: ShortcutStatus | null;
  isUpdatingShortcut: boolean;
  shortcutError: string | null;
  appInfo: AppInfo | null;
  appStatus: AppStatus | null;
  statusError: string | null;
  isLoadingStatus: boolean;
  writingDraftText: string;
  dictionaryDraftTerm: string;
  setRoute: (route: AppRoute) => void;
  openWritingWithText: (text: string) => void;
  clearWritingDraft: () => void;
  openDictionaryWithTerm: (term: string) => void;
  clearDictionaryDraft: () => void;
  setTheme: (theme: ThemeMode) => Promise<void>;
  toggleTheme: () => Promise<void>;
  loadSettings: () => Promise<void>;
  updateSettings: (partial: UpdateAppSettingsRequest) => Promise<void>;
  resetSettings: () => Promise<void>;
  loadShortcutStatus: () => Promise<void>;
  updateShortcut: (request: UpdateShortcutRequest) => Promise<boolean>;
  resetShortcut: () => Promise<boolean>;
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
  shortcutStatus: null,
  isUpdatingShortcut: false,
  shortcutError: null,
  appInfo: null,
  appStatus: null,
  statusError: null,
  isLoadingStatus: false,
  writingDraftText: '',
  dictionaryDraftTerm: '',

  setRoute: (route) => set({ route }),

  openWritingWithText: (text) => set({ route: 'writing', writingDraftText: text }),

  clearWritingDraft: () => set({ writingDraftText: '' }),

  openDictionaryWithTerm: (term) =>
    set({ route: 'dictionary', dictionaryDraftTerm: term }),

  clearDictionaryDraft: () => set({ dictionaryDraftTerm: '' }),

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
          activationShortcutEnabled:
            partial.activationShortcutEnabled ?? current.activationShortcutEnabled,
          activationShortcut: partial.activationShortcut ?? current.activationShortcut,
          widgetPositionX:
            partial.widgetPositionX !== undefined
              ? partial.widgetPositionX
              : current.widgetPositionX,
          widgetPositionY:
            partial.widgetPositionY !== undefined
              ? partial.widgetPositionY
              : current.widgetPositionY,
          selectedMicrophoneId:
            partial.selectedMicrophoneId !== undefined
              ? partial.selectedMicrophoneId
              : current.selectedMicrophoneId,
          speechLanguage: partial.speechLanguage ?? current.speechLanguage,
          speechProvider: partial.speechProvider ?? current.speechProvider,
          whisperModelId: partial.whisperModelId ?? current.whisperModelId,
          useDictionaryForDeepgram:
            partial.useDictionaryForDeepgram ?? current.useDictionaryForDeepgram,
          useDictionaryForWhisper:
            partial.useDictionaryForWhisper ?? current.useDictionaryForWhisper,
          useDictionaryForGemini:
            partial.useDictionaryForGemini ?? current.useDictionaryForGemini,
          autoInsertEnabled: partial.autoInsertEnabled ?? current.autoInsertEnabled,
          lockTargetWindow: partial.lockTargetWindow ?? current.lockTargetWindow,
          restoreClipboardAfterInsert:
            partial.restoreClipboardAfterInsert ?? current.restoreClipboardAfterInsert,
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

  loadShortcutStatus: async () => {
    const api = getVoiceflowApi();
    if (!api) {
      set({ shortcutError: 'Shortcuts IPC bridge unavailable in this environment.' });
      return;
    }

    try {
      const shortcutStatus = await api.shortcuts.getStatus();
      set({ shortcutStatus, shortcutError: null });
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Failed to load shortcut status.';
      set({ shortcutError: message });
    }
  },

  updateShortcut: async (request) => {
    const api = getVoiceflowApi();
    if (!api) {
      set({ shortcutError: 'Shortcuts IPC bridge unavailable.' });
      return false;
    }

    set({ isUpdatingShortcut: true, shortcutError: null });
    try {
      const result = await api.shortcuts.update(request);
      set({
        settings: result.settings,
        shortcutStatus: result.status,
        isUpdatingShortcut: false,
        shortcutError: result.ok ? null : result.status.error,
      });
      return result.ok;
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Failed to update global shortcut.';
      set({ isUpdatingShortcut: false, shortcutError: message });
      return false;
    }
  },

  resetShortcut: async () => {
    const api = getVoiceflowApi();
    if (!api) {
      set({ shortcutError: 'Shortcuts IPC bridge unavailable.' });
      return false;
    }

    set({ isUpdatingShortcut: true, shortcutError: null });
    try {
      const result = await api.shortcuts.reset();
      set({
        settings: result.settings,
        shortcutStatus: result.status,
        isUpdatingShortcut: false,
        shortcutError: result.ok ? null : result.status.error,
      });
      return result.ok;
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Failed to reset global shortcut.';
      set({ isUpdatingShortcut: false, shortcutError: message });
      return false;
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
