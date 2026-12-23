import { EventEmitter } from 'node:events';
import type { BrowserWindow } from 'electron';
import { describe, expect, it, vi } from 'vitest';
import { WindowManager } from '../../src/main/app/window-manager.js';

interface MockWindowState {
  destroyed: boolean;
  minimized: boolean;
  visible: boolean;
  maximized: boolean;
}

function createMockBrowserWindow(initial: Partial<MockWindowState> = {}) {
  const emitter = new EventEmitter();
  const webContents = Object.assign(new EventEmitter(), {
    setWindowOpenHandler: vi.fn(),
  });

  const state: MockWindowState = {
    destroyed: false,
    minimized: false,
    visible: true,
    maximized: false,
    ...initial,
  };

  const mockWindow = Object.assign(emitter, {
    webContents,
    isDestroyed: vi.fn(() => state.destroyed),
    isMinimized: vi.fn(() => state.minimized),
    isVisible: vi.fn(() => state.visible),
    isMaximized: vi.fn(() => state.maximized),
    show: vi.fn(() => {
      state.visible = true;
    }),
    restore: vi.fn(() => {
      state.minimized = false;
    }),
    focus: vi.fn(),
    minimize: vi.fn(() => {
      state.minimized = true;
    }),
    maximize: vi.fn(() => {
      state.maximized = true;
    }),
    unmaximize: vi.fn(() => {
      state.maximized = false;
    }),
    close: vi.fn(() => {
      state.destroyed = true;
      emitter.emit('closed');
    }),
    destroy: vi.fn(() => {
      state.destroyed = true;
      emitter.emit('closed');
    }),
    loadURL: vi.fn().mockResolvedValue(undefined),
    loadFile: vi.fn().mockResolvedValue(undefined),
  });

  return {
    window: mockWindow as unknown as BrowserWindow,
    mocks: mockWindow,
    state,
  };
}

describe('WindowManager', () => {
  it('creates a main window and loads the production renderer file', () => {
    const created = createMockBrowserWindow({ visible: false });
    const createBrowserWindow = vi.fn(() => created.window);

    const manager = new WindowManager({
      createBrowserWindow,
      getPreloadPath: () => '/preload/index.cjs',
      getRendererFilePath: () => '/renderer/index.html',
      getDevServerUrl: () => undefined,
    });

    const result = manager.createMainWindow();

    expect(result).toBe(created.window);
    expect(createBrowserWindow).toHaveBeenCalledTimes(1);
    expect(created.mocks.loadFile).toHaveBeenCalledWith('/renderer/index.html');
    expect(manager.hasMainWindow()).toBe(true);
  });

  it('prevents duplicate main windows and focuses the existing instance', () => {
    const created = createMockBrowserWindow({ minimized: true, visible: false });
    const createBrowserWindow = vi.fn(() => created.window);

    const manager = new WindowManager({
      createBrowserWindow,
      getPreloadPath: () => '/preload/index.cjs',
      getRendererFilePath: () => '/renderer/index.html',
      getDevServerUrl: () => undefined,
    });

    const first = manager.createMainWindow();
    const second = manager.createMainWindow();

    expect(first).toBe(second);
    expect(createBrowserWindow).toHaveBeenCalledTimes(1);
    expect(created.mocks.restore).toHaveBeenCalledTimes(1);
    expect(created.mocks.show).toHaveBeenCalledTimes(1);
    expect(created.mocks.focus).toHaveBeenCalledTimes(1);
  });

  it('clears the window reference when the main window closes', () => {
    const created = createMockBrowserWindow();
    const manager = new WindowManager({
      createBrowserWindow: () => created.window,
      getPreloadPath: () => '/preload/index.cjs',
      getRendererFilePath: () => '/renderer/index.html',
      getDevServerUrl: () => undefined,
    });

    manager.createMainWindow();
    expect(manager.hasMainWindow()).toBe(true);

    manager.closeMainWindow();
    expect(manager.hasMainWindow()).toBe(false);
    expect(manager.getMainWindow()).toBeNull();
  });

  it('supports minimize, maximize/restore, and dispose state operations', () => {
    const created = createMockBrowserWindow();
    const manager = new WindowManager({
      createBrowserWindow: () => created.window,
      getPreloadPath: () => '/preload/index.cjs',
      getRendererFilePath: () => '/renderer/index.html',
      getDevServerUrl: () => undefined,
    });

    manager.createMainWindow();
    manager.minimizeMainWindow();
    expect(created.mocks.minimize).toHaveBeenCalledTimes(1);

    manager.maximizeOrRestoreMainWindow();
    expect(created.mocks.maximize).toHaveBeenCalledTimes(1);

    manager.maximizeOrRestoreMainWindow();
    expect(created.mocks.unmaximize).toHaveBeenCalledTimes(1);

    manager.dispose();
    expect(created.mocks.destroy).toHaveBeenCalledTimes(1);
    expect(manager.hasMainWindow()).toBe(false);
  });

  it('creates a new window on focusOrCreateMainWindow when none exists', () => {
    const created = createMockBrowserWindow();
    const createBrowserWindow = vi.fn(() => created.window);
    const manager = new WindowManager({
      createBrowserWindow,
      getPreloadPath: () => '/preload/index.cjs',
      getRendererFilePath: () => '/renderer/index.html',
      getDevServerUrl: () => undefined,
    });

    const result = manager.focusOrCreateMainWindow();

    expect(result).toBe(created.window);
    expect(createBrowserWindow).toHaveBeenCalledTimes(1);
  });
});
