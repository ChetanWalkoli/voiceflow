import { app, session, type Session } from 'electron';
import { DatabaseManager } from '../database/database-manager.js';
import { SettingsRepository } from '../database/repositories/settings-repository.js';
import {
  registerIpcHandlers,
  unregisterIpcHandlers,
  type RegisterIpcOptions,
} from '../ipc/register-handlers.js';
import { applyContentSecurityPolicy } from '../security/web-security.js';
import { logger } from '../services/logger.js';
import { TrayManager } from '../tray/tray-manager.js';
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
  get: <K extends 'minimizeToTray' | 'startMinimized'>(key: K) => boolean;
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
    readonly onOpen: () => void;
    readonly onHide: () => void;
    readonly onQuit: () => void;
  }) => TrayManagerLike;
  readonly applyCsp: (targetSession: Session, isDev: boolean) => void;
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
    applyCsp: applyContentSecurityPolicy,
    registerIpc: registerIpcHandlers,
    unregisterIpc: unregisterIpcHandlers,
  };
}

/**
 * Orchestrates Electron application startup, single-instance locking, database
 * initialization, system tray lifecycle, window activation, explicit quit, and
 * deterministic LIFO shutdown cleanup.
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
    this.deps.applyCsp(this.deps.getDefaultSession(), isDev);

    const db = this.deps.databaseManager.initialize();
    this.deps.cleanupManager.register('database', () => {
      this.deps.databaseManager.close();
    });

    const settingsRepository = new SettingsRepository(db);
    this.settingsReader = settingsRepository;

    this.deps.registerIpc({ settingsRepository });
    this.deps.cleanupManager.register('ipc-handlers', () => {
      this.deps.unregisterIpc();
    });

    const trayManager = this.deps.createTrayManager({
      isPackaged: this.deps.electronApp.isPackaged,
      isWindowVisible: () => this.deps.windowManager.isMainWindowVisible(),
      onOpen: () => {
        this.deps.windowManager.focusOrCreateMainWindow();
      },
      onHide: () => {
        this.deps.windowManager.hideMainWindow();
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

    const startHidden = trayReady && this.readPreference('startMinimized');
    this.deps.windowManager.createMainWindow({ startHidden });
    this.deps.cleanupManager.register('window-manager', () => {
      this.deps.windowManager.dispose();
    });
  }

  private shouldHideToTray(): boolean {
    if (!this.trayManager?.isInitialized()) {
      return false;
    }
    return this.readPreference('minimizeToTray');
  }

  private readPreference(key: 'minimizeToTray' | 'startMinimized'): boolean {
    if (!this.settingsReader) {
      return false;
    }

    try {
      return this.settingsReader.get(key);
    } catch (error) {
      logger.warn({ err: error, key }, 'Failed reading preference; defaulting to false');
      return false;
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
