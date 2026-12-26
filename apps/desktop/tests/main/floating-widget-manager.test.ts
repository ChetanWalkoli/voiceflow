import { EventEmitter } from 'node:events';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { BrowserWindow } from 'electron';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildFloatingWidgetWindowOptions } from '../../src/main/windows/floating-widget-config.js';
import { FloatingWidgetManager } from '../../src/main/windows/floating-widget-manager.js';

function createMockWidgetWindow(initial?: { x?: number; y?: number; visible?: boolean }) {
  const emitter = new EventEmitter();
  const webContents = Object.assign(new EventEmitter(), {
    setWindowOpenHandler: vi.fn(),
    isDestroyed: vi.fn(() => false),
    send: vi.fn(),
  });

  let destroyed = false;
  let visible = initial?.visible ?? false;
  let x = initial?.x ?? 100;
  let y = initial?.y ?? 100;

  const mockWindow = Object.assign(emitter, {
    webContents,
    isDestroyed: vi.fn(() => destroyed),
    isVisible: vi.fn(() => visible),
    setAlwaysOnTop: vi.fn(),
    show: vi.fn(() => {
      visible = true;
      emitter.emit('show');
    }),
    hide: vi.fn(() => {
      visible = false;
      emitter.emit('hide');
    }),
    focus: vi.fn(),
    getPosition: vi.fn(() => [x, y]),
    setPosition: vi.fn((nextX: number, nextY: number) => {
      x = nextX;
      y = nextY;
    }),
    destroy: vi.fn(() => {
      destroyed = true;
      emitter.emit('closed');
    }),
    loadURL: vi.fn().mockResolvedValue(undefined),
    loadFile: vi.fn().mockResolvedValue(undefined),
  });

  return {
    window: mockWindow as unknown as BrowserWindow,
    mocks: mockWindow,
    emitter,
    setCoords: (nextX: number, nextY: number) => {
      x = nextX;
      y = nextY;
    },
  };
}

afterEach(() => {
  vi.useRealTimers();
});

