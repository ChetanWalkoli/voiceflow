import { join } from 'node:path';
import { app, BrowserWindow, screen, session, type Session } from 'electron';
import {
  DEFAULT_ACTIVATION_SHORTCUT,
  IPC_CHANNELS,
  type ThemeMode,
  type WidgetPosition,
} from '@voiceflow/shared-types';
import { DatabaseManager } from '../database/database-manager.js';
import { SettingsRepository } from '../database/repositories/settings-repository.js';
import { TranscriptionRepository } from '../database/repositories/transcription-repository.js';
import { UpdateSettingsRepository } from '../database/repositories/update-settings-repository.js';
import { createElectronUpdaterAdapter } from '../services/updates/electron-updater-adapter.js';
import { UpdateManager } from '../services/updates/update-manager.js';
import { TranscriptionHistoryService } from '../history/transcription-history-service.js';
import { TargetWindowManager } from '../insertion/target-window-manager.js';
import { TextInsertionManager } from '../insertion/text-insertion-manager.js';
import { Win32Bridge } from '../insertion/win32-bridge.js';
import {
  registerIpcHandlers,
  unregisterIpcHandlers,
  type RegisterIpcOptions,
} from '../ipc/register-handlers.js';
import { applyMediaPermissionPolicy } from '../security/media-permissions.js';
import { applyContentSecurityPolicy } from '../security/web-security.js';
import { logger } from '../services/logger.js';
import { CommandDiscoveryRepository } from '../services/commands/command-discovery-repository.js';
import { CommandDiscoveryService } from '../services/commands/command-discovery-service.js';
import { VoiceCommandRegistry } from '../services/commands/command-registry.js';
import { VoiceCommandService } from '../services/commands/voice-command-service.js';
import { ConversationRepository } from '../services/conversation/conversation-repository.js';
import { ConversationService } from '../services/conversation/conversation-service.js';
import { GeminiConversationProvider } from '../services/conversation/gemini-conversation-provider.js';
import { DictionaryRepository } from '../services/dictionary/dictionary-repository.js';
import { DictionaryService } from '../services/dictionary/dictionary-service.js';
import { WindowsAppMetadataProvider } from '../services/personalization/app-metadata-provider.js';
import { PersonalizationRepository } from '../services/personalization/personalization-repository.js';
import { PersonalizationService } from '../services/personalization/personalization-service.js';
import { CredentialManager } from '../services/speech/credential-manager.js';
import { PendingReviewGate } from '../services/speech/intelligence/pending-review-gate.js';
import { SpeechIntelligenceService } from '../services/speech/intelligence/speech-intelligence-service.js';
import { SpeechSessionManager } from '../services/speech/speech-session-manager.js';
import { WhisperLocalProvider } from '../services/speech/whisper/whisper-local-provider.js';
import { WhisperModelManager } from '../services/speech/whisper/whisper-model-manager.js';
import { WhisperProcessManager } from '../services/speech/whisper/whisper-process-manager.js';
import { GeminiCredentialManager } from '../services/writing/gemini-credential-manager.js';
import { GeminiProvider } from '../services/writing/gemini-provider.js';
import { WritingIntelligenceService } from '../services/writing/writing-intelligence-service.js';
import { ShortcutManager } from '../shortcuts/shortcut-manager.js';
import { TrayManager } from '../tray/tray-manager.js';
import { FloatingWidgetManager } from '../windows/floating-widget-manager.js';
import { CleanupManager } from './cleanup-manager.js';
import { WindowManager } from './window-manager.js';

export interface ElectronAppLike {
  readonly isPackaged: boolean;
  requestSingleInstanceLock: () => boolean;
  whenReady: () => Promise<void>;
  quit: () => void;
  on: (event: string, listener: (...args: unknown[]) => void) => unknown;
}

export interface TrayManagerLike {
  initialize: () => boolean;
  isInitialized: () => boolean;
  updateMenu: () => void;
  dispose: () => void;
}

export interface SettingsReaderLike {
  get: {
    (key: 'minimizeToTray' | 'startMinimized' | 'activationShortcutEnabled'): boolean;
    (key: 'activationShortcut'): string;
    (key: 'widgetPositionX' | 'widgetPositionY'): number | null;
  };
}

