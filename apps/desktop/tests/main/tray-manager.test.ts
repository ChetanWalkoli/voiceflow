import { EventEmitter } from 'node:events';
import type { Menu, MenuItemConstructorOptions, NativeImage } from 'electron';
import { describe, expect, it, vi } from 'vitest';
import { TrayManager, type TrayLike } from '../../src/main/tray/tray-manager.js';
import { TRAY_TOOLTIP } from '../../src/main/tray/tray-config.js';

function createMockTray() {
  const emitter = new EventEmitter();
  let destroyed = false;
  const mockTray: TrayLike = {
    setToolTip: vi.fn(),
    setContextMenu: vi.fn(),
    on: (event, listener) => emitter.on(event, listener),
    removeAllListeners: vi.fn(() => emitter.removeAllListeners()),
    destroy: vi.fn(() => {
      destroyed = true;
    }),
    isDestroyed: vi.fn(() => destroyed),
  };

  return { mockTray, emitter };
}

function createMockIcon(empty = false): NativeImage {
  return {
    isEmpty: vi.fn(() => empty),
  } as unknown as NativeImage;
}

describe('TrayManager', () => {
  it('initializes tray icon, tooltip, context menu, and handles left-click', () => {
    const { mockTray, emitter } = createMockTray();
    const onOpen = vi.fn();
    const onHide = vi.fn();
    const onQuit = vi.fn();
    let lastTemplate: MenuItemConstructorOptions[] = [];

    const manager = new TrayManager({
      isPackaged: false,
      isWindowVisible: () => true,
      onOpen,
      onHide,
      onQuit,
      resolveIconPath: () => '/mock/tray-icon.png',
      loadIcon: () => createMockIcon(false),
      createTray: () => mockTray,
      buildMenu: (template) => {
        lastTemplate = template;
        return {} as Menu;
      },
    });

    expect(manager.initialize()).toBe(true);
    expect(manager.isInitialized()).toBe(true);
    expect(mockTray.setToolTip).toHaveBeenCalledWith(TRAY_TOOLTIP);
    expect(mockTray.setContextMenu).toHaveBeenCalledTimes(1);

    expect(lastTemplate.map((item) => item.label ?? item.type)).toEqual([
      'Open Voiceflow AI',
      'Hide Voiceflow AI',
      'separator',
      'Quit Voiceflow AI',
    ]);

    emitter.emit('click');
    expect(onOpen).toHaveBeenCalledTimes(1);

    manager.dispose();
    expect(mockTray.removeAllListeners).toHaveBeenCalledTimes(1);
    expect(mockTray.destroy).toHaveBeenCalledTimes(1);
    expect(manager.isInitialized()).toBe(false);
  });

  it('switches Hide/Show menu label based on window visibility and invokes actions', () => {
    const { mockTray } = createMockTray();
    const onOpen = vi.fn();
    const onHide = vi.fn();
    const onQuit = vi.fn();
    let visible = false;
    let lastTemplate: MenuItemConstructorOptions[] = [];

    const manager = new TrayManager({
      isPackaged: false,
      isWindowVisible: () => visible,
      onOpen,
      onHide,
      onQuit,
      resolveIconPath: () => '/mock/tray-icon.png',
      loadIcon: () => createMockIcon(false),
      createTray: () => mockTray,
      buildMenu: (template) => {
        lastTemplate = template;
        return {} as Menu;
      },
    });

    manager.initialize();
    expect(lastTemplate[1]?.label).toBe('Show Voiceflow AI');

    const showClick = lastTemplate[1]?.click as () => void;
    showClick();
    expect(onOpen).toHaveBeenCalledTimes(1);

    visible = true;
    manager.updateMenu();
    expect(lastTemplate[1]?.label).toBe('Hide Voiceflow AI');

    const hideClick = lastTemplate[1]?.click as () => void;
    hideClick();
    expect(onHide).toHaveBeenCalledTimes(1);

    const quitClick = lastTemplate[3]?.click as () => void;
    quitClick();
    expect(onQuit).toHaveBeenCalledTimes(1);
  });

  it('returns false gracefully when icon is empty or creation throws', () => {
    const emptyIconManager = new TrayManager({
      isPackaged: false,
      isWindowVisible: () => true,
      onOpen: vi.fn(),
      onHide: vi.fn(),
      onQuit: vi.fn(),
      resolveIconPath: () => '/missing.png',
      loadIcon: () => createMockIcon(true),
      createTray: vi.fn(),
    });

    expect(emptyIconManager.initialize()).toBe(false);
    expect(emptyIconManager.isInitialized()).toBe(false);

    const throwingManager = new TrayManager({
      isPackaged: false,
      isWindowVisible: () => true,
      onOpen: vi.fn(),
      onHide: vi.fn(),
      onQuit: vi.fn(),
      resolveIconPath: () => '/icon.png',
      loadIcon: () => createMockIcon(false),
      createTray: () => {
        throw new Error('OS tray unavailable');
      },
    });

    expect(throwingManager.initialize()).toBe(false);
    expect(throwingManager.isInitialized()).toBe(false);
  });

  it('prevents duplicate tray creation on repeated initialize calls', () => {
    const { mockTray } = createMockTray();
    const createTray = vi.fn(() => mockTray);

    const manager = new TrayManager({
      isPackaged: false,
      isWindowVisible: () => true,
      onOpen: vi.fn(),
      onHide: vi.fn(),
      onQuit: vi.fn(),
      resolveIconPath: () => '/icon.png',
      loadIcon: () => createMockIcon(false),
      createTray,
      buildMenu: () => ({}) as Menu,
    });

    expect(manager.initialize()).toBe(true);
    expect(manager.initialize()).toBe(true);
    expect(createTray).toHaveBeenCalledTimes(1);
  });
});
