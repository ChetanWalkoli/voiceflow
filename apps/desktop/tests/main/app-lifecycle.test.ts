import { EventEmitter } from 'node:events';
import type { Session } from 'electron';
import { describe, expect, it, vi } from 'vitest';
import {
  AppLifecycle,
  type ElectronAppLike,
} from '../../src/main/app/app-lifecycle.js';
import { CleanupManager } from '../../src/main/app/cleanup-manager.js';
import type { WindowManager } from '../../src/main/app/window-manager.js';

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

const flushPromises = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('AppLifecycle', () => {
  it('initializes CSP, IPC, and main window when single-instance lock is acquired', async () => {
    const { electronApp } = createMockElectronApp({ lock: true });
    const windowManager = createMockWindowManager();
    const cleanupManager = new CleanupManager();
    const applyCsp = vi.fn();
    const registerIpc = vi.fn();
    const unregisterIpc = vi.fn();

    const lifecycle = new AppLifecycle({
      electronApp,
      getDefaultSession: () => ({}) as Session,
      platform: 'win32',
      windowManager,
      cleanupManager,
      applyCsp,
      registerIpc,
      unregisterIpc,
    });

    const started = lifecycle.start();
    await flushPromises();

    expect(started).toBe(true);
    expect(applyCsp).toHaveBeenCalledTimes(1);
    expect(registerIpc).toHaveBeenCalledTimes(1);
    expect(windowManager.createMainWindow).toHaveBeenCalledTimes(1);
    expect(electronApp.quit).not.toHaveBeenCalled();
  });

  it('quits immediately when another instance holds the single-instance lock', async () => {
    const { electronApp } = createMockElectronApp({ lock: false });
    const windowManager = createMockWindowManager();
    const registerIpc = vi.fn();

    const lifecycle = new AppLifecycle({
      electronApp,
      getDefaultSession: () => ({}) as Session,
      platform: 'win32',
      windowManager,
      cleanupManager: new CleanupManager(),
      applyCsp: vi.fn(),
      registerIpc,
      unregisterIpc: vi.fn(),
    });

    const started = lifecycle.start();
    await flushPromises();

    expect(started).toBe(false);
    expect(electronApp.quit).toHaveBeenCalledTimes(1);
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

  it('runs cleanup once on before-quit even if emitted multiple times', async () => {
    const { electronApp, emitter } = createMockElectronApp({ lock: true });
    const windowManager = createMockWindowManager();
    const unregisterIpc = vi.fn();

    const lifecycle = new AppLifecycle({
      electronApp,
      getDefaultSession: () => ({}) as Session,
      platform: 'win32',
      windowManager,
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

    expect(unregisterIpc).toHaveBeenCalledTimes(1);
    expect(windowManager.dispose).toHaveBeenCalledTimes(1);
  });

  it('quits on window-all-closed on Windows', async () => {
    const { electronApp, emitter } = createMockElectronApp({ lock: true });

    const lifecycle = new AppLifecycle({
      electronApp,
      getDefaultSession: () => ({}) as Session,
      platform: 'win32',
      windowManager: createMockWindowManager(),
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