export interface AppLifecycleDeps {
  readonly electronApp: ElectronAppLike;
  readonly getDefaultSession: () => Session;
  readonly platform: NodeJS.Platform;
  readonly windowManager: WindowManager;
  readonly cleanupManager: CleanupManager;
  readonly databaseManager: DatabaseManager;
  readonly createTrayManager: (options: {
    readonly isPackaged: boolean;
    readonly isWindowVisible: () => boolean;
    readonly isWidgetVisible: () => boolean;
    readonly onOpen: () => void;
    readonly onHide: () => void;
    readonly onShowWidget: () => void;
    readonly onHideWidget: () => void;
    readonly onQuit: () => void;
  }) => TrayManagerLike;
  readonly createShortcutManager: (options: {
    readonly onActivate: () => void;
  }) => ShortcutManager;
  readonly createWidgetManager: (options: {
    readonly getSavedPosition: () => WidgetPosition | null;
    readonly onPositionCommitted: (position: WidgetPosition) => void;
    readonly onVisibilityChange: (visible: boolean) => void;
  }) => FloatingWidgetManager;
  readonly applyCsp: (targetSession: Session, isDev: boolean) => void;
  readonly applyMediaPermissions?: (
    targetSession: Session,
    allowedDevOrigin: string | null,
  ) => void;
  readonly registerIpc: (options?: RegisterIpcOptions) => void;
  readonly unregisterIpc: () => void;
}

function createDefaultDeps(): AppLifecycleDeps {
  return {
    electronApp: app as unknown as ElectronAppLike,
    getDefaultSession: () => session.defaultSession,
    platform: process.platform,
    windowManager: new WindowManager(),
    cleanupManager: new CleanupManager(),
    databaseManager: new DatabaseManager(),
    createTrayManager: (options) => new TrayManager(options),
    createShortcutManager: (options) => new ShortcutManager(options),
    createWidgetManager: (options) => new FloatingWidgetManager(options),
    applyCsp: applyContentSecurityPolicy,
    applyMediaPermissions: applyMediaPermissionPolicy,
    registerIpc: registerIpcHandlers,
    unregisterIpc: unregisterIpcHandlers,
  };
}

/**
 * Orchestrates Electron application startup, single-instance locking, database
 * initialization, system tray lifecycle, floating widget management, global
 * shortcuts, window activation, explicit quit, and deterministic LIFO cleanup.
 */
export class AppLifecycle {
  private readonly deps: AppLifecycleDeps;
  private trayManager: TrayManagerLike | null = null;
  private settingsReader: SettingsReaderLike | null = null;
  private isStarted = false;

  constructor(deps: Partial<AppLifecycleDeps> = {}) {
    this.deps = { ...createDefaultDeps(), ...deps };
  }

  start(): boolean {
    if (this.isStarted) {
      logger.debug('AppLifecycle.start() called more than once; ignoring');
      return true;
    }

    this.isStarted = true;
    logger.info({ platform: this.deps.platform }, 'Starting Voiceflow AI');

    const acquiredLock = this.deps.electronApp.requestSingleInstanceLock();
    if (!acquiredLock) {
      logger.info('Another instance of Voiceflow AI is already running; exiting');
      this.deps.electronApp.quit();
      return false;
    }

    this.registerLifecycleEvents();

    this.deps.electronApp
      .whenReady()
      .then(() => {
        this.initializeReadyState();
      })
      .catch(async (error: unknown) => {
        logger.error({ err: error }, 'Failed to initialize Voiceflow AI');
        await this.deps.cleanupManager.run();
        this.deps.electronApp.quit();
      });

    return true;
  }

  requestQuit(): void {
    logger.info('Intentional application quit requested');
    this.deps.windowManager.setIntentionalQuit(true);
    this.deps.electronApp.quit();
  }

