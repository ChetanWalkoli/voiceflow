import { ipcMain } from 'electron';
import { IPC_CHANNELS, type ThemeMode } from '@voiceflow/shared-types';
import type { SettingsRepository } from '../database/repositories/settings-repository.js';
import type { TranscriptionHistoryService } from '../history/transcription-history-service.js';
import type { TextInsertionManager } from '../insertion/text-insertion-manager.js';
import type { CommandDiscoveryService } from '../services/commands/command-discovery-service.js';
import type { VoiceCommandService } from '../services/commands/voice-command-service.js';
import type { ConversationService } from '../services/conversation/conversation-service.js';
import type { DictionaryService } from '../services/dictionary/dictionary-service.js';
import type { PersonalizationService } from '../services/personalization/personalization-service.js';
import type { ShortcutManager } from '../shortcuts/shortcut-manager.js';
import type { CredentialManager } from '../services/speech/credential-manager.js';
import type { SpeechIntelligenceService } from '../services/speech/intelligence/speech-intelligence-service.js';
import type { SpeechSessionManager } from '../services/speech/speech-session-manager.js';
import type { WhisperModelManager } from '../services/speech/whisper/whisper-model-manager.js';
import type { GeminiCredentialManager } from '../services/writing/gemini-credential-manager.js';
import type { GeminiProvider } from '../services/writing/gemini-provider.js';
import type { WritingIntelligenceService } from '../services/writing/writing-intelligence-service.js';
import type { UpdateManager } from '../services/updates/update-manager.js';
import type { FloatingWidgetManager } from '../windows/floating-widget-manager.js';
import { assertTrustedIpcSender } from '../security/ipc-sender-guard.js';
import { logger } from '../services/logger.js';
import { getAppInfo, getAppStatus, handlePing } from './app-handlers.js';
import { createCommandDiscoveryIpcHandlers } from './command-discovery-handlers.js';
import { createVoiceCommandsIpcHandlers } from './commands-handlers.js';
import { createConversationIpcHandlers } from './conversation-handlers.js';
import { createDictionaryIpcHandlers } from './dictionary-handlers.js';
import { createHistoryIpcHandlers } from './history-handlers.js';
import { createInsertionIpcHandlers } from './insertion-handlers.js';
import { createPersonalizationIpcHandlers } from './personalization-handlers.js';
import { createSettingsIpcHandlers } from './settings-handlers.js';
import { createShortcutsIpcHandlers } from './shortcuts-handlers.js';
import { createSpeechIntelligenceIpcHandlers } from './speech-intelligence-handlers.js';
import { createSpeechIpcHandlers } from './speech-handlers.js';
import { createUpdatesIpcHandlers } from './updates-handlers.js';
import { createWhisperIpcHandlers } from './whisper-handlers.js';
import { createWidgetIpcHandlers } from './widget-handlers.js';
import { createWritingIpcHandlers } from './writing-handlers.js';

let handlersRegistered = false;

export interface RegisterIpcOptions {
  readonly settingsRepository?: SettingsRepository;
  readonly shortcutManager?: ShortcutManager;
  readonly widgetManager?: FloatingWidgetManager;
  readonly credentialManager?: CredentialManager;
  readonly speechSessionManager?: SpeechSessionManager;
  readonly insertionManager?: TextInsertionManager;
  readonly historyService?: TranscriptionHistoryService;
  readonly whisperModelManager?: WhisperModelManager;
  readonly geminiCredentialManager?: GeminiCredentialManager;
  readonly geminiProvider?: GeminiProvider;
  readonly writingService?: WritingIntelligenceService;
  readonly dictionaryService?: DictionaryService;
  readonly personalizationService?: PersonalizationService;
  readonly conversationService?: ConversationService;
  readonly voiceCommandService?: VoiceCommandService;
  readonly commandDiscoveryService?: CommandDiscoveryService;
  readonly speechIntelligenceService?: SpeechIntelligenceService;
  readonly updateManager?: UpdateManager;
  readonly onResolveTranscriptReview?: (request: {
    readonly reviewId: string;
    readonly action: 'correct' | 'dismiss';
    readonly correctedText?: string | undefined;
  }) => boolean;
  readonly onOpenMainWindow?: () => void;
  readonly onThemeChanged?: (theme: ThemeMode) => void;
  readonly allowedDevOrigin?: string | null;
  readonly packagedRendererDir?: string | null;
}

