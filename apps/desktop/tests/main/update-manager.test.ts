import Database from 'better-sqlite3';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MigrationRunner } from '../../src/main/database/migration-runner.js';
import { DATABASE_MIGRATIONS } from '../../src/main/database/migrations/index.js';
import { UpdateSettingsRepository } from '../../src/main/database/repositories/update-settings-repository.js';
import type {
  AutoUpdaterAdapter,
  AutoUpdaterEventMap,
} from '../../src/main/services/updates/electron-updater-adapter.js';
import { UpdateManager } from '../../src/main/services/updates/update-manager.js';

function createMockAdapter(): {
  adapter: AutoUpdaterAdapter;
  emit: (event: string, payload?: unknown) => void;
  mocks: {
    configure: ReturnType<typeof vi.fn>;
    setChannel: ReturnType<typeof vi.fn>;
    checkForUpdates: ReturnType<typeof vi.fn>;
    downloadUpdate: ReturnType<typeof vi.fn>;
    quitAndInstall: ReturnType<typeof vi.fn>;
    removeAllListeners: ReturnType<typeof vi.fn>;
  };
} {
  const listeners = new Map<string, Array<(payload?: unknown) => void>>();
  const mocks = {
    configure: vi.fn(),
    setChannel: vi.fn(),
    checkForUpdates: vi.fn(async () => undefined),
    downloadUpdate: vi.fn(async () => undefined),
    quitAndInstall: vi.fn(),
    removeAllListeners: vi.fn(() => listeners.clear()),
  };
  const adapter: AutoUpdaterAdapter = {
    configure: mocks.configure,
    setChannel: mocks.setChannel,
    checkForUpdates: mocks.checkForUpdates,
    downloadUpdate: mocks.downloadUpdate,
    quitAndInstall: mocks.quitAndInstall,
    on<K extends keyof AutoUpdaterEventMap>(
      event: K,
      listener: AutoUpdaterEventMap[K],
    ) {
      const list = listeners.get(event) ?? [];
      list.push(listener as (payload?: unknown) => void);
      listeners.set(event, list);
    },
    removeAllListeners: mocks.removeAllListeners,
  };
  return {
    adapter,
    emit: (event, payload) => {
      for (const listener of listeners.get(event) ?? []) {
        listener(payload);
      }
    },
    mocks,
  };
}

describe('UpdateManager & UpdateSettingsRepository', () => {
  let db: Database.Database;
  let repo: UpdateSettingsRepository;

  beforeEach(() => {
    db = new Database(':memory:');
    new MigrationRunner(DATABASE_MIGRATIONS).run(db);
    repo = new UpdateSettingsRepository(db);
  });

  afterEach(() => {
    db.close();
  });

  it('persists defaults and validates channel/toggle updates in SQLite', () => {
    const initial = repo.get();
    expect(initial.autoCheckEnabled).toBe(true);
    expect(initial.channel).toBe('stable');
    expect(initial.autoDownload).toBe(false);
    expect(initial.autoInstall).toBe(false);

    const updated = repo.update({ channel: 'beta', autoDownload: true });
    expect(updated.channel).toBe('beta');
    expect(updated.autoDownload).toBe(true);
    expect(repo.get().channel).toBe('beta');
  });

  it('skips automatic checks in development mode and reports dev-mode safely', async () => {
    const mock = createMockAdapter();
    const manager = new UpdateManager({
      currentVersion: '0.1.0',
      isPackaged: false,
      settingsRepository: repo,
      adapterFactory: async () => mock.adapter,
    });

    await manager.initialize();
    expect(mock.mocks.configure).not.toHaveBeenCalled();

    const state = await manager.checkForUpdates();
    expect(state.status).toBe('error');
    expect(state.errorCategory).toBe('dev-mode');
    manager.dispose();
  });

  it('handles full check → available → downloading → downloaded → safe install flow', async () => {
    const mock = createMockAdapter();
    const order: string[] = [];
    mock.mocks.quitAndInstall.mockImplementation(() => order.push('quitAndInstall'));

    const manager = new UpdateManager({
      currentVersion: '0.1.0',
      isPackaged: true,
      settingsRepository: repo,
      adapterFactory: async () => mock.adapter,
      startupDelayMs: 999_999,
      prepareForInstall: async () => {
        order.push('prepareForInstall');
      },
    });

    await manager.initialize();
    expect(mock.mocks.configure).toHaveBeenCalledWith({
      channel: 'stable',
      autoDownload: false,
      autoInstallOnAppQuit: false,
      allowDowngrade: false,
    });

    await manager.checkForUpdates();
    expect(manager.getState().status).toBe('checking');

    // Duplicate concurrent check is ignored
    await manager.checkForUpdates();
    expect(mock.mocks.checkForUpdates).toHaveBeenCalledTimes(1);

    mock.emit('update-available', { version: '0.2.0', releaseNotes: '<p>Improvements</p>' });
    expect(manager.getState().status).toBe('available');
    expect(manager.getState().availableVersion).toBe('0.2.0');
    expect(manager.getState().releaseNotes).toBe('Improvements');

    await manager.downloadUpdate();
    expect(manager.getState().status).toBe('downloading');

    // Duplicate download is ignored
    await manager.downloadUpdate();
    expect(mock.mocks.downloadUpdate).toHaveBeenCalledTimes(1);

    mock.emit('download-progress', {
      percent: 55,
      transferredBytes: 550,
      totalBytes: 1000,
      bytesPerSecond: 100,
    });
    expect(manager.getState().downloadProgress?.percent).toBe(55);

    mock.emit('update-downloaded', { version: '0.2.0' });
    expect(manager.getState().status).toBe('downloaded');

    const result = await manager.quitAndInstall();
    expect(result.started).toBe(true);
    expect(order).toEqual(['prepareForInstall', 'quitAndInstall']);

    // Duplicate install call is rejected
    const second = await manager.quitAndInstall();
    expect(second.started).toBe(false);

    manager.dispose();
    expect(mock.mocks.removeAllListeners).toHaveBeenCalled();
  });

  it('ignores downgrades and beta prereleases when channel is stable', async () => {
    const mock = createMockAdapter();
    const manager = new UpdateManager({
      currentVersion: '0.1.0',
      isPackaged: true,
      settingsRepository: repo,
      adapterFactory: async () => mock.adapter,
      startupDelayMs: 999_999,
    });

    await manager.initialize();
    await manager.checkForUpdates();
    mock.emit('update-available', { version: '0.2.0-beta.1' });
    expect(manager.getState().status).toBe('up-to-date');
    expect(manager.getState().availableVersion).toBeNull();

    await manager.checkForUpdates();
    mock.emit('update-available', { version: '0.0.5' });
    expect(manager.getState().status).toBe('up-to-date');
    manager.dispose();
  });
});
