import { EventEmitter } from 'node:events';
import Database from 'better-sqlite3';
import type { Session } from 'electron';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  AppLifecycle,
  type ElectronAppLike,
  type TrayManagerLike,
} from '../../src/main/app/app-lifecycle.js';
import { CleanupManager } from '../../src/main/app/cleanup-manager.js';
import type { WindowManager } from '../../src/main/app/window-manager.js';
import type { DatabaseManager } from '../../src/main/database/database-manager.js';
import { MigrationRunner } from '../../src/main/database/migration-runner.js';
import { DATABASE_MIGRATIONS } from '../../src/main/database/migrations/index.js';
import { SettingsRepository } from '../../src/main/database/repositories/settings-repository.js';

const openDbs: Database.Database[] = [];

function createMemoryDatabase(): Database.Database {
  const db = new Database(':memory:');
  new MigrationRunner(DATABASE_MIGRATIONS).run(db);
  openDbs.push(db);
  return db;
}

afterEach(() => {
  while (openDbs.length > 0) {
    const db = openDbs.pop();
    if (db && db.open) {
      db.close();
    }
  }
});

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
    hideMainWindow: vi.fn(),
    isMainWindowVisible: vi.fn(() => true),
    setCallbacks: vi.fn(),
    setIntentionalQuit: vi.fn(),
    dispose: vi.fn(),
  };
  return manager as unknown as WindowManager & typeof manager;
}

function createMockDatabaseManager(db?: Database.Database) {
  const actualDb = db ?? createMemoryDatabase();
  const manager = {
    initialize: vi.fn(() => actualDb),
    close: vi.fn(),
  };
  return manager as unknown as DatabaseManager & typeof manager;
}

function createMockTrayManager(initialized = true) {
  const tray: TrayManagerLike = {
    initialize: vi.fn(() => initialized),
    isInitialized: vi.fn(() => initialized),
    updateMenu: vi.fn(),
    dispose: vi.fn(),
  };
  return tray;
}