  private initializeReadyState(): void {
    logger.info('Electron application ready');

    const isDev = !this.deps.electronApp.isPackaged;
    const defaultSession = this.deps.getDefaultSession();
    this.deps.applyCsp(defaultSession, isDev);
    const devServerUrl = process.env.ELECTRON_RENDERER_URL;
    const allowedDevOrigin = devServerUrl ? new URL(devServerUrl).origin : null;
    const packagedRendererDir = join(__dirname, '../renderer');
    this.deps.applyMediaPermissions?.(
      defaultSession,
      allowedDevOrigin,
    );

    const db = this.deps.databaseManager.initialize();
    this.deps.cleanupManager.register('database', () => {
      this.deps.databaseManager.close();
    });

    const settingsRepository = new SettingsRepository(db);
    this.settingsReader = settingsRepository;

    const transcriptionRepository = new TranscriptionRepository(db);
    const historyService = new TranscriptionHistoryService({
      repository: transcriptionRepository,
      onUpdated: () => {
        this.deps.windowManager.notifyHistoryUpdated?.();
      },
    });

    const win32Bridge = new Win32Bridge();
    const targetWindowManager = new TargetWindowManager({ bridge: win32Bridge });
    const insertionManager = new TextInsertionManager({
      bridge: win32Bridge,
      targetManager: targetWindowManager,
      getSettings: () => {
        const s = settingsRepository.getAll();
        return {
          autoInsertEnabled: s.autoInsertEnabled,
          lockTargetWindow: s.lockTargetWindow,
          restoreClipboardAfterInsert: s.restoreClipboardAfterInsert,
        };
      },
    });

    const credentialManager = new CredentialManager();
    const dictionaryRepository = new DictionaryRepository(db);
    const dictionaryService = new DictionaryService(dictionaryRepository);
    const speechIntelligenceService = new SpeechIntelligenceService({
      db,
      getDictionaryRules: () => {
        const entries = dictionaryRepository.listEnabled();
        const rules: Array<{ source: string; replacement: string; enabled: boolean }> = [];
        for (const entry of entries) {
          const replacement = entry.preferredReplacement ?? entry.term;
          rules.push({ source: entry.term, replacement, enabled: true });
          for (const alias of entry.aliases) {
            rules.push({ source: alias, replacement, enabled: true });
          }
        }
        return rules;
      },
    });
    const pendingReviewGate = new PendingReviewGate(speechIntelligenceService);
    this.deps.cleanupManager.register('pending-review-gate', () => {
      pendingReviewGate.clearAll();
    });
    const personalizationRepository = new PersonalizationRepository(db);
    const appMetadataProvider = new WindowsAppMetadataProvider({
      targetManager: targetWindowManager,
      bridge: win32Bridge,
    });
    const personalizationService = new PersonalizationService(
      personalizationRepository,
      {
        detectAppCategory: () => appMetadataProvider.detectCategory(),
      },
    );
    const geminiCredentialManager = new GeminiCredentialManager();
    const geminiProvider = new GeminiProvider();
    const voiceCommandRegistry = new VoiceCommandRegistry();
    const commandDiscoveryRepository = new CommandDiscoveryRepository(db);
    const commandDiscoveryService = new CommandDiscoveryService(
      commandDiscoveryRepository,
      voiceCommandRegistry,
    );
    const voiceCommandService = new VoiceCommandService({
      db,
      registry: voiceCommandRegistry,
      resolvePersonalAlias: (normalizedPhrase) =>
        commandDiscoveryService.resolveEnabledAlias(normalizedPhrase),
      onSuccessfulExecution: (commandId) => {
        commandDiscoveryService.recordSuccessfulExecution(commandId);
      },
      onExecuteAction: (action) => {
        if (action.type === 'show-app') {
          this.deps.windowManager.focusOrCreateMainWindow();
        } else if (action.type === 'hide-app') {
          this.deps.windowManager.hideMainWindow();
        } else if (action.type === 'set-theme') {
          settingsRepository.update({ theme: action.theme });
          widgetManager.notifyThemeChanged(action.theme);
        } else if (action.type === 'stop-response') {
          conversationService.cancel();
        } else if (action.type === 'stop-voice-typing') {
          if (speechSessionManager.getActivePurpose() === 'voice_typing') {
            void speechSessionManager.stopSession();
          }
        }
      },
      onResultEvent: (result) => {
        this.deps.windowManager.notifyCommandResult?.(result);
      },
    });
    const conversationRepository = new ConversationRepository(db);
    const geminiConversationProvider = new GeminiConversationProvider();
    const conversationService = new ConversationService({
      repository: conversationRepository,
      credentialManager: geminiCredentialManager,
      provider: geminiConversationProvider,
      getDictionaryBlock: () => {
        try {
          if (!settingsRepository.get('useDictionaryForGemini')) {
            return '';
          }
          return dictionaryService.getGeminiTerminologyBlock();
        } catch {
          return '';
        }
      },
      onStreamEvent: (event) => {
        this.deps.windowManager.notifyConversationStream?.(event);
      },
    });
    this.deps.cleanupManager.register('conversation-service', () => {
      conversationService.dispose();
    });
    const writingService = new WritingIntelligenceService({
      credentialManager: geminiCredentialManager,
      provider: geminiProvider,
      getDictionaryBlock: () => {
        try {
          if (!settingsRepository.get('useDictionaryForGemini')) {
            return '';
          }
          return dictionaryService.getGeminiTerminologyBlock();
        } catch {
          return '';
        }
      },
      getPersonalizationBlock: (contextId) => {
        try {
          return personalizationService.getPersonalizationBlock(contextId);
        } catch {
          return '';
        }
      },
    });
    const whisperModelManager = new WhisperModelManager({
      onProgress: (progress) => {
        this.deps.windowManager.notifyWhisperProgress?.(progress);
      },
    });
    const whisperProcessManager = new WhisperProcessManager();
    const whisperProvider = new WhisperLocalProvider({
      modelManager: whisperModelManager,
      processManager: whisperProcessManager,
      getModelId: () => {
        try {
          return settingsRepository.get('whisperModelId');
        } catch {
          return 'base';
        }
      },
    });

    const speechSessionManager = new SpeechSessionManager({
      credentialManager,
      whisperProvider,
      getActiveProvider: () => {
        try {
          return settingsRepository.get('speechProvider');
        } catch {
          return 'deepgram';
        }
      },
      getDefaultLanguage: () => {
        try {
          return settingsRepository.get('speechLanguage');
        } catch {
          return 'en';
        }
      },
      getDeepgramKeyterms: () => {
        try {
          if (!settingsRepository.get('useDictionaryForDeepgram')) {
            return [];
          }
          return dictionaryService.getDeepgramKeyterms();
        } catch {
          return [];
        }
      },
      getWhisperPrompt: () => {
        try {
          if (!settingsRepository.get('useDictionaryForWhisper')) {
            return '';
          }
          return dictionaryService.getWhisperPrompt();
        } catch {
          return '';
        }
      },
    });

    const widgetManager = this.deps.createWidgetManager({
      getSavedPosition: () => this.readSavedWidgetPosition(),
      onPositionCommitted: (position) => {
        try {
          settingsRepository.update({
            widgetPositionX: position.x,
            widgetPositionY: position.y,
          });
        } catch (error) {
          logger.warn({ err: error }, 'Failed persisting floating widget position');
        }
      },
      onVisibilityChange: () => {
        this.trayManager?.updateMenu();
      },
    });

    insertionManager.setStatusListener((status) => {
      widgetManager.sendInsertionStatus?.(status);
    });

    let previousSpeechSessionId: string | null = null;
    let previousSpeechPurpose: 'voice_typing' | 'conversation' | 'voice_command' | null =
      null;
    speechSessionManager.setEventListeners({
      onTranscript: (segment, purpose) => {
        if (purpose === 'voice_command') {
          // Strict routing isolation: command transcripts ONLY go to VoiceCommandService.
          // Never routed to TextInsertionManager, ClipboardManager, Win32Bridge,
          // TranscriptionHistoryService, or ConversationService.
          if (segment.isFinal && segment.text.trim()) {
            const cmdResult = voiceCommandService.execute(
              `cmd-${segment.sessionId}-${segment.sequence}`,
              segment.text,
            );
            if (cmdResult.ok && cmdResult.action?.type === 'start-voice-typing') {
              void speechSessionManager
                .stopSession()
                .then(() => speechSessionManager.startSession(undefined, 'voice_typing'));
            }
          }
          return;
        }
        if (purpose === 'conversation') {
          // Strict routing isolation: conversation transcripts must never reach
          // TextInsertionManager, ClipboardManager, Win32Bridge, or voice-typing history.
          this.deps.windowManager.sendSpeechTranscript?.(segment);
          return;
        }
        const processed = segment.isFinal
          ? speechIntelligenceService.processFinalSegment(segment)
          : segment;
        widgetManager.sendSpeechTranscript?.(processed);
        if (processed.isFinal) {
          const fallbackLanguage = speechSessionManager.getStatus().language;
          const activeProvider = settingsRepository.get('speechProvider');
          if (pendingReviewGate.shouldHold(processed, activeProvider)) {
            // Hold low-confidence voice_typing segment until user applies or dismisses.
            pendingReviewGate.hold(processed, fallbackLanguage);
          } else {
            historyService.recordSegment(processed, fallbackLanguage);
            void insertionManager.handleFinalTranscript(processed);
          }
        }
      },
      onStatusChanged: (status) => {
        if (status.state === 'listening' && status.sessionId) {
          if (previousSpeechSessionId && previousSpeechSessionId !== status.sessionId) {
            pendingReviewGate.clearSession(previousSpeechSessionId);
          }
          previousSpeechSessionId = status.sessionId;
          previousSpeechPurpose = status.purpose ?? 'voice_typing';
          if (previousSpeechPurpose === 'voice_typing') {
            historyService.trackSessionLanguage(status.sessionId, status.language);
            insertionManager.beginSession(status.sessionId);
          }
        } else if (
          (status.state === 'idle' || status.state === 'error') &&
          previousSpeechSessionId
        ) {
          if (previousSpeechPurpose === 'voice_typing') {
            historyService.forgetSession(previousSpeechSessionId);
            insertionManager.endSession(previousSpeechSessionId);
          }
          previousSpeechSessionId = null;
          previousSpeechPurpose = null;
        }
        if (
          status.purpose === 'conversation' ||
          previousSpeechPurpose === 'conversation'
        ) {
          this.deps.windowManager.sendSpeechStatus?.(status);
        } else {
          widgetManager.sendSpeechStatus?.(status);
          this.deps.windowManager.sendSpeechStatus?.(status);
        }
      },
    });

    const shortcutManager = this.deps.createShortcutManager({
      onActivate: () => {
        // Capture the external foreground app BEFORE Voiceflow takes focus
        insertionManager.captureTarget();
        const shown = widgetManager.show();
        if (!shown) {
          this.deps.windowManager.focusOrCreateMainWindow();
        }
      },
    });

    const updateSettingsRepository = new UpdateSettingsRepository(db);
    const updateManager = new UpdateManager({
      currentVersion: typeof app?.getVersion === 'function' ? app.getVersion() : '0.0.0',
      isPackaged: this.deps.electronApp.isPackaged,
      settingsRepository: updateSettingsRepository,
      adapterFactory: createElectronUpdaterAdapter,
      codeSigningConfigured: false,
      prepareForInstall: async () => {
        this.deps.windowManager.setIntentionalQuit(true);
        await this.deps.cleanupManager.run();
      },
      onStateChanged: (snapshot) => {
        for (const win of BrowserWindow.getAllWindows()) {
          if (!win.isDestroyed()) {
            win.webContents.send(IPC_CHANNELS.UPDATES_STATE_EVENT, snapshot);
          }
        }
      },
    });

    this.deps.registerIpc({
      settingsRepository,
      shortcutManager,
      widgetManager,
      credentialManager,
      speechSessionManager,
      insertionManager,
      historyService,
      whisperModelManager,
      geminiCredentialManager,
      geminiProvider,
      writingService,
      dictionaryService,
      personalizationService,
      conversationService,
      voiceCommandService,
      commandDiscoveryService,
      speechIntelligenceService,
      updateManager,
      onResolveTranscriptReview: (request) => {
        const resolved = pendingReviewGate.resolve(
          request.reviewId,
          request.action,
          request.correctedText,
        );
        if (!resolved.ok) {
          return false;
        }
        historyService.recordSegment(resolved.segment, resolved.language);
        void insertionManager.handleFinalTranscript(resolved.segment);
        return true;
      },
      allowedDevOrigin,
      packagedRendererDir,
      onOpenMainWindow: () => {
        this.deps.windowManager.focusOrCreateMainWindow();
      },
      onThemeChanged: (theme: ThemeMode) => {
        widgetManager.notifyThemeChanged(theme);
      },
    });
    this.deps.cleanupManager.register('ipc-handlers', () => {
      this.deps.unregisterIpc();
    });

    const trayManager = this.deps.createTrayManager({
      isPackaged: this.deps.electronApp.isPackaged,
      isWindowVisible: () => this.deps.windowManager.isMainWindowVisible(),
      isWidgetVisible: () => widgetManager.isVisible(),
      onOpen: () => {
        this.deps.windowManager.focusOrCreateMainWindow();
      },
      onHide: () => {
        this.deps.windowManager.hideMainWindow();
      },
      onShowWidget: () => {
        widgetManager.show();
      },
      onHideWidget: () => {
        widgetManager.hide();
      },
      onQuit: () => {
        this.requestQuit();
      },
    });

    const trayReady = trayManager.initialize();
    if (trayReady) {
      this.trayManager = trayManager;
      this.deps.cleanupManager.register('tray', () => {
        trayManager.dispose();
        this.trayManager = null;
      });
    } else {
      logger.warn(
        'Continuing without system tray; close-to-tray and start-minimized are disabled for this session',
      );
    }

    this.deps.windowManager.setCallbacks({
      shouldHideOnClose: () => this.shouldHideToTray(),
      shouldHideOnMinimize: () => this.shouldHideToTray(),
      onVisibilityChange: () => {
        this.trayManager?.updateMenu();
      },
    });

    const startHidden = trayReady && this.readBooleanPreference('startMinimized');
    this.deps.windowManager.createMainWindow({ startHidden });
    this.deps.cleanupManager.register('window-manager', () => {
      this.deps.windowManager.dispose();
    });

    // Pre-create widget hidden so activation is instant without stealing startup focus
    widgetManager.create();
    this.attachDisplayBoundsListeners(widgetManager);
    this.deps.cleanupManager.register('floating-widget', () => {
      widgetManager.dispose();
    });

    const shortcutEnabled = this.readBooleanPreference('activationShortcutEnabled', true);
    const shortcutAccelerator = this.readShortcutPreference();
    const shortcutOutcome = shortcutManager.initialize({
      enabled: shortcutEnabled,
      accelerator: shortcutAccelerator,
    });
    if (!shortcutOutcome.ok) {
      logger.warn(
        { status: shortcutOutcome.status },
        'Global shortcut could not be registered on startup; app remains accessible via window and tray',
      );
    }
    this.deps.cleanupManager.register('shortcuts', () => {
      shortcutManager.dispose();
    });
    this.deps.cleanupManager.register('speech-session', () => {
      speechSessionManager.dispose();
    });
    this.deps.cleanupManager.register('whisper-runtime', () => {
      whisperProcessManager.dispose();
      whisperModelManager.dispose();
    });
    this.deps.cleanupManager.register('writing-intelligence', () => {
      writingService.dispose();
    });
    this.deps.cleanupManager.register('text-insertion', () => {
      insertionManager.dispose();
    });
    this.deps.cleanupManager.register('auto-updater', () => {
      updateManager.dispose();
    });
    // Non-blocking background initialization (skipped in dev mode)
    void updateManager.initialize();
  }

