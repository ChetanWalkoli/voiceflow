import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { DatabaseManager } from '../../src/main/database/database-manager.js';
import { SettingsRepository } from '../../src/main/database/repositories/settings-repository.js';
import { createSettingsIpcHandlers } from '../../src/main/ipc/settings-handlers.js';

const tempDirs: string[] = [];

function createTestContext() {
  const dir = mkdtempSync(join(tmpdir(), 'voiceflow-ipc-settings-'));
  tempDirs.push(dir);
  const manager = new DatabaseManager({ config: { filePath: join(dir, 'test.db') } });
  const repository = new SettingsRepository(manager.initialize());
  const handlers = createSettingsIpcHandlers(repository);
  return { manager, handlers };
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir && existsSync(dir)) {
      rmSync(dir, { recursive: true, force: true });
    }
  }
});

describe('Settings IPC handlers', () => {
  it('returns default settings, applies valid updates, and resets', () => {
    const { manager, handlers } = createTestContext();

    const initial = handlers.getAll();
    expect(initial.theme).toBe('system');

    const updated = handlers.update({ theme: 'dark', startMinimized: true });
    expect(updated.theme).toBe('dark');
    expect(updated.startMinimized).toBe(true);

    const reset = handlers.reset();
    expect(reset.theme).toBe('system');
    expect(reset.startMinimized).toBe(false);

    manager.close();
  });

  it('rejects invalid or arbitrary IPC payloads', () => {
    const { manager, handlers } = createTestContext();

    expect(() => handlers.update({})).toThrow();
    expect(() => handlers.update({ theme: 'purple' })).toThrow();
    expect(() => handlers.update({ query: 'SELECT * FROM sqlite_master' })).toThrow();

    manager.close();
  });
});
