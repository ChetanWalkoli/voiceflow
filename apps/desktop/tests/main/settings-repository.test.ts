import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { DEFAULT_APP_SETTINGS } from '@voiceflow/shared-types';
import { DatabaseManager } from '../../src/main/database/database-manager.js';
import { SettingsRepository } from '../../src/main/database/repositories/settings-repository.js';

const tempDirs: string[] = [];

function makeDbPath(): string {
  const dir = mkdtempSync(join(tmpdir(), 'voiceflow-settings-test-'));
  tempDirs.push(dir);
  return join(dir, 'voiceflow.db');
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir && existsSync(dir)) {
      rmSync(dir, { recursive: true, force: true });
    }
  }
});

describe('SettingsRepository', () => {
  it('returns default settings when the table is empty', () => {
    const manager = new DatabaseManager({ config: { filePath: makeDbPath() } });
    const repo = new SettingsRepository(manager.initialize());

    const settings = repo.getAll();
    expect(settings.theme).toBe(DEFAULT_APP_SETTINGS.theme);
    expect(settings.language).toBe(DEFAULT_APP_SETTINGS.language);
    expect(settings.launchAtStartup).toBe(false);
    expect(settings.minimizeToTray).toBe(false);
    expect(settings.startMinimized).toBe(false);

    manager.close();
  });

  it('updates individual and multiple settings while preserving unrelated values', () => {
    const manager = new DatabaseManager({ config: { filePath: makeDbPath() } });
    const repo = new SettingsRepository(manager.initialize());

    repo.set('theme', 'dark');
    expect(repo.get('theme')).toBe('dark');

    const updated = repo.update({ language: 'hi', minimizeToTray: true });
    expect(updated.theme).toBe('dark');
    expect(updated.language).toBe('hi');
    expect(updated.minimizeToTray).toBe(true);
    expect(updated.launchAtStartup).toBe(false);

    manager.close();
  });

  it('resets all settings back to centralized defaults', () => {
    const manager = new DatabaseManager({ config: { filePath: makeDbPath() } });
    const repo = new SettingsRepository(manager.initialize());

    repo.update({ theme: 'dark', language: 'hi', launchAtStartup: true });
    const reset = repo.resetToDefaults();

    expect(reset.theme).toBe(DEFAULT_APP_SETTINGS.theme);
    expect(reset.language).toBe(DEFAULT_APP_SETTINGS.language);
    expect(reset.launchAtStartup).toBe(false);

    manager.close();
  });

  it('rejects invalid setting values', () => {
    const manager = new DatabaseManager({ config: { filePath: makeDbPath() } });
    const repo = new SettingsRepository(manager.initialize());

    expect(() => repo.set('theme', 'invalid' as 'dark')).toThrow();
    expect(() => repo.update({ unknownKey: true } as never)).toThrow();

    manager.close();
  });

  it('persists theme selection across database close and reinitialization', () => {
    const dbPath = makeDbPath();

    const firstManager = new DatabaseManager({ config: { filePath: dbPath } });
    const firstRepo = new SettingsRepository(firstManager.initialize());
    firstRepo.set('theme', 'dark');
    firstRepo.set('language', 'hi');
    firstManager.close();

    const secondManager = new DatabaseManager({ config: { filePath: dbPath } });
    const secondRepo = new SettingsRepository(secondManager.initialize());
    const restored = secondRepo.getAll();

    expect(restored.theme).toBe('dark');
    expect(restored.language).toBe('hi');

    secondManager.close();
  });

  it('returns default global shortcut settings and persists updates', () => {
    const manager = new DatabaseManager({ config: { filePath: makeDbPath() } });
    const repo = new SettingsRepository(manager.initialize());

    expect(repo.get('activationShortcutEnabled')).toBe(true);
    expect(repo.get('activationShortcut')).toBe('CommandOrControl+Shift+Space');

    repo.update({
      activationShortcutEnabled: false,
      activationShortcut: 'CommandOrControl+Alt+V',
    });
    expect(repo.get('activationShortcutEnabled')).toBe(false);
    expect(repo.get('activationShortcut')).toBe('CommandOrControl+Alt+V');

    manager.close();
  });
});
