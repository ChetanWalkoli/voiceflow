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
import { CleanupManager } from './cleanup-manager.js';
import { WindowManager } from './window-manager.js';

export interface ElectronAppLike {
  readonly isPackaged: boolean;
  requestSingleInstanceLock: () => boolean;
  whenReady: () => Promise<void>;
  quit: () => void;
  on: (event: string, listener: (...args: unknown[]) => void) => unknown;
}

export interface AppLifecycleDeps {
  readonly electronApp: ElectronAppLike;
  readonly getDefaultSession: () => Session;
  readonly platform: NodeJS.Platform;
  readonly windowManager: WindowManager;
  readonly cleanupManager: CleanupManager;
  readonly databaseManager: DatabaseManager;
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
    applyCsp: applyContentSecurityPolicy,
    registerIpc: registerIpcHandlers,
    unregisterIpc: unregisterIpcHandlers,
  };
}

/**
 * Orchestrates Electron application startup, single-instance locking, database
 * initialization, window activation, initialization error handling, and
 * deterministic LIFO shutdown cleanup.
 */
export class AppLifecycle {
  private readonly deps: AppLifecycleDeps;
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

  private initializeReadyState(): void {
    logger.info('Electron application ready');

    const isDev = !this.deps.electronApp.isPackaged;
    this.deps.applyCsp(this.deps.getDefaultSession(), isDev);

    const db = this.deps.databaseManager.initialize();
    this.deps.cleanupManager.register('database', () => {
      this.deps.databaseManager.close();
    });

    const settingsRepository = new SettingsRepository(db);
    this.deps.registerIpc({ settingsRepository });
    this.deps.cleanupManager.register('ipc-handlers', () => {
      this.deps.unregisterIpc();
    });

    this.deps.windowManager.createMainWindow();
    this.deps.cleanupManager.register('window-manager', () => {
      this.deps.windowManager.dispose();
    });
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
