import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_ACTIVATION_SHORTCUT } from '@voiceflow/shared-types';
import { DatabaseManager } from '../../src/main/database/database-manager.js';
import { SettingsRepository } from '../../src/main/database/repositories/settings-repository.js';
import { createShortcutsIpcHandlers } from '../../src/main/ipc/shortcuts-handlers.js';
import { ShortcutManager } from '../../src/main/shortcuts/shortcut-manager.js';
import type { GlobalShortcutLike } from '../../src/main/shortcuts/shortcut-types.js';

const tempDirs: string[] = [];

function createTestContext(failFor: Set<string> = new Set()) {
  const dir = mkdtempSync(join(tmpdir(), 'voiceflow-shortcuts-ipc-'));
  tempDirs.push(dir);
  const dbManager = new DatabaseManager({ config: { filePath: join(dir, 'test.db') } });
  const repository = new SettingsRepository(dbManager.initialize());

  const api: GlobalShortcutLike = {
    register: vi.fn((accel: string) => !failFor.has(accel)),
    unregister: vi.fn(),
    isRegistered: vi.fn(() => false),
  };

  const shortcutManager = new ShortcutManager({
    onActivate: vi.fn(),
    globalShortcutApi: api,
  });
  shortcutManager.initialize({
    enabled: true,
    accelerator: DEFAULT_ACTIVATION_SHORTCUT,
  });

  const handlers = createShortcutsIpcHandlers(shortcutManager, repository);
  return { dbManager, repository, shortcutManager, handlers };
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir && existsSync(dir)) {
      rmSync(dir, { recursive: true, force: true });
    }
  }
});

describe('Shortcuts IPC handlers', () => {
  it('updates and persists a valid shortcut, then resets to default', () => {
    const ctx = createTestContext();

    const updated = ctx.handlers.update({
      enabled: true,
      accelerator: 'CommandOrControl+Alt+V',
    });
    expect(updated.ok).toBe(true);
    expect(updated.settings.activationShortcut).toBe('CommandOrControl+Alt+V');
    expect(ctx.repository.get('activationShortcut')).toBe('CommandOrControl+Alt+V');

    const reset = ctx.handlers.reset();
    expect(reset.ok).toBe(true);
    expect(reset.settings.activationShortcut).toBe(DEFAULT_ACTIVATION_SHORTCUT);

    ctx.shortcutManager.dispose();
    ctx.dbManager.close();
  });

  it('does NOT falsely persist a conflicting shortcut to SQLite', () => {
    const ctx = createTestContext(new Set(['CommandOrControl+Alt+K']));

    const failed = ctx.handlers.update({
      enabled: true,
      accelerator: 'CommandOrControl+Alt+K',
    });
    expect(failed.ok).toBe(false);
    expect(failed.status.error).toContain('unavailable');
    expect(failed.settings.activationShortcut).toBe(DEFAULT_ACTIVATION_SHORTCUT);
    expect(ctx.repository.get('activationShortcut')).toBe(DEFAULT_ACTIVATION_SHORTCUT);

    ctx.shortcutManager.dispose();
    ctx.dbManager.close();
  });

  it('rejects malformed or unauthorized IPC payloads', () => {
    const ctx = createTestContext();

    expect(() => ctx.handlers.update({})).toThrow();
    expect(() => ctx.handlers.update({ accelerator: 'Shift' })).toThrow();
    expect(() => ctx.handlers.update({ exec: 'calc.exe' })).toThrow();

    ctx.shortcutManager.dispose();
    ctx.dbManager.close();
  });
});
