import { describe, expect, it, vi } from 'vitest';
import { TargetWindowManager } from '../../src/main/insertion/target-window-manager.js';
import type {
  NativeForegroundWindow,
  Win32BridgeLike,
} from '../../src/main/insertion/win32-bridge.js';

function createMockBridge(options?: {
  supported?: boolean;
  foreground?: NativeForegroundWindow | null;
  validHandles?: Set<string>;
}) {
  const valid = options?.validHandles ?? new Set(['100', '200']);
  const bridge: Win32BridgeLike = {
    isSupported: vi.fn(() => options?.supported ?? true),
    getForegroundWindow: vi.fn(() =>
      options?.foreground !== undefined
        ? options.foreground
        : { handle: '100', title: 'Untitled - Notepad', processId: 4242 },
    ),
    isWindowValid: vi.fn((handle: string) => valid.has(handle)),
    focusWindow: vi.fn(() => true),
    sendCtrlV: vi.fn(() => true),
  };

  return { bridge, valid };
}

describe('TargetWindowManager', () => {
  it('captures an external foreground window and excludes Voiceflow own PID', () => {
    const { bridge } = createMockBridge({
      foreground: { handle: '100', title: 'Untitled - Notepad', processId: 4242 },
    });
    const manager = new TargetWindowManager({ bridge, ownProcessId: 9999 });

    const captured = manager.captureTarget();
    expect(captured?.handle).toBe('100');
    expect(captured?.title).toBe('Untitled - Notepad');
    expect(manager.isTargetAvailable()).toBe(true);

    const own = createMockBridge({
      foreground: { handle: '200', title: 'Voiceflow AI', processId: 9999 },
    });
    const ownManager = new TargetWindowManager({
      bridge: own.bridge,
      ownProcessId: 9999,
    });
    expect(ownManager.captureTarget()).toBeNull();
  });

  it('validates locked target and fails when window closes', () => {
    const { bridge, valid } = createMockBridge();
    const manager = new TargetWindowManager({ bridge, ownProcessId: 9999 });
    manager.captureTarget();

    expect(manager.validateTarget(true)?.handle).toBe('100');

    valid.delete('100');
    expect(manager.validateTarget(true)).toBeNull();

    manager.clearTarget();
    expect(manager.getCurrentTarget()).toBeNull();
  });

  it('supports dynamic non-locked target switching', () => {
    let fg: NativeForegroundWindow = {
      handle: '100',
      title: 'Notepad',
      processId: 1000,
    };
    const bridge: Win32BridgeLike = {
      isSupported: () => true,
      getForegroundWindow: () => fg,
      isWindowValid: () => true,
      focusWindow: () => true,
      sendCtrlV: () => true,
    };

    const manager = new TargetWindowManager({ bridge, ownProcessId: 9999 });
    manager.captureTarget();

    fg = { handle: '200', title: 'Visual Studio Code', processId: 2000 };
    expect(manager.validateTarget(false)?.title).toBe('Visual Studio Code');
  });
});
