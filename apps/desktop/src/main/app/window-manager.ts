import { join } from 'node:path';
import { BrowserWindow, type BrowserWindowConstructorOptions } from 'electron';
import { APP_CONFIG } from '@voiceflow/config/constants';
import { attachNavigationGuards } from '../security/web-security.js';
import { logger } from '../services/logger.js';

export function buildMainWindowOptions(preloadPath: string): BrowserWindowConstructorOptions {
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

export function createMainWindow(): BrowserWindow {
  const preloadPath = join(__dirname, '../preload/index.cjs');
  const devServerUrl = process.env.ELECTRON_RENDERER_URL;
  const mainWindow = new BrowserWindow(buildMainWindowOptions(preloadPath));

  attachNavigationGuards(mainWindow, devServerUrl ? new URL(devServerUrl).origin : null);

  mainWindow.once('ready-to-show', () => {
    mainWindow.show();
    logger.info('Main window ready and displayed');
  });

  if (devServerUrl) {
    void mainWindow.loadURL(devServerUrl);
  } else {
    void mainWindow.loadFile(join(__dirname, '../renderer/index.html'));
  }

  return mainWindow;
}