export function registerIpcHandlers(options: RegisterIpcOptions = {}): void {
  if (handlersRegistered) {
    logger.debug('IPC handlers already registered; skipping duplicate registration');
    return;
  }

  ipcMain.handle(IPC_CHANNELS.APP_GET_INFO, () => getAppInfo());
  ipcMain.handle(IPC_CHANNELS.APP_GET_STATUS, () => getAppStatus());

  ipcMain.handle(IPC_CHANNELS.APP_PING, (_event, request: unknown) => {
    try {
      return handlePing(request);
    } catch (error) {
      logger.warn({ err: error }, 'Invalid app:ping IPC payload rejected');
      throw new Error('Invalid ping request payload', { cause: error });
    }
  });

  if (options.settingsRepository) {
    const settingsHandlers = createSettingsIpcHandlers(options.settingsRepository);

    ipcMain.handle(IPC_CHANNELS.SETTINGS_GET_ALL, () => {
      try {
        return settingsHandlers.getAll();
      } catch (error) {
        logger.error({ err: error }, 'Failed to read settings via IPC');
        throw new Error('Failed to load application settings', { cause: error });
      }
    });

    ipcMain.handle(IPC_CHANNELS.SETTINGS_UPDATE, (_event, request: unknown) => {
      try {
        const updated = settingsHandlers.update(request);
        if (
          request &&
          typeof request === 'object' &&
          'theme' in request &&
          options.onThemeChanged
        ) {
          options.onThemeChanged(updated.theme);
        }
        return updated;
      } catch (error) {
        logger.warn({ err: error }, 'Invalid settings:update IPC payload rejected');
        throw new Error('Invalid settings update payload', { cause: error });
      }
    });

    ipcMain.handle(IPC_CHANNELS.SETTINGS_RESET, () => {
      try {
        const reset = settingsHandlers.reset();
        options.onThemeChanged?.(reset.theme);
        return reset;
      } catch (error) {
        logger.error({ err: error }, 'Failed to reset settings via IPC');
        throw new Error('Failed to reset application settings', { cause: error });
      }
    });

    if (options.shortcutManager) {
      const shortcutsHandlers = createShortcutsIpcHandlers(
        options.shortcutManager,
        options.settingsRepository,
      );

      ipcMain.handle(IPC_CHANNELS.SHORTCUTS_GET_STATUS, () => {
        try {
          return shortcutsHandlers.getStatus();
        } catch (error) {
          logger.error({ err: error }, 'Failed to read shortcut status via IPC');
          throw new Error('Failed to load global shortcut status', { cause: error });
        }
      });

      ipcMain.handle(IPC_CHANNELS.SHORTCUTS_UPDATE, (_event, request: unknown) => {
        try {
          return shortcutsHandlers.update(request);
        } catch (error) {
          logger.warn({ err: error }, 'Invalid shortcuts:update IPC payload rejected');
          throw new Error('Invalid shortcut update payload', { cause: error });
        }
      });

      ipcMain.handle(IPC_CHANNELS.SHORTCUTS_RESET, () => {
        try {
          return shortcutsHandlers.reset();
        } catch (error) {
          logger.error({ err: error }, 'Failed to reset shortcut via IPC');
          throw new Error('Failed to reset global shortcut', { cause: error });
        }
      });
    }
  }

  if (options.widgetManager) {
    const widgetHandlers = createWidgetIpcHandlers(
      options.widgetManager,
      options.onOpenMainWindow ?? (() => undefined),
    );

    ipcMain.handle(IPC_CHANNELS.WIDGET_GET_STATUS, () => widgetHandlers.getStatus());
    ipcMain.handle(IPC_CHANNELS.WIDGET_HIDE, () => widgetHandlers.hide());
    ipcMain.handle(IPC_CHANNELS.WIDGET_OPEN_MAIN, () => widgetHandlers.openMain());
  }

  if (options.credentialManager && options.speechSessionManager) {
    const speechHandlers = createSpeechIpcHandlers(
      options.credentialManager,
      options.speechSessionManager,
    );

    ipcMain.handle(IPC_CHANNELS.SPEECH_GET_CREDENTIAL_STATUS, () =>
      speechHandlers.getCredentialStatus(),
    );

    ipcMain.handle(IPC_CHANNELS.SPEECH_SAVE_API_KEY, (_event, rawKey: unknown) => {
      try {
        return speechHandlers.saveApiKey(rawKey);
      } catch (error) {
        logger.warn('Rejected invalid Deepgram API key save request');
        throw new Error(
          error instanceof Error ? error.message : 'Unable to save API key.',
          { cause: error },
        );
      }
    });

    ipcMain.handle(IPC_CHANNELS.SPEECH_REMOVE_API_KEY, () =>
      speechHandlers.removeApiKey(),
    );

    ipcMain.handle(IPC_CHANNELS.SPEECH_VALIDATE_API_KEY, () =>
      speechHandlers.validateApiKey(),
    );

    ipcMain.handle(IPC_CHANNELS.SPEECH_GET_STATUS, () => speechHandlers.getStatus());

    ipcMain.handle(IPC_CHANNELS.SPEECH_START_SESSION, (_event, rawRequest: unknown) =>
      speechHandlers.startSession(rawRequest),
    );

    ipcMain.handle(IPC_CHANNELS.SPEECH_STOP_SESSION, () => speechHandlers.stopSession());

    ipcMain.on(IPC_CHANNELS.SPEECH_SEND_AUDIO_CHUNK, (_event, rawRequest: unknown) => {
      speechHandlers.sendAudioChunk(rawRequest);
    });
  }

  if (options.insertionManager) {
    const insertionHandlers = createInsertionIpcHandlers(options.insertionManager);

    ipcMain.handle(IPC_CHANNELS.INSERTION_GET_STATUS, () =>
      insertionHandlers.getStatus(),
    );
    ipcMain.handle(IPC_CHANNELS.INSERTION_CAPTURE_TARGET, () =>
      insertionHandlers.captureTarget(),
    );
    ipcMain.handle(IPC_CHANNELS.INSERTION_CLEAR_TARGET, () =>
      insertionHandlers.clearTarget(),
    );
    ipcMain.handle(
      IPC_CHANNELS.INSERTION_INSERT_APPROVED_TEXT,
      (_event, rawRequest: unknown) => insertionHandlers.insertApprovedText(rawRequest),
    );
  }

  if (options.historyService) {
    const historyHandlers = createHistoryIpcHandlers(options.historyService);

    ipcMain.handle(IPC_CHANNELS.HISTORY_GET_PAGE, (_event, rawRequest: unknown) => {
      try {
        return historyHandlers.getPage(rawRequest);
      } catch (error) {
        logger.warn({ err: error }, 'Invalid history:get-page IPC payload rejected');
        throw new Error('Failed to load transcription history', { cause: error });
      }
    });

    ipcMain.handle(IPC_CHANNELS.HISTORY_SEARCH, (_event, rawRequest: unknown) => {
      try {
        return historyHandlers.search(rawRequest);
      } catch (error) {
        logger.warn({ err: error }, 'Invalid history:search IPC payload rejected');
        throw new Error('Failed to search transcription history', { cause: error });
      }
    });

    ipcMain.handle(IPC_CHANNELS.HISTORY_GET_BY_ID, (_event, rawRequest: unknown) => {
      try {
        return historyHandlers.getById(rawRequest);
      } catch (error) {
        logger.warn({ err: error }, 'Invalid history:get-by-id IPC payload rejected');
        throw new Error('Failed to load transcription details', { cause: error });
      }
    });

    ipcMain.handle(IPC_CHANNELS.HISTORY_DELETE, (_event, rawRequest: unknown) => {
      try {
        return historyHandlers.delete(rawRequest);
      } catch (error) {
        logger.warn({ err: error }, 'Invalid history:delete IPC payload rejected');
        throw new Error('Failed to delete transcription entry', { cause: error });
      }
    });
  }

  if (options.whisperModelManager) {
    const whisperHandlers = createWhisperIpcHandlers(options.whisperModelManager);

    ipcMain.handle(IPC_CHANNELS.WHISPER_GET_STATUS, () => whisperHandlers.getStatus());
    ipcMain.handle(
      IPC_CHANNELS.WHISPER_DOWNLOAD_MODEL,
      (_event, rawRequest: unknown) => whisperHandlers.downloadModel(rawRequest),
    );
    ipcMain.handle(
      IPC_CHANNELS.WHISPER_CANCEL_DOWNLOAD,
      (_event, rawRequest: unknown) => whisperHandlers.cancelDownload(rawRequest),
    );
    ipcMain.handle(IPC_CHANNELS.WHISPER_DELETE_MODEL, (_event, rawRequest: unknown) =>
      whisperHandlers.deleteModel(rawRequest),
    );
  }

  if (
    options.geminiCredentialManager &&
    options.geminiProvider &&
    options.writingService
  ) {
    const writingHandlers = createWritingIpcHandlers(
      options.geminiCredentialManager,
      options.geminiProvider,
      options.writingService,
    );

    ipcMain.handle(IPC_CHANNELS.WRITING_GET_CREDENTIAL_STATUS, () =>
      writingHandlers.getCredentialStatus(),
    );
    ipcMain.handle(IPC_CHANNELS.WRITING_SAVE_API_KEY, (_event, rawKey: unknown) =>
      writingHandlers.saveApiKey(rawKey),
    );
    ipcMain.handle(
      IPC_CHANNELS.WRITING_VALIDATE_API_KEY,
      (_event, rawRequest: unknown) => writingHandlers.validateApiKey(rawRequest),
    );
    ipcMain.handle(IPC_CHANNELS.WRITING_REMOVE_API_KEY, () =>
      writingHandlers.removeApiKey(),
    );
    ipcMain.handle(IPC_CHANNELS.WRITING_GET_MODELS, () => writingHandlers.getModels());
    ipcMain.handle(IPC_CHANNELS.WRITING_EXECUTE, (_event, rawRequest: unknown) =>
      writingHandlers.execute(rawRequest),
    );
    ipcMain.handle(IPC_CHANNELS.WRITING_CANCEL, (_event, rawRequest: unknown) =>
      writingHandlers.cancel(rawRequest),
    );
  }

  if (options.dictionaryService) {
    const dictionaryHandlers = createDictionaryIpcHandlers(options.dictionaryService);

    ipcMain.handle(IPC_CHANNELS.DICTIONARY_LIST, (_event, rawQuery: unknown) =>
      dictionaryHandlers.list(rawQuery),
    );
    ipcMain.handle(IPC_CHANNELS.DICTIONARY_GET, (_event, rawRequest: unknown) =>
      dictionaryHandlers.get(rawRequest),
    );
    ipcMain.handle(IPC_CHANNELS.DICTIONARY_ADD, (_event, rawInput: unknown) =>
      dictionaryHandlers.add(rawInput),
    );
    ipcMain.handle(IPC_CHANNELS.DICTIONARY_UPDATE, (_event, rawInput: unknown) =>
      dictionaryHandlers.update(rawInput),
    );
    ipcMain.handle(IPC_CHANNELS.DICTIONARY_DELETE, (_event, rawRequest: unknown) =>
      dictionaryHandlers.delete(rawRequest),
    );
    ipcMain.handle(IPC_CHANNELS.DICTIONARY_GET_STATS, () =>
      dictionaryHandlers.getStats(),
    );
    ipcMain.handle(IPC_CHANNELS.DICTIONARY_EXPORT, () =>
      dictionaryHandlers.exportToFile(),
    );
    ipcMain.handle(IPC_CHANNELS.DICTIONARY_IMPORT, () =>
      dictionaryHandlers.importFromFile(),
    );
  }

  if (options.personalizationService) {
    const personalizationHandlers = createPersonalizationIpcHandlers(
      options.personalizationService,
    );

    ipcMain.handle(IPC_CHANNELS.PERSONALIZATION_GET_PREFERENCES, () =>
      personalizationHandlers.getPreferences(),
    );
    ipcMain.handle(
      IPC_CHANNELS.PERSONALIZATION_UPDATE_PREFERENCES,
      (_event, rawInput: unknown) =>
        personalizationHandlers.updatePreferences(rawInput),
    );
    ipcMain.handle(IPC_CHANNELS.PERSONALIZATION_RESET_PREFERENCES, () =>
      personalizationHandlers.resetPreferences(),
    );
    ipcMain.handle(IPC_CHANNELS.PERSONALIZATION_LIST_CONTEXTS, () =>
      personalizationHandlers.listContexts(),
    );
    ipcMain.handle(
      IPC_CHANNELS.PERSONALIZATION_CREATE_CONTEXT,
      (_event, rawInput: unknown) => personalizationHandlers.createContext(rawInput),
    );
    ipcMain.handle(
      IPC_CHANNELS.PERSONALIZATION_UPDATE_CONTEXT,
      (_event, rawInput: unknown) => personalizationHandlers.updateContext(rawInput),
    );
    ipcMain.handle(
      IPC_CHANNELS.PERSONALIZATION_DELETE_CONTEXT,
      (_event, rawRequest: unknown) =>
        personalizationHandlers.deleteContext(rawRequest),
    );
    ipcMain.handle(IPC_CHANNELS.PERSONALIZATION_DETECT_APP_CONTEXT, () =>
      personalizationHandlers.detectAppContext(),
    );
  }

  if (options.conversationService) {
    const convHandlers = createConversationIpcHandlers(options.conversationService);
    const guardConv = (event: Electron.IpcMainInvokeEvent) => {
      if (options.allowedDevOrigin !== undefined || options.packagedRendererDir !== undefined) {
        assertTrustedIpcSender(event, {
          allowedDevOrigin: options.allowedDevOrigin ?? null,
          packagedRendererDir: options.packagedRendererDir ?? null,
          mainWindowOnly: true,
        });
      }
    };
    ipcMain.handle(IPC_CHANNELS.CONVERSATION_LIST, (event, rawQuery: unknown) => {
      guardConv(event);
      return convHandlers.list(rawQuery);
    });
    ipcMain.handle(IPC_CHANNELS.CONVERSATION_CREATE, (event, rawInput: unknown) => {
      guardConv(event);
      return convHandlers.create(rawInput);
    });
    ipcMain.handle(IPC_CHANNELS.CONVERSATION_GET, (event, rawRequest: unknown) => {
      guardConv(event);
      return convHandlers.get(rawRequest);
    });
    ipcMain.handle(IPC_CHANNELS.CONVERSATION_RENAME, (event, rawInput: unknown) => {
      guardConv(event);
      return convHandlers.rename(rawInput);
    });
    ipcMain.handle(IPC_CHANNELS.CONVERSATION_DELETE, (event, rawRequest: unknown) => {
      guardConv(event);
      return convHandlers.delete(rawRequest);
    });
    ipcMain.handle(IPC_CHANNELS.CONVERSATION_GET_MESSAGES, (event, rawQuery: unknown) => {
      guardConv(event);
      return convHandlers.getMessages(rawQuery);
    });
    ipcMain.handle(
      IPC_CHANNELS.CONVERSATION_DELETE_MESSAGE,
      (event, rawRequest: unknown) => {
        guardConv(event);
        return convHandlers.deleteMessage(rawRequest);
      },
    );
    ipcMain.handle(IPC_CHANNELS.CONVERSATION_SEND_MESSAGE, (event, rawInput: unknown) => {
      guardConv(event);
      return convHandlers.sendMessage(rawInput);
    });
    ipcMain.handle(IPC_CHANNELS.CONVERSATION_CANCEL, (event, rawRequest: unknown) => {
      guardConv(event);
      return convHandlers.cancel(rawRequest);
    });
    ipcMain.handle(IPC_CHANNELS.CONVERSATION_GET_SETTINGS, (event) => {
      guardConv(event);
      return convHandlers.getSettings();
    });
    ipcMain.handle(
      IPC_CHANNELS.CONVERSATION_UPDATE_SETTINGS,
      (event, rawInput: unknown) => {
        guardConv(event);
        return convHandlers.updateSettings(rawInput);
      },
    );
  }

  if (options.voiceCommandService) {
    const commandHandlers = createVoiceCommandsIpcHandlers(options.voiceCommandService);
    ipcMain.handle(IPC_CHANNELS.COMMANDS_GET_SETTINGS, () =>
      commandHandlers.getSettings(),
    );
    ipcMain.handle(
      IPC_CHANNELS.COMMANDS_UPDATE_SETTINGS,
      (_event, rawInput: unknown) => commandHandlers.updateSettings(rawInput),
    );
    ipcMain.handle(IPC_CHANNELS.COMMANDS_GET_CATALOG, () =>
      commandHandlers.getCatalog(),
    );
    ipcMain.handle(IPC_CHANNELS.COMMANDS_EXECUTE, (_event, rawRequest: unknown) =>
      commandHandlers.execute(rawRequest),
    );
  }

  if (options.commandDiscoveryService) {
    const discHandlers = createCommandDiscoveryIpcHandlers(
      options.commandDiscoveryService,
    );
    ipcMain.handle(IPC_CHANNELS.DISCOVERY_GET_SETTINGS, () =>
      discHandlers.getSettings(),
    );
    ipcMain.handle(
      IPC_CHANNELS.DISCOVERY_UPDATE_SETTINGS,
      (_event, rawInput: unknown) => discHandlers.updateSettings(rawInput),
    );
    ipcMain.handle(IPC_CHANNELS.DISCOVERY_LIST_ALIASES, () =>
      discHandlers.listAliases(),
    );
    ipcMain.handle(IPC_CHANNELS.DISCOVERY_CREATE_ALIAS, (_event, rawInput: unknown) =>
      discHandlers.createAlias(rawInput),
    );
    ipcMain.handle(IPC_CHANNELS.DISCOVERY_UPDATE_ALIAS, (_event, rawInput: unknown) =>
      discHandlers.updateAlias(rawInput),
    );
    ipcMain.handle(
      IPC_CHANNELS.DISCOVERY_DELETE_ALIAS,
      (_event, rawRequest: unknown) => discHandlers.deleteAlias(rawRequest),
    );
    ipcMain.handle(
      IPC_CHANNELS.DISCOVERY_GET_SUGGESTIONS,
      (_event, rawRequest: unknown) => discHandlers.getSuggestions(rawRequest),
    );
    ipcMain.handle(IPC_CHANNELS.DISCOVERY_GET_USAGE, () => discHandlers.getUsage());
    ipcMain.handle(IPC_CHANNELS.DISCOVERY_CLEAR_USAGE, () =>
      discHandlers.clearUsage(),
    );
  }

  if (options.speechIntelligenceService) {
    const intelHandlers = createSpeechIntelligenceIpcHandlers(
      options.speechIntelligenceService,
      options.onResolveTranscriptReview,
    );
    ipcMain.handle(IPC_CHANNELS.SPEECH_INTEL_GET_PREFERENCES, () =>
      intelHandlers.getPreferences(),
    );
    ipcMain.handle(
      IPC_CHANNELS.SPEECH_INTEL_UPDATE_PREFERENCES,
      (_event, rawInput: unknown) => intelHandlers.updatePreferences(rawInput),
    );
    ipcMain.handle(IPC_CHANNELS.SPEECH_INTEL_GET_CAPABILITIES, () =>
      intelHandlers.getCapabilities(),
    );
    ipcMain.handle(
      IPC_CHANNELS.SPEECH_INTEL_RESOLVE_REVIEW,
      (_event, rawRequest: unknown) => intelHandlers.resolveReview(rawRequest),
    );
  }

  if (options.updateManager) {
    const updatesHandlers = createUpdatesIpcHandlers(options.updateManager);
    const guardUpdates = (event: Electron.IpcMainInvokeEvent) => {
      if (options.allowedDevOrigin !== undefined || options.packagedRendererDir !== undefined) {
        assertTrustedIpcSender(event, {
          allowedDevOrigin: options.allowedDevOrigin ?? null,
          packagedRendererDir: options.packagedRendererDir ?? null,
          mainWindowOnly: true,
        });
      }
    };
    ipcMain.handle(IPC_CHANNELS.UPDATES_GET_STATE, (event) => {
      guardUpdates(event);
      return updatesHandlers.getState();
    });
    ipcMain.handle(IPC_CHANNELS.UPDATES_GET_PREFERENCES, (event) => {
      guardUpdates(event);
      return updatesHandlers.getPreferences();
    });
    ipcMain.handle(IPC_CHANNELS.UPDATES_UPDATE_PREFERENCES, (event, rawInput: unknown) => {
      guardUpdates(event);
      return updatesHandlers.updatePreferences(rawInput);
    });
    ipcMain.handle(IPC_CHANNELS.UPDATES_CHECK, (event) => {
      guardUpdates(event);
      return updatesHandlers.checkForUpdates();
    });
    ipcMain.handle(IPC_CHANNELS.UPDATES_DOWNLOAD, (event) => {
      guardUpdates(event);
      return updatesHandlers.downloadUpdate();
    });
    ipcMain.handle(IPC_CHANNELS.UPDATES_INSTALL, (event) => {
      guardUpdates(event);
      return updatesHandlers.quitAndInstall();
    });
  }

  handlersRegistered = true;
  logger.info('Allowlisted IPC handlers registered');
}