const flushPromises = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('AppLifecycle', () => {
  it('initializes CSP, database, IPC, tray, and main window when lock is acquired', async () => {
    const { electronApp } = createMockElectronApp({ lock: true });
    const windowManager = createMockWindowManager();
    const databaseManager = createMockDatabaseManager();
    const trayManager = createMockTrayManager(true);
    const cleanupManager = new CleanupManager();
    const applyCsp = vi.fn();
    const registerIpc = vi.fn();

    const lifecycle = new AppLifecycle({
      electronApp,
      getDefaultSession: () => ({}) as Session,
      platform: 'win32',
      windowManager,
      databaseManager,
      cleanupManager,
      createTrayManager: () => trayManager,
      applyCsp,
      registerIpc,
      unregisterIpc: vi.fn(),
    });

    const started = lifecycle.start();
    await flushPromises();

    expect(started).toBe(true);
    expect(applyCsp).toHaveBeenCalledTimes(1);
    expect(databaseManager.initialize).toHaveBeenCalledTimes(1);
    expect(registerIpc).toHaveBeenCalledTimes(1);
    expect(trayManager.initialize).toHaveBeenCalledTimes(1);
    expect(windowManager.createMainWindow).toHaveBeenCalledWith({ startHidden: false });
    expect(electronApp.quit).not.toHaveBeenCalled();
  });

  it('starts the main window hidden when startMinimized is true and tray succeeds', async () => {
    const db = createMemoryDatabase();
    new SettingsRepository(db).set('startMinimized', true);

    const { electronApp } = createMockElectronApp({ lock: true });
    const windowManager = createMockWindowManager();
    const trayManager = createMockTrayManager(true);

    const lifecycle = new AppLifecycle({
      electronApp,
      getDefaultSession: () => ({}) as Session,
      platform: 'win32',
      windowManager,
      databaseManager: createMockDatabaseManager(db),
      cleanupManager: new CleanupManager(),
      createTrayManager: () => trayManager,
      applyCsp: vi.fn(),
      registerIpc: vi.fn(),
      unregisterIpc: vi.fn(),
    });

    lifecycle.start();
    await flushPromises();

    expect(windowManager.createMainWindow).toHaveBeenCalledWith({ startHidden: true });
  });

  it('keeps the main window visible if tray initialization fails even with startMinimized', async () => {
    const db = createMemoryDatabase();
    new SettingsRepository(db).set('startMinimized', true);

    const { electronApp } = createMockElectronApp({ lock: true });
    const windowManager = createMockWindowManager();
    const trayManager = createMockTrayManager(false);

    const lifecycle = new AppLifecycle({
      electronApp,
      getDefaultSession: () => ({}) as Session,
      platform: 'win32',
      windowManager,
      databaseManager: createMockDatabaseManager(db),
      cleanupManager: new CleanupManager(),
      createTrayManager: () => trayManager,
      applyCsp: vi.fn(),
      registerIpc: vi.fn(),
      unregisterIpc: vi.fn(),
    });

    lifecycle.start();
    await flushPromises();

    expect(windowManager.createMainWindow).toHaveBeenCalledWith({ startHidden: false });
    expect(trayManager.dispose).not.toHaveBeenCalled();
  });

  it('quits immediately when another instance holds the single-instance lock', async () => {
    const { electronApp } = createMockElectronApp({ lock: false });
    const windowManager = createMockWindowManager();
    const databaseManager = createMockDatabaseManager();
    const createTrayManager = vi.fn(() => createMockTrayManager(true));

    const lifecycle = new AppLifecycle({
      electronApp,
      getDefaultSession: () => ({}) as Session,
      platform: 'win32',
      windowManager,
      databaseManager,
      cleanupManager: new CleanupManager(),
      createTrayManager,
      applyCsp: vi.fn(),
      registerIpc: vi.fn(),
      unregisterIpc: vi.fn(),
    });

    const started = lifecycle.start();
    await flushPromises();

    expect(started).toBe(false);
    expect(electronApp.quit).toHaveBeenCalledTimes(1);
    expect(databaseManager.initialize).not.toHaveBeenCalled();
    expect(createTrayManager).not.toHaveBeenCalled();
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
      createTrayManager: () => createMockTrayManager(true),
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

  it('runs cleanup once in LIFO order on before-quit (window -> tray -> ipc -> database)', async () => {
    const { electronApp, emitter } = createMockElectronApp({ lock: true });
    const order: string[] = [];

    const windowManager = createMockWindowManager();
    windowManager.dispose.mockImplementation(() => {
      order.push('window');
    });

    const trayManager = createMockTrayManager(true);
    vi.mocked(trayManager.dispose).mockImplementation(() => {
      order.push('tray');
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
      createTrayManager: () => trayManager,
      applyCsp: vi.fn(),
      registerIpc: vi.fn(),
      unregisterIpc,
    });

    lifecycle.start();
    await flushPromises();

    emitter.emit('before-quit');
    emitter.emit('before-quit');
    await flushPromises();

    expect(order).toEqual(['window', 'tray', 'ipc', 'database']);
    expect(windowManager.setIntentionalQuit).toHaveBeenCalledWith(true);
    expect(trayManager.dispose).toHaveBeenCalledTimes(1);
    expect(unregisterIpc).toHaveBeenCalledTimes(1);
    expect(windowManager.dispose).toHaveBeenCalledTimes(1);
    expect(databaseManager.close).toHaveBeenCalledTimes(1);
  });

  it('marks intentional quit when requestQuit is called', async () => {
    const { electronApp } = createMockElectronApp({ lock: true });
    const windowManager = createMockWindowManager();

    const lifecycle = new AppLifecycle({
      electronApp,
      getDefaultSession: () => ({}) as Session,
      platform: 'win32',
      windowManager,
      databaseManager: createMockDatabaseManager(),
      cleanupManager: new CleanupManager(),
      createTrayManager: () => createMockTrayManager(true),
      applyCsp: vi.fn(),
      registerIpc: vi.fn(),
      unregisterIpc: vi.fn(),
    });

    lifecycle.start();
    await flushPromises();

    lifecycle.requestQuit();

    expect(windowManager.setIntentionalQuit).toHaveBeenCalledWith(true);
    expect(electronApp.quit).toHaveBeenCalledTimes(1);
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
      createTrayManager: () => createMockTrayManager(true),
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
      createTrayManager: () => createMockTrayManager(true),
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
