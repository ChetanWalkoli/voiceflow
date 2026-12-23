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
      emitter.emit('show');
    }),
    hide: vi.fn(() => {
      state.visible = false;
      emitter.emit('hide');
    }),
    restore: vi.fn(() => {
      state.minimized = false;
    }),
    focus: vi.fn(),
    minimize: vi.fn(() => {
      state.minimized = true;
      emitter.emit('minimize');
    }),
    maximize: vi.fn(() => {
      state.maximized = true;
    }),
    unmaximize: vi.fn(() => {
      state.maximized = false;
    }),
    close: vi.fn(() => {
      let prevented = false;
      const event = {
        preventDefault: () => {
          prevented = true;
        },
      };
      emitter.emit('close', event);
      if (!prevented) {
        state.destroyed = true;
        emitter.emit('closed');
      }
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
    emitter,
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

  it('hides to tray on close when minimizeToTray is enabled and bypasses on intentional quit', () => {
    const created = createMockBrowserWindow({ visible: true });
    let hideOnClose = true;
    const onVisibilityChange = vi.fn();

    const manager = new WindowManager({
      createBrowserWindow: () => created.window,
      getPreloadPath: () => '/preload/index.cjs',
      getRendererFilePath: () => '/renderer/index.html',
      getDevServerUrl: () => undefined,
    });

    manager.setCallbacks({
      shouldHideOnClose: () => hideOnClose,
      onVisibilityChange,
    });

    manager.createMainWindow();
    manager.closeMainWindow();

    expect(created.mocks.hide).toHaveBeenCalledTimes(1);
    expect(manager.hasMainWindow()).toBe(true);
    expect(manager.isMainWindowVisible()).toBe(false);
    expect(onVisibilityChange).toHaveBeenCalledWith(false);

    // Explicit quit bypasses close-to-tray
    manager.setIntentionalQuit(true);
    manager.closeMainWindow();
    expect(manager.hasMainWindow()).toBe(false);

    hideOnClose = false;
  });

  it('hides to tray on minimize only when preference is enabled', () => {
    const created = createMockBrowserWindow({ visible: true });
    let hideOnMinimize = false;

    const manager = new WindowManager({
      createBrowserWindow: () => created.window,
      getPreloadPath: () => '/preload/index.cjs',
      getRendererFilePath: () => '/renderer/index.html',
      getDevServerUrl: () => undefined,
    });

    manager.setCallbacks({ shouldHideOnMinimize: () => hideOnMinimize });
    manager.createMainWindow();

    manager.minimizeMainWindow();
    expect(created.mocks.hide).not.toHaveBeenCalled();

    hideOnMinimize = true;
    manager.minimizeMainWindow();
    expect(created.mocks.hide).toHaveBeenCalledTimes(1);
  });

  it('keeps the window hidden on ready-to-show when startHidden is true', () => {
    const created = createMockBrowserWindow({ visible: false });
    const manager = new WindowManager({
      createBrowserWindow: () => created.window,
      getPreloadPath: () => '/preload/index.cjs',
      getRendererFilePath: () => '/renderer/index.html',
      getDevServerUrl: () => undefined,
    });

    manager.createMainWindow({ startHidden: true });
    created.emitter.emit('ready-to-show');

    expect(created.mocks.show).not.toHaveBeenCalled();
    expect(manager.isMainWindowVisible()).toBe(false);
  });

  it('supports maximize/restore and dispose state operations', () => {
    const created = createMockBrowserWindow();
    const manager = new WindowManager({
      createBrowserWindow: () => created.window,
      getPreloadPath: () => '/preload/index.cjs',
      getRendererFilePath: () => '/renderer/index.html',
      getDevServerUrl: () => undefined,
    });

    manager.createMainWindow();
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