export function unregisterIpcHandlers(): void {
  ipcMain.removeHandler(IPC_CHANNELS.APP_GET_INFO);
  ipcMain.removeHandler(IPC_CHANNELS.APP_GET_STATUS);
  ipcMain.removeHandler(IPC_CHANNELS.APP_PING);
  ipcMain.removeHandler(IPC_CHANNELS.SETTINGS_GET_ALL);
  ipcMain.removeHandler(IPC_CHANNELS.SETTINGS_UPDATE);
  ipcMain.removeHandler(IPC_CHANNELS.SETTINGS_RESET);
  ipcMain.removeHandler(IPC_CHANNELS.SHORTCUTS_GET_STATUS);
  ipcMain.removeHandler(IPC_CHANNELS.SHORTCUTS_UPDATE);
  ipcMain.removeHandler(IPC_CHANNELS.SHORTCUTS_RESET);
  ipcMain.removeHandler(IPC_CHANNELS.WIDGET_GET_STATUS);
  ipcMain.removeHandler(IPC_CHANNELS.WIDGET_HIDE);
  ipcMain.removeHandler(IPC_CHANNELS.WIDGET_OPEN_MAIN);
  ipcMain.removeHandler(IPC_CHANNELS.SPEECH_GET_CREDENTIAL_STATUS);
  ipcMain.removeHandler(IPC_CHANNELS.SPEECH_SAVE_API_KEY);
  ipcMain.removeHandler(IPC_CHANNELS.SPEECH_REMOVE_API_KEY);
  ipcMain.removeHandler(IPC_CHANNELS.SPEECH_VALIDATE_API_KEY);
  ipcMain.removeHandler(IPC_CHANNELS.SPEECH_GET_STATUS);
  ipcMain.removeHandler(IPC_CHANNELS.SPEECH_START_SESSION);
  ipcMain.removeHandler(IPC_CHANNELS.SPEECH_STOP_SESSION);
  ipcMain.removeAllListeners(IPC_CHANNELS.SPEECH_SEND_AUDIO_CHUNK);
  ipcMain.removeHandler(IPC_CHANNELS.INSERTION_GET_STATUS);
  ipcMain.removeHandler(IPC_CHANNELS.INSERTION_CAPTURE_TARGET);
  ipcMain.removeHandler(IPC_CHANNELS.INSERTION_CLEAR_TARGET);
  ipcMain.removeHandler(IPC_CHANNELS.INSERTION_INSERT_APPROVED_TEXT);
  ipcMain.removeHandler(IPC_CHANNELS.HISTORY_GET_PAGE);
  ipcMain.removeHandler(IPC_CHANNELS.HISTORY_SEARCH);
  ipcMain.removeHandler(IPC_CHANNELS.HISTORY_GET_BY_ID);
  ipcMain.removeHandler(IPC_CHANNELS.HISTORY_DELETE);
  ipcMain.removeHandler(IPC_CHANNELS.WHISPER_GET_STATUS);
  ipcMain.removeHandler(IPC_CHANNELS.WHISPER_DOWNLOAD_MODEL);
  ipcMain.removeHandler(IPC_CHANNELS.WHISPER_CANCEL_DOWNLOAD);
  ipcMain.removeHandler(IPC_CHANNELS.WHISPER_DELETE_MODEL);
  ipcMain.removeHandler(IPC_CHANNELS.WRITING_GET_CREDENTIAL_STATUS);
  ipcMain.removeHandler(IPC_CHANNELS.WRITING_SAVE_API_KEY);
  ipcMain.removeHandler(IPC_CHANNELS.WRITING_VALIDATE_API_KEY);
  ipcMain.removeHandler(IPC_CHANNELS.WRITING_REMOVE_API_KEY);
  ipcMain.removeHandler(IPC_CHANNELS.WRITING_GET_MODELS);
  ipcMain.removeHandler(IPC_CHANNELS.WRITING_EXECUTE);
  ipcMain.removeHandler(IPC_CHANNELS.WRITING_CANCEL);
  ipcMain.removeHandler(IPC_CHANNELS.DICTIONARY_LIST);
  ipcMain.removeHandler(IPC_CHANNELS.DICTIONARY_GET);
  ipcMain.removeHandler(IPC_CHANNELS.DICTIONARY_ADD);
  ipcMain.removeHandler(IPC_CHANNELS.DICTIONARY_UPDATE);
  ipcMain.removeHandler(IPC_CHANNELS.DICTIONARY_DELETE);
  ipcMain.removeHandler(IPC_CHANNELS.DICTIONARY_GET_STATS);
  ipcMain.removeHandler(IPC_CHANNELS.DICTIONARY_EXPORT);
  ipcMain.removeHandler(IPC_CHANNELS.DICTIONARY_IMPORT);
  ipcMain.removeHandler(IPC_CHANNELS.PERSONALIZATION_GET_PREFERENCES);
  ipcMain.removeHandler(IPC_CHANNELS.PERSONALIZATION_UPDATE_PREFERENCES);
  ipcMain.removeHandler(IPC_CHANNELS.PERSONALIZATION_RESET_PREFERENCES);
  ipcMain.removeHandler(IPC_CHANNELS.PERSONALIZATION_LIST_CONTEXTS);
  ipcMain.removeHandler(IPC_CHANNELS.PERSONALIZATION_CREATE_CONTEXT);
  ipcMain.removeHandler(IPC_CHANNELS.PERSONALIZATION_UPDATE_CONTEXT);
  ipcMain.removeHandler(IPC_CHANNELS.PERSONALIZATION_DELETE_CONTEXT);
  ipcMain.removeHandler(IPC_CHANNELS.PERSONALIZATION_DETECT_APP_CONTEXT);
  ipcMain.removeHandler(IPC_CHANNELS.CONVERSATION_LIST);
  ipcMain.removeHandler(IPC_CHANNELS.CONVERSATION_CREATE);
  ipcMain.removeHandler(IPC_CHANNELS.CONVERSATION_GET);
  ipcMain.removeHandler(IPC_CHANNELS.CONVERSATION_RENAME);
  ipcMain.removeHandler(IPC_CHANNELS.CONVERSATION_DELETE);
  ipcMain.removeHandler(IPC_CHANNELS.CONVERSATION_GET_MESSAGES);
  ipcMain.removeHandler(IPC_CHANNELS.CONVERSATION_DELETE_MESSAGE);
  ipcMain.removeHandler(IPC_CHANNELS.CONVERSATION_SEND_MESSAGE);
  ipcMain.removeHandler(IPC_CHANNELS.CONVERSATION_CANCEL);
  ipcMain.removeHandler(IPC_CHANNELS.CONVERSATION_GET_SETTINGS);
  ipcMain.removeHandler(IPC_CHANNELS.CONVERSATION_UPDATE_SETTINGS);
  ipcMain.removeHandler(IPC_CHANNELS.COMMANDS_GET_SETTINGS);
  ipcMain.removeHandler(IPC_CHANNELS.COMMANDS_UPDATE_SETTINGS);
  ipcMain.removeHandler(IPC_CHANNELS.COMMANDS_GET_CATALOG);
  ipcMain.removeHandler(IPC_CHANNELS.COMMANDS_EXECUTE);
  ipcMain.removeHandler(IPC_CHANNELS.DISCOVERY_GET_SETTINGS);
  ipcMain.removeHandler(IPC_CHANNELS.DISCOVERY_UPDATE_SETTINGS);
  ipcMain.removeHandler(IPC_CHANNELS.DISCOVERY_LIST_ALIASES);
  ipcMain.removeHandler(IPC_CHANNELS.DISCOVERY_CREATE_ALIAS);
  ipcMain.removeHandler(IPC_CHANNELS.DISCOVERY_UPDATE_ALIAS);
  ipcMain.removeHandler(IPC_CHANNELS.DISCOVERY_DELETE_ALIAS);
  ipcMain.removeHandler(IPC_CHANNELS.DISCOVERY_GET_SUGGESTIONS);
  ipcMain.removeHandler(IPC_CHANNELS.DISCOVERY_GET_USAGE);
  ipcMain.removeHandler(IPC_CHANNELS.DISCOVERY_CLEAR_USAGE);
  ipcMain.removeHandler(IPC_CHANNELS.SPEECH_INTEL_GET_PREFERENCES);
  ipcMain.removeHandler(IPC_CHANNELS.SPEECH_INTEL_UPDATE_PREFERENCES);
  ipcMain.removeHandler(IPC_CHANNELS.SPEECH_INTEL_GET_CAPABILITIES);
  ipcMain.removeHandler(IPC_CHANNELS.SPEECH_INTEL_RESOLVE_REVIEW);
  ipcMain.removeHandler(IPC_CHANNELS.UPDATES_GET_STATE);
  ipcMain.removeHandler(IPC_CHANNELS.UPDATES_GET_PREFERENCES);
  ipcMain.removeHandler(IPC_CHANNELS.UPDATES_UPDATE_PREFERENCES);
  ipcMain.removeHandler(IPC_CHANNELS.UPDATES_CHECK);
  ipcMain.removeHandler(IPC_CHANNELS.UPDATES_DOWNLOAD);
  ipcMain.removeHandler(IPC_CHANNELS.UPDATES_INSTALL);
  handlersRegistered = false;
}