  private attachDisplayBoundsListeners(widgetManager: FloatingWidgetManager): void {
    if (!screen || typeof screen.on !== 'function') {
      return;
    }

    const handleDisplayChange = () => {
      widgetManager.ensureWithinDisplayBounds();
    };

    screen.on('display-removed', handleDisplayChange);
    screen.on('display-metrics-changed', handleDisplayChange);

    this.deps.cleanupManager.register('display-listeners', () => {
      screen.removeListener('display-removed', handleDisplayChange);
      screen.removeListener('display-metrics-changed', handleDisplayChange);
    });
  }

  private readSavedWidgetPosition(): WidgetPosition | null {
    if (!this.settingsReader) {
      return null;
    }

    try {
      const x = this.settingsReader.get('widgetPositionX');
      const y = this.settingsReader.get('widgetPositionY');
      if (typeof x === 'number' && typeof y === 'number') {
        return { x, y };
      }
      return null;
    } catch (error) {
      logger.warn({ err: error }, 'Failed reading saved widget position');
      return null;
    }
  }

  private shouldHideToTray(): boolean {
    if (!this.trayManager?.isInitialized()) {
      return false;
    }
    return this.readBooleanPreference('minimizeToTray');
  }

  private readBooleanPreference(
    key: 'minimizeToTray' | 'startMinimized' | 'activationShortcutEnabled',
    fallback = false,
  ): boolean {
    if (!this.settingsReader) {
      return fallback;
    }

    try {
      return this.settingsReader.get(key);
    } catch (error) {
      logger.warn({ err: error, key }, 'Failed reading preference; using fallback');
      return fallback;
    }
  }

  private readShortcutPreference(): string {
    if (!this.settingsReader) {
      return DEFAULT_ACTIVATION_SHORTCUT;
    }

    try {
      return this.settingsReader.get('activationShortcut');
    } catch (error) {
      logger.warn(
        { err: error },
        'Failed reading activationShortcut preference; using default',
      );
      return DEFAULT_ACTIVATION_SHORTCUT;
    }
  }

  private registerLifecycleEvents(): void {
    const { electronApp, windowManager, cleanupManager, platform } = this.deps;

    electronApp.on('second-instance', () => {
      logger.info('Second instance launch detected; focusing primary window');
      windowManager.focusOrCreateMainWindow();
    });

    electronApp.on('activate', () => {
      logger.info('Application activate event received');
      windowManager.focusOrCreateMainWindow();
    });

    electronApp.on('before-quit', () => {
      logger.info('Application shutdown initiated');
      windowManager.setIntentionalQuit(true);
      void cleanupManager.run();
    });

    electronApp.on('window-all-closed', () => {
      logger.info({ platform }, 'All application windows closed');
      if (platform !== 'darwin') {
        electronApp.quit();
      }
    });
  }
}
