import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_APP_SETTINGS,
  type ThemeMode,
  type VoiceflowApi,
} from '@voiceflow/shared-types';
import { FloatingWidget } from '../../src/renderer/features/floating-widget';

describe('FloatingWidget UI', () => {
  let themeListener: ((theme: ThemeMode) => void) | null = null;
  let mockApi: VoiceflowApi;

  beforeEach(() => {
    themeListener = null;
    document.documentElement.removeAttribute('data-theme');

    mockApi = {
      app: {
        getInfo: vi.fn(),
        getStatus: vi.fn(),
        ping: vi.fn(),
      },
      settings: {
        getAll: vi.fn().mockResolvedValue({
          ...DEFAULT_APP_SETTINGS,
          theme: 'light',
          updatedAt: new Date().toISOString(),
        }),
        update: vi.fn(),
        reset: vi.fn(),
      },
      shortcuts: {
        getStatus: vi.fn(),
        update: vi.fn(),
        reset: vi.fn(),
      },
      widget: {
        getStatus: vi.fn().mockResolvedValue({
          visible: true,
          state: 'ready',
          error: null,
        }),
        hide: vi.fn().mockResolvedValue(undefined),
        openMain: vi.fn().mockResolvedValue(undefined),
        onThemeChanged: vi.fn((cb: (theme: ThemeMode) => void) => {
          themeListener = cb;
          return () => {
            themeListener = null;
          };
        }),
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
        startSession: vi.fn().mockResolvedValue({
          ok: false,
          status: {
            state: 'error',
            sessionId: null,
            language: 'en',
            error: 'Deepgram API key is not configured.',
            queuedBytes: 0,
          },
        }),
        stopSession: vi.fn().mockResolvedValue({
          state: 'idle',
          sessionId: null,
          language: 'en',
          error: null,
          queuedBytes: 0,
        }),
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
  });

  it('renders ready state, shortcut hint, and wires hide and open-main controls', async () => {
    render(<FloatingWidget />);

    await waitFor(() => {
      expect(screen.getByText('Ready (Deepgram)')).toBeInTheDocument();
    });

    expect(screen.getByText('Voiceflow AI')).toBeInTheDocument();
    expect(screen.getByText('Ctrl + Shift + Space')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Start Mic' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Hide floating widget' }));
    expect(mockApi.widget.hide).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: 'Open main application' }));
    expect(mockApi.widget.openMain).toHaveBeenCalledTimes(1);
  });

  it('synchronizes theme changes pushed from main process', async () => {
    render(<FloatingWidget />);

    await waitFor(() => {
      expect(document.documentElement.getAttribute('data-theme')).toBe('light');
    });

    themeListener?.('dark');
    await waitFor(() => {
      expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
    });
  });

  it('handles unavailable IPC bridge gracefully and disables Start Mic', () => {
    Object.defineProperty(window, 'voiceflow', {
      value: undefined,
      configurable: true,
      writable: true,
    });

    render(<FloatingWidget />);

    expect(screen.getByRole('alert')).toHaveTextContent('Desktop IPC bridge unavailable.');
    expect(screen.getByRole('button', { name: 'Start Mic' })).toBeDisabled();
  });

  it('requests widget, speech, and insertion status and wires Start Mic', async () => {
    render(<FloatingWidget />);

    await waitFor(() => {
      expect(mockApi.widget.getStatus).toHaveBeenCalledTimes(1);
      expect(mockApi.speech.getStatus).toHaveBeenCalledTimes(1);
      expect(mockApi.insertion.getStatus).toHaveBeenCalledTimes(1);
      expect(mockApi.speech.onTranscript).toHaveBeenCalledTimes(1);
      expect(mockApi.insertion.onStatusChanged).toHaveBeenCalledTimes(1);
    });

    const startBtn = screen.getByRole('button', { name: 'Start Mic' });
    expect(startBtn).toBeEnabled();
    fireEvent.click(startBtn);

    await waitFor(() => {
      expect(mockApi.speech.startSession).toHaveBeenCalledWith({ language: 'en' });
    });
  });

  it('shows disabled message without starting mic when clicking Command while disabled', async () => {
    render(<FloatingWidget />);

    const commandBtn = await screen.findByRole('button', { name: 'Command' });
    fireEvent.click(commandBtn);

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(
        'Voice commands are disabled. Enable them in Settings.',
      );
    });
    expect(mockApi.speech.startSession).not.toHaveBeenCalled();
  });

  it('starts voice_command session from Command button when enabled', async () => {
    vi.mocked(mockApi.commands.getSettings).mockResolvedValueOnce({
      enabled: true,
      spokenFeedbackEnabled: true,
      updatedAt: 1,
    });

    render(<FloatingWidget />);

    const commandBtn = await screen.findByRole('button', { name: 'Command' });
    fireEvent.click(commandBtn);

    await waitFor(() => {
      expect(mockApi.speech.startSession).toHaveBeenCalledWith({
        language: 'en',
        purpose: 'voice_command',
      });
    });
  });

  it('shows Needs review for low-confidence Deepgram segment, supports manual correction and Add to Dictionary', async () => {
    const callbacks: {
      transcript: ((seg: unknown) => void) | null;
      status: ((status: unknown) => void) | null;
    } = { transcript: null, status: null };

    vi.mocked(mockApi.speech.onTranscript).mockImplementation((cb) => {
      callbacks.transcript = cb as (seg: unknown) => void;
      return () => {
        callbacks.transcript = null;
      };
    });
    vi.mocked(mockApi.speech.onStatusChanged).mockImplementation((cb) => {
      callbacks.status = cb as (status: unknown) => void;
      return () => {
        callbacks.status = null;
      };
    });
    vi.mocked(mockApi.dictionary.add).mockResolvedValueOnce({
      id: 'dict-1',
      term: 'Voiceflow AI',
      normalizedTerm: 'voiceflow ai',
      category: 'custom',
      description: null,
      pronunciation: null,
      aliases: [],
      preferredReplacement: null,
      caseSensitive: false,
      enabled: true,
      createdAt: 1,
      updatedAt: 1,
    });

    render(<FloatingWidget />);

    await waitFor(() => {
      expect(screen.getByText('Ready (Deepgram)')).toBeInTheDocument();
      expect(callbacks.transcript).not.toBeNull();
    });

    callbacks.status?.({
      state: 'listening',
      sessionId: 'sess-1',
      purpose: 'voice_typing',
      language: 'en',
      error: null,
      queuedBytes: 0,
    });

    callbacks.transcript?.({
      sessionId: 'sess-1',
      sequence: 0,
      text: 'voice flow ai',
      isFinal: true,
      speechFinal: true,
      confidence: 0.42,
      start: 0,
      end: 1,
      timestamp: new Date(0).toISOString(),
    });

    await waitFor(() => {
      expect(screen.getByText(/Needs review \(42% confidence\)/)).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Correct' }));
    const input = screen.getByLabelText('Corrected transcript');
    fireEvent.change(input, { target: { value: 'Voiceflow AI' } });
    fireEvent.click(screen.getByRole('button', { name: 'Apply' }));

    await waitFor(() => {
      expect(screen.getByText('Correction applied.')).toBeInTheDocument();
      expect(screen.getAllByText('Voiceflow AI').length).toBeGreaterThanOrEqual(2);
    });

    fireEvent.click(screen.getByRole('button', { name: 'Add to Dictionary' }));
    await waitFor(() => {
      expect(mockApi.dictionary.add).toHaveBeenCalledWith({
        term: 'Voiceflow AI',
        category: 'custom',
      });
    });
  });

  it('does not show review warning when confidence is null or provider is Whisper', async () => {
    const callbacks: {
      transcript: ((seg: unknown) => void) | null;
      status: ((status: unknown) => void) | null;
    } = { transcript: null, status: null };

    vi.mocked(mockApi.settings.getAll).mockResolvedValueOnce({
      ...DEFAULT_APP_SETTINGS,
      speechProvider: 'whisper-local',
      updatedAt: new Date().toISOString(),
    });
    vi.mocked(mockApi.speech.onTranscript).mockImplementation((cb) => {
      callbacks.transcript = cb as (seg: unknown) => void;
      return () => {
        callbacks.transcript = null;
      };
    });
    vi.mocked(mockApi.speech.onStatusChanged).mockImplementation((cb) => {
      callbacks.status = cb as (status: unknown) => void;
      return () => {
        callbacks.status = null;
      };
    });

    render(<FloatingWidget />);
    await waitFor(() => {
      expect(callbacks.transcript).not.toBeNull();
    });

    callbacks.status?.({
      state: 'listening',
      sessionId: 'sess-w',
      purpose: 'voice_typing',
      language: 'en',
      error: null,
      queuedBytes: 0,
    });

    callbacks.transcript?.({
      sessionId: 'sess-w',
      sequence: 0,
      text: 'Offline whisper text',
      isFinal: true,
      speechFinal: true,
      confidence: 0.2,
      start: 0,
      end: 1,
      timestamp: new Date(0).toISOString(),
    });

    await waitFor(() => {
      expect(screen.getByText('Offline whisper text')).toBeInTheDocument();
    });
    expect(screen.queryByRole('region', { name: 'Transcript review' })).not.toBeInTheDocument();
  });
});
