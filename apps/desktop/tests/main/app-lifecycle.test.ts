import { EventEmitter } from 'node:events';
import type Database from 'better-sqlite3';
import type { Session } from 'electron';
import { describe, expect, it, vi } from 'vitest';
import {
  AppLifecycle,
  type ElectronAppLike,
} from '../../src/main/app/app-lifecycle.js';
import { CleanupManager } from '../../src/main/app/cleanup-manager.js';
import type { WindowManager } from '../../src/main/app/window-manager.js';
import type { DatabaseManager } from '../../src/main/database/database-manager.js';

function createMockElectronApp(options: {
  lock?: boolean;
  isPackaged?: boolean;
  readyError?: Error;
}) {
  const emitter = new EventEmitter();
  const readyPromise = options.readyError
    ? Promise.reject(options.readyError)
    : Promise.resolve();

  const electronApp: ElectronAppLike = {
    isPackaged: options.isPackaged ?? false,
    requestSingleInstanceLock: vi.fn(() => options.lock ?? true),
    whenReady: vi.fn(() => readyPromise),
    quit: vi.fn(),
    on: (event, listener) => emitter.on(event, listener),
  };

  return { electronApp, emitter };
}

function createMockWindowManager() {
  const manager = {
    createMainWindow: vi.fn(),
    focusOrCreateMainWindow: vi.fn(),
    dispose: vi.fn(),
  };
  return manager as unknown as WindowManager & typeof manager;
}

function createMockDatabaseManager() {
  const manager = {
    initialize: vi.fn(() => ({}) as Database.Database),
    close: vi.fn(),
  };
  return manager as unknown as DatabaseManager & typeof manager;
}

const flushPromises = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('AppLifecycle', () => {
  it('initializes CSP, database, IPC, and main window when single-instance lock is acquired', async () => {
    const { electronApp } = createMockElectronApp({ lock: true });
    const windowManager = createMockWindowManager();
    const databaseManager = createMockDatabaseManager();
    const cleanupManager = new CleanupManager();
    const applyCsp = vi.fn();
    const registerIpc = vi.fn();
    const unregisterIpc = vi.fn();

    const lifecycle = new AppLifecycle({
      electronApp,
      getDefaultSession: () => ({}) as Session,
      platform: 'win32',
      windowManager,
      databaseManager,
      cleanupManager,
      applyCsp,
      registerIpc,
      unregisterIpc,
    });

    const started = lifecycle.start();
    await flushPromises();

    expect(started).toBe(true);
    expect(applyCsp).toHaveBeenCalledTimes(1);
    expect(databaseManager.initialize).toHaveBeenCalledTimes(1);
    expect(registerIpc).toHaveBeenCalledTimes(1);
    expect(windowManager.createMainWindow).toHaveBeenCalledTimes(1);
    expect(electronApp.quit).not.toHaveBeenCalled();
  });

  it('quits immediately when another instance holds the single-instance lock', async () => {
    const { electronApp } = createMockElectronApp({ lock: false });
    const windowManager = createMockWindowManager();
    const databaseManager = createMockDatabaseManager();
    const registerIpc = vi.fn();

    const lifecycle = new AppLifecycle({
      electronApp,
      getDefaultSession: () => ({}) as Session,
      platform: 'win32',
      windowManager,
      databaseManager,
      cleanupManager: new CleanupManager(),
      applyCsp: vi.fn(),
      registerIpc,
      unregisterIpc: vi.fn(),
    });

    const started = lifecycle.start();
    await flushPromises();

    expect(started).toBe(false);
    expect(electronApp.quit).toHaveBeenCalledTimes(1);
    expect(databaseManager.initialize).not.toHaveBeenCalled();
    expect(registerIpc).not.toHaveBeenCalled();
    expect(windowManager.createMainWindow).not.toHaveBeenCalled();
  });

  it('focuses or creates the main window on second-instance and activate events', async () => {
    const { electronApp, emitter } = createMockElectronApp({ lock: true });
    const windowManager = createMockWindowManager();

    const lifecycle = new AppLifecycle({
      electronApp,
      getDefaultSession: () => ({}) as Session,
      platform: 'win32',
      windowManager,
      databaseManager: createMockDatabaseManager(),
      cleanupManager: new CleanupManager(),
      applyCsp: vi.fn(),
      registerIpc: vi.fn(),
      unregisterIpc: vi.fn(),
    });

    lifecycle.start();
    await flushPromises();

    emitter.emit('second-instance');
    emitter.emit('activate');

    expect(windowManager.focusOrCreateMainWindow).toHaveBeenCalledTimes(2);
  });

  it('runs cleanup once in LIFO order on before-quit (window -> ipc -> database)', async () => {
    const { electronApp, emitter } = createMockElectronApp({ lock: true });
    const order: string[] = [];

    const windowManager = createMockWindowManager();
    windowManager.dispose.mockImplementation(() => {
      order.push('window');
    });

    const databaseManager = createMockDatabaseManager();
    databaseManager.close.mockImplementation(() => {
      order.push('database');
    });

    const unregisterIpc = vi.fn(() => {
      order.push('ipc');
    });

    const lifecycle = new AppLifecycle({
      electronApp,
      getDefaultSession: () => ({}) as Session,
      platform: 'win32',
      windowManager,
      databaseManager,
      cleanupManager: new CleanupManager(),
      applyCsp: vi.fn(),
      registerIpc: vi.fn(),
      unregisterIpc,
    });

    lifecycle.start();
    await flushPromises();

    emitter.emit('before-quit');
    emitter.emit('before-quit');
    await flushPromises();

    expect(order).toEqual(['window', 'ipc', 'database']);
    expect(unregisterIpc).toHaveBeenCalledTimes(1);
    expect(windowManager.dispose).toHaveBeenCalledTimes(1);
    expect(databaseManager.close).toHaveBeenCalledTimes(1);
  });

  it('quits on window-all-closed on Windows', async () => {
    const { electronApp, emitter } = createMockElectronApp({ lock: true });

    const lifecycle = new AppLifecycle({
      electronApp,
      getDefaultSession: () => ({}) as Session,
      platform: 'win32',
      windowManager: createMockWindowManager(),
      databaseManager: createMockDatabaseManager(),
      cleanupManager: new CleanupManager(),
      applyCsp: vi.fn(),
      registerIpc: vi.fn(),
      unregisterIpc: vi.fn(),
    });

    lifecycle.start();
    await flushPromises();

    emitter.emit('window-all-closed');

    expect(electronApp.quit).toHaveBeenCalledTimes(1);
  });

  it('cleans up and quits gracefully when initialization fails', async () => {
    const { electronApp } = createMockElectronApp({
      lock: true,
      readyError: new Error('Startup failure'),
    });
    const cleanupManager = new CleanupManager();
    const cleanupSpy = vi.spyOn(cleanupManager, 'run');

    const lifecycle = new AppLifecycle({
      electronApp,
      getDefaultSession: () => ({}) as Session,
      platform: 'win32',
      windowManager: createMockWindowManager(),
      databaseManager: createMockDatabaseManager(),
      cleanupManager,
      applyCsp: vi.fn(),
      registerIpc: vi.fn(),
      unregisterIpc: vi.fn(),
    });

    lifecycle.start();
    await flushPromises();

    expect(cleanupSpy).toHaveBeenCalledTimes(1);
    expect(electronApp.quit).toHaveBeenCalledTimes(1);
  });
});
