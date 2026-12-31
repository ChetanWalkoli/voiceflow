import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_ACTIVATION_SHORTCUT,
  DEFAULT_APP_SETTINGS,
  type AppSettings,
  type ShortcutStatus,
  type UpdateAppSettingsRequest,
  type UpdateShortcutRequest,
  type VoiceflowApi,
} from '@voiceflow/shared-types';
import { App } from '../../src/renderer/app/App';
import { useAppStore } from '../../src/renderer/stores/use-app-store';

function installMockBridge() {
  let persistedSettings: AppSettings = {
    ...DEFAULT_APP_SETTINGS,
    updatedAt: new Date().toISOString(),
  };

  let shortcutStatus: ShortcutStatus = {
    enabled: true,
    configuredAccelerator: DEFAULT_ACTIVATION_SHORTCUT,
    activeAccelerator: DEFAULT_ACTIVATION_SHORTCUT,
    state: 'active',
    error: null,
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
          activationShortcutEnabled:
            partial.activationShortcutEnabled ??
            persistedSettings.activationShortcutEnabled,
          activationShortcut:
            partial.activationShortcut ?? persistedSettings.activationShortcut,
          widgetPositionX:
            partial.widgetPositionX !== undefined
              ? partial.widgetPositionX
              : persistedSettings.widgetPositionX,
          widgetPositionY:
            partial.widgetPositionY !== undefined
              ? partial.widgetPositionY
              : persistedSettings.widgetPositionY,
          selectedMicrophoneId:
            partial.selectedMicrophoneId !== undefined
              ? partial.selectedMicrophoneId
              : persistedSettings.selectedMicrophoneId,
          speechLanguage: partial.speechLanguage ?? persistedSettings.speechLanguage,
          speechProvider: partial.speechProvider ?? persistedSettings.speechProvider,
          whisperModelId: partial.whisperModelId ?? persistedSettings.whisperModelId,
          useDictionaryForDeepgram:
            partial.useDictionaryForDeepgram ??
            persistedSettings.useDictionaryForDeepgram,
          useDictionaryForWhisper:
            partial.useDictionaryForWhisper ??
            persistedSettings.useDictionaryForWhisper,
          useDictionaryForGemini:
            partial.useDictionaryForGemini ??
            persistedSettings.useDictionaryForGemini,
          autoInsertEnabled:
            partial.autoInsertEnabled ?? persistedSettings.autoInsertEnabled,
          lockTargetWindow:
            partial.lockTargetWindow ?? persistedSettings.lockTargetWindow,
          restoreClipboardAfterInsert:
            partial.restoreClipboardAfterInsert ??
            persistedSettings.restoreClipboardAfterInsert,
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
    shortcuts: {
      getStatus: vi.fn(async () => ({ ...shortcutStatus })),
      update: vi.fn(async (request: UpdateShortcutRequest) => {
        const nextEnabled = request.enabled ?? shortcutStatus.enabled;
        const nextAccel = request.accelerator ?? shortcutStatus.configuredAccelerator;
        shortcutStatus = {
          enabled: nextEnabled,
          configuredAccelerator: nextAccel,
          activeAccelerator: nextEnabled ? nextAccel : null,
          state: nextEnabled ? 'active' : 'disabled',
          error: null,
        };
        persistedSettings = {
          ...persistedSettings,
          activationShortcutEnabled: nextEnabled,
          activationShortcut: nextAccel,
          updatedAt: new Date().toISOString(),
        };
        return {
          ok: true,
          status: { ...shortcutStatus },
          settings: { ...persistedSettings },
        };
      }),
      reset: vi.fn(async () => {
        shortcutStatus = {
          enabled: true,
          configuredAccelerator: DEFAULT_ACTIVATION_SHORTCUT,
          activeAccelerator: DEFAULT_ACTIVATION_SHORTCUT,
          state: 'active',
          error: null,
        };
        return {
          ok: true,
          status: { ...shortcutStatus },
          settings: { ...persistedSettings },
        };
      }),
    },
      widget: {
        getStatus: vi.fn().mockResolvedValue({
          visible: false,
          state: 'idle',
          error: null,
        }),
        hide: vi.fn().mockResolvedValue(undefined),
        openMain: vi.fn().mockResolvedValue(undefined),
        onThemeChanged: vi.fn(() => () => undefined),
      },
      speech: {
        getCredentialStatus: vi.fn().mockResolvedValue({
          configured: false,
          encryptionAvailable: true,
        }),
        saveApiKey: vi.fn(),
        removeApiKey: vi.fn(),
        validateApiKey: vi.fn(),
        getStatus: vi.fn().mockResolvedValue({
          state: 'idle',
          sessionId: null,
          language: 'en',
          error: null,
          queuedBytes: 0,
        }),
        startSession: vi.fn(),
        stopSession: vi.fn(),
        sendAudioChunk: vi.fn(),
        onTranscript: vi.fn(() => () => undefined),
        onStatusChanged: vi.fn(() => () => undefined),
      },
      insertion: {
        getStatus: vi.fn().mockResolvedValue({
          state: 'idle',
          target: null,
          lastSentAt: null,
          error: null,
        }),
        captureTarget: vi.fn(),
        clearTarget: vi.fn(),
        insertApprovedText: vi.fn().mockResolvedValue({
          ok: false,
          status: { state: 'idle', target: null, lastSentAt: null, error: null },
          errorCode: 'no-target',
        }),
        onStatusChanged: vi.fn(() => () => undefined),
      },
      history: {
        getPage: vi.fn().mockResolvedValue({
          items: [],
          total: 0,
          page: 1,
          pageSize: 20,
          totalPages: 0,
        }),
        search: vi.fn().mockResolvedValue({
          items: [],
          total: 0,
          page: 1,
          pageSize: 20,
          totalPages: 0,
        }),
        getById: vi.fn().mockResolvedValue(null),
        delete: vi.fn().mockResolvedValue({ deleted: false, id: '' }),
        onUpdated: vi.fn(() => () => undefined),
      },
      whisper: {
        getStatus: vi.fn().mockResolvedValue({
          binaryAvailable: false,
          binaryPath: null,
          modelsDirectory: 'C:\\mock\\models\\whisper',
          models: [],
        }),
        downloadModel: vi.fn(),
        cancelDownload: vi.fn(),
        deleteModel: vi.fn(),
        onDownloadProgress: vi.fn(() => () => undefined),
      },
      writing: {
        getCredentialStatus: vi.fn().mockResolvedValue({
          configured: false,
          encryptionAvailable: true,
          decryptable: false,
        }),
        saveApiKey: vi.fn(),
        validateApiKey: vi.fn(),
        removeApiKey: vi.fn(),
        getModels: vi.fn().mockResolvedValue([]),
        execute: vi.fn(),
        cancel: vi.fn(),
      },
      dictionary: {
        list: vi.fn().mockResolvedValue({
          items: [],
          total: 0,
          page: 1,
          pageSize: 25,
          totalPages: 0,
        }),
        get: vi.fn(),
        add: vi.fn(),
        update: vi.fn(),
        delete: vi.fn(),
        getStats: vi.fn().mockResolvedValue({
          total: 0,
          enabled: 0,
          disabled: 0,
          byCategory: {
            personal: 0,
            technical: 0,
            abbreviation: 0,
            organization: 0,
            product: 0,
            custom: 0,
          },
        }),
        exportToFile: vi.fn(),
        importFromFile: vi.fn(),
      },
      personalization: {
        getPreferences: vi.fn().mockResolvedValue({
          preferredLanguage: 'auto',
          defaultTone: 'professional',
          formality: 'balanced',
          responseLength: 'concise',
          writingStyle: 'natural',
          personalizationEnabled: true,
          applicationContextEnabled: false,
          defaultContextId: 'general',
          customRules: [],
          updatedAt: 0,
        }),
        updatePreferences: vi.fn(),
        resetPreferences: vi.fn(),
        listContexts: vi.fn().mockResolvedValue([]),
        createContext: vi.fn(),
        updateContext: vi.fn(),
        deleteContext: vi.fn(),
        detectAppContext: vi.fn().mockResolvedValue({
          status: 'disabled',
          category: 'unknown',
          resolvedContextId: 'general',
          source: 'default',
        }),
      },
      conversation: {
        list: vi.fn().mockResolvedValue({ items: [], total: 0, page: 1, pageSize: 30, totalPages: 0 }),
        create: vi.fn(),
        get: vi.fn().mockResolvedValue(null),
        rename: vi.fn(),
        delete: vi.fn(),
        getMessages: vi.fn().mockResolvedValue({ items: [], total: 0, page: 1, pageSize: 50, totalPages: 0 }),
        deleteMessage: vi.fn(),
        sendMessage: vi.fn(),
        cancel: vi.fn().mockResolvedValue({ cancelled: false }),
        getSettings: vi.fn().mockResolvedValue({ ttsEnabled: true, ttsVoiceUri: null, ttsRate: 1.0, ttsPitch: 1.0, updatedAt: 0 }),
        updateSettings: vi.fn(),
        onStreamEvent: vi.fn(() => () => undefined),
      },
      commands: {
        getSettings: vi.fn().mockResolvedValue({ enabled: false, spokenFeedbackEnabled: true, updatedAt: 0 }),
        updateSettings: vi.fn(),
        getCatalog: vi.fn().mockResolvedValue([]),
        execute: vi.fn(),
        onResultEvent: vi.fn(() => () => undefined),
      },
      commandDiscovery: {
        getSettings: vi.fn().mockResolvedValue({
          contextualSuggestionsEnabled: true,
          personalAliasesEnabled: true,
          usageBasedSuggestionsEnabled: false,
          updatedAt: 0,
        }),
        updateSettings: vi.fn(),
        listAliases: vi.fn().mockResolvedValue([]),
        createAlias: vi.fn(),
        updateAlias: vi.fn(),
        deleteAlias: vi.fn(),
        getSuggestions: vi.fn().mockResolvedValue([]),
        getUsage: vi.fn().mockResolvedValue([]),
        clearUsage: vi.fn().mockResolvedValue({ cleared: true }),
      },
      speechIntelligence: {
        getPreferences: vi.fn().mockResolvedValue({
          normalizationEnabled: true,
          punctuationCleanupEnabled: true,
          capitalizeSentencesEnabled: true,
          dictionaryReplacementsEnabled: true,
          confidenceIndicatorsEnabled: true,
          reviewConfidenceThreshold: 0.75,
          updatedAt: 0,
        }),
        updatePreferences: vi.fn(),
        getCapabilities: vi.fn().mockResolvedValue([]),
        resolveReview: vi.fn().mockResolvedValue({ ok: true }),
      },
      updates: {
        getState: vi.fn().mockResolvedValue({
          status: 'idle',
          currentVersion: '0.1.0',
          availableVersion: null,
          releaseNotes: null,
          releaseDate: null,
          downloadProgress: null,
          lastCheckedAt: null,
          channel: 'stable',
          error: null,
          errorCategory: null,
          isDevMode: true,
          cancellationSupported: false,
          codeSigningConfigured: false,
        }),
        getPreferences: vi.fn().mockResolvedValue({
          autoCheckEnabled: true,
          channel: 'stable',
          notificationsEnabled: true,
          autoDownload: false,
          autoInstall: false,
          updatedAt: '2026-12-31T00:00:00.000Z',
        }),
        updatePreferences: vi.fn(),
        checkForUpdates: vi.fn(),
        downloadUpdate: vi.fn(),
        quitAndInstall: vi.fn(),
        onStateChanged: vi.fn(() => () => undefined),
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
      shortcutStatus: null,
      isUpdatingShortcut: false,
      shortcutError: null,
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
    expect(mockApi.shortcuts.getStatus).toHaveBeenCalledTimes(1);
  });

  it('navigates to Settings, manages global shortcut, persists theme, and resets', async () => {
    render(<App />);

    await waitFor(() => {
      expect(mockApi.settings.getAll).toHaveBeenCalledTimes(1);
    });

    fireEvent.click(screen.getByRole('button', { name: 'Settings' }));

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Settings' })).toBeInTheDocument();
    });

    expect(screen.getByText('Global Keyboard Shortcut')).toBeInTheDocument();
    expect(screen.getByText('Ctrl + Shift + Space')).toBeInTheDocument();
    expect(screen.getByText('Active')).toBeInTheDocument();

    // Capture and cancel
    fireEvent.click(screen.getByRole('button', { name: 'Change Shortcut' }));
    expect(
      screen.getByText(/Press your desired key combination now/i),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));

    // Theme persistence
    fireEvent.click(screen.getByRole('button', { name: 'Dark' }));
    await waitFor(() => {
      expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
    });
    expect(mockApi.settings.update).toHaveBeenCalledWith({ theme: 'dark' });

    // Restore default shortcut
    fireEvent.click(screen.getByRole('button', { name: 'Restore Default' }));
    await waitFor(() => {
      expect(mockApi.shortcuts.reset).toHaveBeenCalledTimes(1);
    });

    fireEvent.click(screen.getByRole('button', { name: 'Reset to defaults' }));
    await waitFor(() => {
      expect(mockApi.settings.reset).toHaveBeenCalledTimes(1);
    });
  });
});
