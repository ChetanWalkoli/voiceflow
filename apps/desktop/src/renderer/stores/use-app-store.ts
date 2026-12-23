import { create } from 'zustand';
import type { AppInfo, AppRoute, AppStatus, ThemeMode } from '@voiceflow/shared-types';
import { getVoiceflowApi } from '../lib/ipc-client';

interface AppState {
  route: AppRoute;
  theme: ThemeMode;
  appInfo: AppInfo | null;
  appStatus: AppStatus | null;
  statusError: string | null;
  isLoadingStatus: boolean;
  setRoute: (route: AppRoute) => void;
  setTheme: (theme: ThemeMode) => void;
  toggleTheme: () => void;
  loadSystemStatus: () => Promise<void>;
}

export const useAppStore = create<AppState>((set, get) => ({
  route: 'dashboard',
  theme: 'light',
  appInfo: null,
  appStatus: null,
  statusError: null,
  isLoadingStatus: false,

  setRoute: (route) => set({ route }),
  setTheme: (theme) => set({ theme }),
  toggleTheme: () => set({ theme: get().theme === 'light' ? 'dark' : 'light' }),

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
