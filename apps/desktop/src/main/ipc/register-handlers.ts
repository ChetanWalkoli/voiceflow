import { ipcMain } from 'electron';
import { IPC_CHANNELS } from '@voiceflow/shared-types';
import { logger } from '../services/logger.js';
import { getAppInfo, getAppStatus, handlePing } from './app-handlers.js';

export function registerIpcHandlers(): void {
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

  logger.info('Allowlisted IPC handlers registered');
}

export function unregisterIpcHandlers(): void {
  ipcMain.removeHandler(IPC_CHANNELS.APP_GET_INFO);
  ipcMain.removeHandler(IPC_CHANNELS.APP_GET_STATUS);
  ipcMain.removeHandler(IPC_CHANNELS.APP_PING);
}
