import { join } from 'node:path';
import { BrowserWindow, type BrowserWindowConstructorOptions } from 'electron';
import { APP_CONFIG } from '@voiceflow/config/constants';
import {
  IPC_CHANNELS,
  type ConversationStreamEvent,
  type SpeechSessionStatus,
  type TranscriptSegment,
  type VoiceCommandExecutionResult,
  type WhisperDownloadProgress,
} from '@voiceflow/shared-types';
import { attachNavigationGuards } from '../security/web-security.js';
import { logger } from '../services/logger.js';

export function buildMainWindowOptions(
  preloadPath: string,
): BrowserWindowConstructorOptions {
  return {
    title: APP_CONFIG.name,
    width: APP_CONFIG.defaultWindow.width,
    height: APP_CONFIG.defaultWindow.height,
    minWidth: APP_CONFIG.defaultWindow.minWidth,
    minHeight: APP_CONFIG.defaultWindow.minHeight,
    show: false,
    autoHideMenuBar: true,
    webPreferences: {
      preload: preloadPath,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      allowRunningInsecureContent: false,
      spellcheck: true,
    },
  };
}

export interface CreateMainWindowOptions {
  readonly startHidden?: boolean;
}

export interface WindowManagerDeps {
  readonly createBrowserWindow: (
    options: BrowserWindowConstructorOptions,
  ) => BrowserWindow;
  readonly getPreloadPath: () => string;
  readonly getRendererFilePath: () => string;
  readonly getDevServerUrl: () => string | undefined;
}

export interface WindowManagerCallbacks {
  readonly shouldHideOnClose?: () => boolean;
  readonly shouldHideOnMinimize?: () => boolean;
  readonly onVisibilityChange?: (isVisible: boolean) => void;
}

const defaultDeps: WindowManagerDeps = {
  createBrowserWindow: (options) => new BrowserWindow(options),
  getPreloadPath: () => join(__dirname, '../preload/index.cjs'),
  getRendererFilePath: () => join(__dirname, '../renderer/index.html'),
  getDevServerUrl: () => process.env.ELECTRON_RENDERER_URL,
};

/**
 * Centralizes creation, focus, visibility, close-to-tray interception, load-failure
 * handling, and teardown for the primary desktop window. Prevents duplicate windows.
 */
export class WindowManager {
  private mainWindow: BrowserWindow | null = null;
  private intentionalQuit = false;
  private callbacks: WindowManagerCallbacks = {};
  private readonly deps: WindowManagerDeps;

  constructor(deps: Partial<WindowManagerDeps> = {}) {
    this.deps = { ...defaultDeps, ...deps };
  }

  setCallbacks(callbacks: WindowManagerCallbacks): void {
    this.callbacks = callbacks;
  }

  setIntentionalQuit(value: boolean): void {
    this.intentionalQuit = value;
  }

  isIntentionalQuit(): boolean {
    return this.intentionalQuit;
  }

  hasMainWindow(): boolean {
    return this.mainWindow !== null && !this.mainWindow.isDestroyed();
  }

  isMainWindowVisible(): boolean {
    const window = this.getMainWindow();
    return window !== null && window.isVisible();
  }

  getMainWindow(): BrowserWindow | null {
    return this.hasMainWindow() ? this.mainWindow : null;
  }

  createMainWindow(options: CreateMainWindowOptions = {}): BrowserWindow {
    if (this.hasMainWindow() && this.mainWindow) {
      logger.debug('Main window already exists; focusing existing instance');
      this.revealAndFocus(this.mainWindow);
      return this.mainWindow;
    }

    const preloadPath = this.deps.getPreloadPath();
    const devServerUrl = this.deps.getDevServerUrl();
    const window = this.deps.createBrowserWindow(buildMainWindowOptions(preloadPath));

    this.mainWindow = window;
    attachNavigationGuards(window, devServerUrl ? new URL(devServerUrl).origin : null);

    window.once('ready-to-show', () => {
      if (window.isDestroyed()) {
        return;
      }

      if (options.startHidden) {
        logger.info('Main window ready (started hidden in tray)');
        this.callbacks.onVisibilityChange?.(false);
        return;
      }

      window.show();
      logger.info('Main window ready and displayed');
    });

    window.on('show', () => {
      this.callbacks.onVisibilityChange?.(true);
    });

    window.on('hide', () => {
      this.callbacks.onVisibilityChange?.(false);
    });

    window.on('minimize', () => {
      if (
        !this.intentionalQuit &&
        !window.isDestroyed() &&
        this.callbacks.shouldHideOnMinimize?.()
      ) {
        window.hide();
        logger.info('Main window minimized to tray');
      }
    });

    window.on('close', (event) => {
      if (
        !this.intentionalQuit &&
        !window.isDestroyed() &&
        this.callbacks.shouldHideOnClose?.()
      ) {
        event.preventDefault();
        window.hide();
        logger.info('Main window hidden to tray on close');
      }
    });

    window.webContents.on('did-finish-load', () => {
      logger.info('Main window loaded');
    });

    window.webContents.on(
      'did-fail-load',
      (_event, errorCode, errorDescription, validatedURL) => {
        logger.error(
          { errorCode, errorDescription, url: validatedURL },
          'Main window renderer failed to load',
        );
      },
    );

    window.webContents.on('render-process-gone', (_event, details) => {
      logger.error(
        { reason: details.reason, exitCode: details.exitCode },
        'Main window renderer process exited unexpectedly',
      );
    });

    window.on('closed', () => {
      if (this.mainWindow === window) {
        this.mainWindow = null;
      }
      this.callbacks.onVisibilityChange?.(false);
      logger.info('Main window closed');
    });

    this.loadRenderer(window, devServerUrl);
    logger.info('Main window created');
    return window;
  }

