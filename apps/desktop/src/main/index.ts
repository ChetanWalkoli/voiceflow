import { app, BrowserWindow, session } from 'electron';
import { registerIpcHandlers, unregisterIpcHandlers } from './ipc/register-handlers.js';
import { applyContentSecurityPolicy } from './security/web-security.js';
import { logger } from './services/logger.js';
import { createMainWindow } from './app/window-manager.js';

const isSingleInstance = app.requestSingleInstanceLock();

if (!isSingleInstance) {
  logger.info('Another instance of Voiceflow AI is already running; exiting.');
  app.quit();
} else {
  let mainWindow: BrowserWindow | null = null;

  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) {
        mainWindow.restore();
      }
      mainWindow.focus();
    }
  });

  app
    .whenReady()
    .then(() => {
      const isDev = !app.isPackaged;
      applyContentSecurityPolicy(session.defaultSession, isDev);
      registerIpcHandlers();

      mainWindow = createMainWindow();
      mainWindow.on('closed', () => {
        mainWindow = null;
      });

      app.on('activate', () => {
        if (BrowserWindow.getAllWindows().length === 0) {
          mainWindow = createMainWindow();
        }
      });
    })
    .catch((error: unknown) => {
      logger.error({ err: error }, 'Failed to initialize Voiceflow AI');
      app.quit();
    });

  app.on('before-quit', () => {
    unregisterIpcHandlers();
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
      app.quit();
    }
  });
}
