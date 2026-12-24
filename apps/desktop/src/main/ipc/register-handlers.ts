import { ipcMain } from 'electron';
import { IPC_CHANNELS, type ThemeMode } from '@voiceflow/shared-types';
import type { SettingsRepository } from '../database/repositories/settings-repository.js';
import type { ShortcutManager } from '../shortcuts/shortcut-manager.js';
import type { FloatingWidgetManager } from '../windows/floating-widget-manager.js';
import { logger } from '../services/logger.js';
import { getAppInfo, getAppStatus, handlePing } from './app-handlers.js';
import { createSettingsIpcHandlers } from './settings-handlers.js';
import { createShortcutsIpcHandlers } from './shortcuts-handlers.js';
import { createWidgetIpcHandlers } from './widget-handlers.js';

let handlersRegistered = false;

export interface RegisterIpcOptions {
  readonly settingsRepository?: SettingsRepository;
  readonly shortcutManager?: ShortcutManager;
  readonly widgetManager?: FloatingWidgetManager;
  readonly onOpenMainWindow?: () => void;
  readonly onThemeChanged?: (theme: ThemeMode) => void;
}

export function registerIpcHandlers(options: RegisterIpcOptions = {}): void {
  if (handlersRegistered) {
    logger.debug('IPC handlers already registered; skipping duplicate registration');
    return;
  }

  ipcMain.handle(IPC_CHANNELS.APP_GET_INFO, () => {
    return getAppInfo();
  });

  ipcMain.handle(IPC_CHANNELS.APP_GET_STATUS, () => {
    return getAppStatus();
  });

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

    ipcMain.handle(IPC_CHANNELS.WIDGET_GET_STATUS, () => {
      return widgetHandlers.getStatus();
    });

    ipcMain.handle(IPC_CHANNELS.WIDGET_HIDE, () => {
      widgetHandlers.hide();
    });

    ipcMain.handle(IPC_CHANNELS.WIDGET_OPEN_MAIN, () => {
      widgetHandlers.openMain();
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
  handlersRegistered = false;
}
