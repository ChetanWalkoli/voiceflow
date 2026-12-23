import { ipcMain } from 'electron';
import { IPC_CHANNELS } from '@voiceflow/shared-types';
import type { SettingsRepository } from '../database/repositories/settings-repository.js';
import { logger } from '../services/logger.js';
import { getAppInfo, getAppStatus, handlePing } from './app-handlers.js';
import { createSettingsIpcHandlers } from './settings-handlers.js';

let handlersRegistered = false;

export interface RegisterIpcOptions {
  readonly settingsRepository?: SettingsRepository;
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
        return settingsHandlers.update(request);
      } catch (error) {
        logger.warn({ err: error }, 'Invalid settings:update IPC payload rejected');
        throw new Error('Invalid settings update payload', { cause: error });
      }
    });

    ipcMain.handle(IPC_CHANNELS.SETTINGS_RESET, () => {
      try {
        return settingsHandlers.reset();
      } catch (error) {
        logger.error({ err: error }, 'Failed to reset settings via IPC');
        throw new Error('Failed to reset application settings', { cause: error });
      }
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
  handlersRegistered = false;
}
