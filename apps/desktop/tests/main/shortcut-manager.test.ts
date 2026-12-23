import { describe, expect, it, vi } from 'vitest';
import { ShortcutManager } from '../../src/main/shortcuts/shortcut-manager.js';
import type { GlobalShortcutLike } from '../../src/main/shortcuts/shortcut-types.js';

function createMockGlobalShortcut(initial?: {
  failFor?: Set<string>;
  throwFor?: Set<string>;
}) {
  const registered = new Map<string, () => void>();
  const api: GlobalShortcutLike = {
    register: vi.fn((accelerator: string, callback: () => void) => {
      if (initial?.throwFor?.has(accelerator)) {
        throw new Error(`OS error registering ${accelerator}`);
      }
      if (initial?.failFor?.has(accelerator)) {
        return false;
      }
      registered.set(accelerator, callback);
      return true;
    }),
    unregister: vi.fn((accelerator: string) => {
      registered.delete(accelerator);
    }),
    isRegistered: vi.fn((accelerator: string) => registered.has(accelerator)),
  };

  return { api, registered };
}

describe('ShortcutManager', () => {
  it('initializes and registers the default shortcut', () => {
    const { api, registered } = createMockGlobalShortcut();
    const onActivate = vi.fn();
    const manager = new ShortcutManager({ onActivate, globalShortcutApi: api });

    const outcome = manager.initialize({
      enabled: true,
      accelerator: 'CommandOrControl+Shift+Space',
    });

    expect(outcome.ok).toBe(true);
    expect(outcome.status.state).toBe('active');
    expect(outcome.status.activeAccelerator).toBe('CommandOrControl+Shift+Space');

    registered.get('CommandOrControl+Shift+Space')?.();
    expect(onActivate).toHaveBeenCalledTimes(1);
  });

  it('skips duplicate initialization and duplicate registration', () => {
    const { api } = createMockGlobalShortcut();
    const manager = new ShortcutManager({ onActivate: vi.fn(), globalShortcutApi: api });

    manager.initialize({ enabled: true, accelerator: 'CommandOrControl+Shift+Space' });
    manager.initialize({ enabled: true, accelerator: 'CommandOrControl+Alt+K' });
    manager.registerShortcut('CommandOrControl+Shift+Space');

    expect(api.register).toHaveBeenCalledTimes(1);
  });

  it('handles disabled state on startup without registering', () => {
    const { api } = createMockGlobalShortcut();
    const manager = new ShortcutManager({ onActivate: vi.fn(), globalShortcutApi: api });

    const outcome = manager.initialize({
      enabled: false,
      accelerator: 'CommandOrControl+Shift+Space',
    });

    expect(outcome.ok).toBe(true);
    expect(outcome.status.state).toBe('disabled');
    expect(api.register).not.toHaveBeenCalled();
  });

  it('reports invalid accelerators without calling Electron register', () => {
    const { api } = createMockGlobalShortcut();
    const manager = new ShortcutManager({ onActivate: vi.fn(), globalShortcutApi: api });

    const outcome = manager.updateConfig({ enabled: true, accelerator: 'Shift' });

    expect(outcome.ok).toBe(false);
    expect(outcome.status.error).toBeTruthy();
    expect(api.register).not.toHaveBeenCalled();
  });

  it('replaces shortcut cleanly at runtime and unregisters the previous binding', () => {
    const { api, registered } = createMockGlobalShortcut();
    const manager = new ShortcutManager({ onActivate: vi.fn(), globalShortcutApi: api });

    manager.initialize({ enabled: true, accelerator: 'CommandOrControl+Shift+Space' });
    const outcome = manager.updateConfig({
      enabled: true,
      accelerator: 'CommandOrControl+Alt+V',
    });

    expect(outcome.ok).toBe(true);
    expect(outcome.status.activeAccelerator).toBe('CommandOrControl+Alt+V');
    expect(registered.has('CommandOrControl+Shift+Space')).toBe(false);
    expect(registered.has('CommandOrControl+Alt+V')).toBe(true);
  });

  it('rolls back to previous working shortcut when replacement conflicts', () => {
    const { api, registered } = createMockGlobalShortcut({
      failFor: new Set(['CommandOrControl+Alt+K']),
    });
    const manager = new ShortcutManager({ onActivate: vi.fn(), globalShortcutApi: api });

    manager.initialize({ enabled: true, accelerator: 'CommandOrControl+Shift+Space' });
    const outcome = manager.updateConfig({
      enabled: true,
      accelerator: 'CommandOrControl+Alt+K',
    });

    expect(outcome.ok).toBe(false);
    expect(outcome.status.error).toContain('unavailable');
    expect(outcome.status.activeAccelerator).toBe('CommandOrControl+Shift+Space');
    expect(registered.has('CommandOrControl+Shift+Space')).toBe(true);
  });

  it('handles disable, re-enable, and same-shortcut updates', () => {
    const { api } = createMockGlobalShortcut();
    const manager = new ShortcutManager({ onActivate: vi.fn(), globalShortcutApi: api });

    manager.initialize({ enabled: true, accelerator: 'CommandOrControl+Shift+Space' });
    const noop = manager.updateConfig({
      enabled: true,
      accelerator: 'CommandOrControl+Shift+Space',
    });
    expect(noop.ok).toBe(true);
    expect(api.register).toHaveBeenCalledTimes(1);

    const disabled = manager.updateConfig({
      enabled: false,
      accelerator: 'CommandOrControl+Shift+Space',
    });
    expect(disabled.ok).toBe(true);
    expect(disabled.status.state).toBe('disabled');
    expect(api.unregister).toHaveBeenCalledTimes(1);

    const reenabled = manager.updateConfig({
      enabled: true,
      accelerator: 'CommandOrControl+Shift+Space',
    });
    expect(reenabled.ok).toBe(true);
    expect(reenabled.status.state).toBe('active');
    expect(api.register).toHaveBeenCalledTimes(2);
  });

  it('catches registration exceptions and disposes idempotently', () => {
    const { api } = createMockGlobalShortcut({
      throwFor: new Set(['CommandOrControl+Shift+X']),
    });
    const manager = new ShortcutManager({ onActivate: vi.fn(), globalShortcutApi: api });

    const threw = manager.initialize({
      enabled: true,
      accelerator: 'CommandOrControl+Shift+X',
    });
    expect(threw.ok).toBe(false);
    expect(threw.status.state).toBe('conflict');

    manager.dispose();
    manager.dispose();
    expect(manager.getStatus().activeAccelerator).toBeNull();
  });
});