describe('FloatingWidgetManager', () => {
  it('configures secure BrowserWindow options with frameless always-on-top defaults', () => {
    const options = buildFloatingWidgetWindowOptions('/preload/index.cjs', {
      x: 100,
      y: 200,
    });

    expect(options.frame).toBe(false);
    expect(options.alwaysOnTop).toBe(true);
    expect(options.skipTaskbar).toBe(true);
    expect(options.show).toBe(false);
    expect(options.webPreferences?.contextIsolation).toBe(true);
    expect(options.webPreferences?.nodeIntegration).toBe(false);
    expect(options.webPreferences?.sandbox).toBe(true);
    expect(options.webPreferences?.webSecurity).toBe(true);
  });

  it('creates a single widget window and prevents duplicates', () => {
    const created = createMockWidgetWindow();
    const createBrowserWindow = vi.fn(() => created.window);

    const manager = new FloatingWidgetManager({
      createBrowserWindow,
      getPreloadPath: () => '/preload/index.cjs',
      getWidgetFilePath: () => '/renderer/widget.html',
      getDevServerUrl: () => undefined,
      getDisplayWorkAreas: () => [{ x: 0, y: 0, width: 1920, height: 1040 }],
      getPrimaryWorkArea: () => ({ x: 0, y: 0, width: 1920, height: 1040 }),
    });

    const first = manager.create();
    const second = manager.create();

    expect(first).toBe(second);
    expect(createBrowserWindow).toHaveBeenCalledTimes(1);
    expect(created.mocks.setAlwaysOnTop).toHaveBeenCalledWith(true, 'floating');
    expect(created.mocks.loadFile).toHaveBeenCalledWith('/renderer/widget.html');
  });

  it('supports show, hide, toggle, focus, and idempotent dispose', () => {
    const created = createMockWidgetWindow({ x: 200, y: 200, visible: false });
    const manager = new FloatingWidgetManager({
      createBrowserWindow: () => created.window,
      getPreloadPath: () => '/preload/index.cjs',
      getWidgetFilePath: () => '/renderer/widget.html',
      getDevServerUrl: () => undefined,
      getDisplayWorkAreas: () => [{ x: 0, y: 0, width: 1920, height: 1040 }],
      getPrimaryWorkArea: () => ({ x: 0, y: 0, width: 1920, height: 1040 }),
    });

    expect(manager.show()).toBe(true);
    expect(manager.isVisible()).toBe(true);
    expect(manager.getStatus().state).toBe('ready');
    expect(created.mocks.focus).toHaveBeenCalledTimes(1);

    expect(manager.toggle()).toBe(false);
    expect(manager.isVisible()).toBe(false);

    expect(manager.toggle()).toBe(true);
    expect(manager.isVisible()).toBe(true);

    manager.focus();
    expect(created.mocks.focus).toHaveBeenCalledTimes(3);

    manager.dispose();
    manager.dispose();
    expect(created.mocks.destroy).toHaveBeenCalledTimes(1);
    expect(manager.hasWindow()).toBe(false);
  });

  it('debounces position persistence after move events', () => {
    vi.useFakeTimers();
    const created = createMockWidgetWindow({ x: 100, y: 100 });
    const onPositionCommitted = vi.fn();

    const manager = new FloatingWidgetManager({
      createBrowserWindow: () => created.window,
      getPreloadPath: () => '/preload/index.cjs',
      getWidgetFilePath: () => '/renderer/widget.html',
      getDevServerUrl: () => undefined,
      getDisplayWorkAreas: () => [{ x: 0, y: 0, width: 1920, height: 1040 }],
      getPrimaryWorkArea: () => ({ x: 0, y: 0, width: 1920, height: 1040 }),
      onPositionCommitted,
      debounceMs: 300,
    });

    manager.create();
    created.setCoords(150, 150);
    created.emitter.emit('move');
    created.setCoords(250, 300);
    created.emitter.emit('move');

    vi.advanceTimersByTime(299);
    expect(onPositionCommitted).not.toHaveBeenCalled();

    vi.advanceTimersByTime(1);
    expect(onPositionCommitted).toHaveBeenCalledTimes(1);
    expect(onPositionCommitted).toHaveBeenCalledWith({ x: 250, y: 300 });
  });

  it('handles creation failure gracefully without crashing', () => {
    const manager = new FloatingWidgetManager({
      createBrowserWindow: () => {
        throw new Error('BrowserWindow failed');
      },
      getPreloadPath: () => '/preload/index.cjs',
      getWidgetFilePath: () => '/renderer/widget.html',
      getDevServerUrl: () => undefined,
      getDisplayWorkAreas: () => [{ x: 0, y: 0, width: 1920, height: 1040 }],
      getPrimaryWorkArea: () => ({ x: 0, y: 0, width: 1920, height: 1040 }),
    });

    expect(manager.create()).toBeNull();
    expect(manager.show()).toBe(false);
    expect(manager.getStatus().state).toBe('unavailable');
  });

  it('marks widget unavailable on renderer crash or load failure', () => {
    const created = createMockWidgetWindow();
    const manager = new FloatingWidgetManager({
      createBrowserWindow: () => created.window,
      getPreloadPath: () => '/preload/index.cjs',
      getWidgetFilePath: () => '/renderer/widget.html',
      getDevServerUrl: () => undefined,
      getDisplayWorkAreas: () => [{ x: 0, y: 0, width: 1920, height: 1040 }],
      getPrimaryWorkArea: () => ({ x: 0, y: 0, width: 1920, height: 1040 }),
    });

    manager.create();
    created.mocks.webContents.emit('render-process-gone', {}, { reason: 'crashed', exitCode: 1 });

    expect(manager.getStatus().state).toBe('unavailable');
    expect(manager.getStatus().error).toBeTruthy();
  });

  it('passes preload path to BrowserWindow and preload bundle stays sandbox-safe', () => {
    const options = buildFloatingWidgetWindowOptions('/preload/index.cjs', {
      x: 100,
      y: 200,
    });
    expect(options.webPreferences?.preload).toBe('/preload/index.cjs');

    const builtPreloadPath = resolve(process.cwd(), 'out/preload/index.cjs');
    if (existsSync(builtPreloadPath)) {
      const bundle = readFileSync(builtPreloadPath, 'utf8');
      const requires = Array.from(bundle.matchAll(/require\((["'])(.*?)\1\)/g)).map(
        (match) => match[2],
      );
      expect(requires.length).toBeGreaterThan(0);
      expect(new Set(requires)).toEqual(new Set(['electron']));
    }
  });
});