  hideMainWindow(): void {
    const window = this.getMainWindow();
    if (window && window.isVisible()) {
      window.hide();
      logger.info('Main window hidden');
    }
  }

  focusOrCreateMainWindow(): BrowserWindow {
    const existing = this.getMainWindow();
    if (existing) {
      this.revealAndFocus(existing);
      return existing;
    }

    return this.createMainWindow();
  }

  minimizeMainWindow(): void {
    const window = this.getMainWindow();
    if (window) {
      window.minimize();
    }
  }

  maximizeOrRestoreMainWindow(): void {
    const window = this.getMainWindow();
    if (!window) {
      return;
    }

    if (window.isMaximized()) {
      window.unmaximize();
    } else {
      window.maximize();
    }
  }

  closeMainWindow(): void {
    const window = this.getMainWindow();
    if (window) {
      window.close();
    }
  }

  notifyHistoryUpdated(): void {
    const window = this.getMainWindow();
    if (window && !window.webContents.isDestroyed()) {
      window.webContents.send(IPC_CHANNELS.HISTORY_UPDATED_EVENT);
    }
  }

  notifyWhisperProgress(progress: WhisperDownloadProgress): void {
    const window = this.getMainWindow();
    if (window && !window.webContents.isDestroyed()) {
      window.webContents.send(IPC_CHANNELS.WHISPER_DOWNLOAD_PROGRESS_EVENT, progress);
    }
  }

  notifyConversationStream(event: ConversationStreamEvent): void {
    const window = this.getMainWindow();
    if (window && !window.webContents.isDestroyed()) {
      window.webContents.send(IPC_CHANNELS.CONVERSATION_STREAM_EVENT, event);
    }
  }

  notifyCommandResult(result: VoiceCommandExecutionResult): void {
    const window = this.getMainWindow();
    if (window && !window.webContents.isDestroyed()) {
      window.webContents.send(IPC_CHANNELS.COMMANDS_RESULT_EVENT, result);
    }
  }

  sendSpeechTranscript(segment: TranscriptSegment): void {
    const window = this.getMainWindow();
    if (window && !window.webContents.isDestroyed()) {
      window.webContents.send(IPC_CHANNELS.SPEECH_TRANSCRIPT_EVENT, segment);
    }
  }

  sendSpeechStatus(status: SpeechSessionStatus): void {
    const window = this.getMainWindow();
    if (window && !window.webContents.isDestroyed()) {
      window.webContents.send(IPC_CHANNELS.SPEECH_STATUS_EVENT, status);
    }
  }

  dispose(): void {
    const window = this.getMainWindow();
    this.mainWindow = null;

    if (window && !window.isDestroyed()) {
      window.destroy();
      logger.info('Main window destroyed during shutdown');
    }
  }

  private revealAndFocus(window: BrowserWindow): void {
    if (window.isMinimized()) {
      window.restore();
    }

    if (!window.isVisible()) {
      window.show();
    }

    window.focus();
  }

  private loadRenderer(window: BrowserWindow, devServerUrl: string | undefined): void {
    const loadPromise = devServerUrl
      ? window.loadURL(devServerUrl)
      : window.loadFile(this.deps.getRendererFilePath());

    void loadPromise.catch((error: unknown) => {
      logger.error({ err: error }, 'Failed to load main window renderer');
    });
  }
}

export function createMainWindow(): BrowserWindow {
  return new WindowManager().createMainWindow();
}
