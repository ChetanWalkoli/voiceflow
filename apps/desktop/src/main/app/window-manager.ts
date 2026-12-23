import { join } from 'node:path';
import { BrowserWindow, type BrowserWindowConstructorOptions } from 'electron';
import { APP_CONFIG } from '@voiceflow/config/constants';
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

export interface WindowManagerDeps {
  readonly createBrowserWindow: (
    options: BrowserWindowConstructorOptions,
  ) => BrowserWindow;
  readonly getPreloadPath: () => string;
  readonly getRendererFilePath: () => string;
  readonly getDevServerUrl: () => string | undefined;
}

const defaultDeps: WindowManagerDeps = {
  createBrowserWindow: (options) => new BrowserWindow(options),
  getPreloadPath: () => join(__dirname, '../preload/index.cjs'),
  getRendererFilePath: () => join(__dirname, '../renderer/index.html'),
  getDevServerUrl: () => process.env.ELECTRON_RENDERER_URL,
};

/**
 * Centralizes creation, focus, state transitions, load-failure handling, and
 * teardown for the primary desktop window. Prevents duplicate main windows.
 */
export class WindowManager {
  private mainWindow: BrowserWindow | null = null;
  private readonly deps: WindowManagerDeps;

  constructor(deps: Partial<WindowManagerDeps> = {}) {
    this.deps = { ...defaultDeps, ...deps };
  }

  hasMainWindow(): boolean {
    return this.mainWindow !== null && !this.mainWindow.isDestroyed();
  }

  getMainWindow(): BrowserWindow | null {
    return this.hasMainWindow() ? this.mainWindow : null;
  }

  createMainWindow(): BrowserWindow {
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
      if (!window.isDestroyed()) {
        window.show();
        logger.info('Main window ready and displayed');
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
      logger.info('Main window closed');
    });

    this.loadRenderer(window, devServerUrl);
    logger.info('Main window created');
    return window;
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
