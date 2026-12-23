import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_APP_SETTINGS,
  type AppSettings,
  type UpdateAppSettingsRequest,
  type VoiceflowApi,
} from '@voiceflow/shared-types';
import { App } from '../../src/renderer/app/App';
import { useAppStore } from '../../src/renderer/stores/use-app-store';

function installMockBridge() {
  let persistedSettings: AppSettings = {
    ...DEFAULT_APP_SETTINGS,
    updatedAt: new Date().toISOString(),
  };

  const mockApi: VoiceflowApi = {
    app: {
      getInfo: vi.fn().mockResolvedValue({
        name: 'Voiceflow AI',
        version: '0.1.0',
        platform: 'win32',
        arch: 'x64',
        electronVersion: '45.8.2',
        chromeVersion: '134.0.0',
        nodeVersion: '24.24.0',
      }),
      getStatus: vi.fn().mockResolvedValue({
        ready: true,
        phase: 'Phase 0 — Architecture Foundation',
        mode: 'test',
        uptimeSeconds: 1.2,
      }),
      ping: vi.fn().mockResolvedValue({
        ok: true,
        echo: 'test',
        timestamp: new Date().toISOString(),
      }),
    },
    settings: {
      getAll: vi.fn(async () => ({ ...persistedSettings })),
      update: vi.fn(async (partial: UpdateAppSettingsRequest) => {
        persistedSettings = {
          theme: partial.theme ?? persistedSettings.theme,
          launchAtStartup: partial.launchAtStartup ?? persistedSettings.launchAtStartup,
          minimizeToTray: partial.minimizeToTray ?? persistedSettings.minimizeToTray,
          startMinimized: partial.startMinimized ?? persistedSettings.startMinimized,
          language: partial.language ?? persistedSettings.language,
          updatedAt: new Date().toISOString(),
        };
        return { ...persistedSettings };
      }),
      reset: vi.fn(async () => {
        persistedSettings = {
          ...DEFAULT_APP_SETTINGS,
          updatedAt: new Date().toISOString(),
        };
        return { ...persistedSettings };
      }),
    },
  };

  Object.defineProperty(window, 'voiceflow', {
    value: mockApi,
    configurable: true,
    writable: true,
  });

  return mockApi;
}

describe('Voiceflow AI Desktop Shell', () => {
  let mockApi: VoiceflowApi;

  beforeEach(() => {
    useAppStore.setState({
      route: 'dashboard',
      theme: DEFAULT_APP_SETTINGS.theme,
      settings: {
        ...DEFAULT_APP_SETTINGS,
        updatedAt: new Date(0).toISOString(),
      },
      settingsLoaded: false,
      isLoadingSettings: false,
      isSavingSettings: false,
      settingsError: null,
      appInfo: null,
      appStatus: null,
      statusError: null,
      isLoadingStatus: false,
    });
    mockApi = installMockBridge();
  });

  it('renders branding, sidebar navigation, and loads application status via IPC', async () => {
    render(<App />);

    expect(screen.getByText('Voiceflow AI')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Dashboard' })).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText('Foundation Ready')).toBeInTheDocument();
    });

    expect(screen.getByText('win32 (x64)')).toBeInTheDocument();
    expect(screen.getByText('45.8.2')).toBeInTheDocument();
    expect(mockApi.settings.getAll).toHaveBeenCalledTimes(1);
  });

  it('navigates to Settings, persists theme changes, and resets to defaults', async () => {
    render(<App />);

    await waitFor(() => {
      expect(mockApi.settings.getAll).toHaveBeenCalledTimes(1);
    });

    fireEvent.click(screen.getByRole('button', { name: 'Settings' }));

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Settings' })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Dark' }));
    await waitFor(() => {
      expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
    });
    expect(mockApi.settings.update).toHaveBeenCalledWith({ theme: 'dark' });

    fireEvent.click(screen.getByRole('button', { name: 'Reset to defaults' }));
    await waitFor(() => {
      expect(mockApi.settings.reset).toHaveBeenCalledTimes(1);
    });
  });
});
