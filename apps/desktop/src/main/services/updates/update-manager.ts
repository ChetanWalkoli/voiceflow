import type {
  UpdatePreferences,
  UpdatePreferencesInput,
  UpdateStateSnapshot,
  UpdateStatus,
} from '@voiceflow/shared-types';
import { UpdatePreferencesInputSchema } from '@voiceflow/shared-schemas';
import type { UpdateSettingsRepository } from '../../database/repositories/update-settings-repository.js';
import { logger } from '../logger.js';
import type { AutoUpdaterAdapter, UpdaterUpdateInfo } from './electron-updater-adapter.js';
import {
  canTransitionUpdateStatus,
  classifyUpdateError,
  isEligibleUpdateVersion,
  sanitizeReleaseNotes,
} from './update-state-machine.js';

export interface UpdateManagerOptions {
  readonly currentVersion: string;
  readonly isPackaged: boolean;
  readonly settingsRepository: UpdateSettingsRepository;
  readonly adapterFactory?: () => Promise<AutoUpdaterAdapter>;
  readonly prepareForInstall?: () => Promise<void>;
  readonly onStateChanged?: (snapshot: UpdateStateSnapshot) => void;
  readonly checkIntervalMs?: number;
  readonly startupDelayMs?: number;
  readonly codeSigningConfigured?: boolean;
}

const DEFAULT_STARTUP_DELAY_MS = 15_000;
const DEFAULT_CHECK_INTERVAL_MS = 6 * 60 * 60 * 1000; // 6 hours conservative interval

/**
 * Main-process owner of all auto-update state, scheduling, channel rules,
 * deduplication, safe error handling, and shutdown-coordinated installation.
 */
export class UpdateManager {
  private readonly currentVersion: string;
  private readonly isPackaged: boolean;
  private readonly settingsRepository: UpdateSettingsRepository;
  private readonly adapterFactory: (() => Promise<AutoUpdaterAdapter>) | undefined;
  private readonly prepareForInstall: (() => Promise<void>) | undefined;
  private onStateChanged: ((snapshot: UpdateStateSnapshot) => void) | undefined;
  private readonly checkIntervalMs: number;
  private readonly startupDelayMs: number;
  private readonly codeSigningConfigured: boolean;

  private adapter: AutoUpdaterAdapter | null = null;
  private initialized = false;
  private disposed = false;
  private operationId = 0;
  private notifiedVersions = new Set<string>();
  private startupTimer: ReturnType<typeof setTimeout> | null = null;
  private intervalTimer: ReturnType<typeof setInterval> | null = null;
  private installing = false;

  private state: UpdateStateSnapshot;

  constructor(options: UpdateManagerOptions) {
    this.currentVersion = options.currentVersion;
    this.isPackaged = options.isPackaged;
    this.settingsRepository = options.settingsRepository;
    this.adapterFactory = options.adapterFactory;
    this.prepareForInstall = options.prepareForInstall;
    this.onStateChanged = options.onStateChanged;
    this.checkIntervalMs = options.checkIntervalMs ?? DEFAULT_CHECK_INTERVAL_MS;
    this.startupDelayMs = options.startupDelayMs ?? DEFAULT_STARTUP_DELAY_MS;
    this.codeSigningConfigured = Boolean(options.codeSigningConfigured);

    const prefs = this.settingsRepository.get();
    this.state = {
      status: 'idle',
      currentVersion: this.currentVersion,
      availableVersion: null,
      releaseNotes: null,
      releaseDate: null,
      downloadProgress: null,
      lastCheckedAt: null,
      channel: prefs.channel,
      error: null,
      errorCategory: null,
      isDevMode: !this.isPackaged,
      cancellationSupported: false,
      codeSigningConfigured: this.codeSigningConfigured,
    };
  }

  setStateListener(listener: ((snapshot: UpdateStateSnapshot) => void) | undefined): void {
    this.onStateChanged = listener;
  }

  getState(): UpdateStateSnapshot {
    return { ...this.state };
  }

  getPreferences(): UpdatePreferences {
    return this.settingsRepository.get();
  }

  updatePreferences(input: UpdatePreferencesInput): UpdatePreferences {
    const validated = UpdatePreferencesInputSchema.parse(input);
    const updated = this.settingsRepository.update(validated);

    if (this.adapter) {
      this.adapter.setChannel(updated.channel);
    }

    if (this.state.channel !== updated.channel) {
      this.notifiedVersions.clear();
      this.state = {
        ...this.state,
        channel: updated.channel,
        availableVersion: null,
        releaseNotes: null,
        releaseDate: null,
        downloadProgress: null,
        error: null,
        errorCategory: null,
        status: this.state.status === 'installing' ? 'installing' : 'idle',
      };
      this.emitState();
    }

    this.configureScheduler(updated);
    logger.info(
      {
        autoCheckEnabled: updated.autoCheckEnabled,
        channel: updated.channel,
        autoDownload: updated.autoDownload,
        autoInstall: updated.autoInstall,
      },
      'Update preferences updated',
    );
    return updated;
  }

  async initialize(): Promise<void> {
    if (this.initialized || this.disposed) {
      return;
    }
    this.initialized = true;

    if (!this.isPackaged || !this.adapterFactory) {
      logger.info('Auto-update disabled in development mode');
      return;
    }

    try {
      const prefs = this.settingsRepository.get();
      const adapter = await this.adapterFactory();
      if (this.disposed) {
        return;
      }

      adapter.configure({
        channel: prefs.channel,
        autoDownload: false,
        autoInstallOnAppQuit: false,
        allowDowngrade: false,
      });

      this.bindAdapterEvents(adapter);
      this.adapter = adapter;
      this.configureScheduler(prefs);
      logger.info({ channel: prefs.channel }, 'Auto-updater initialized');
    } catch (error) {
      const classified = classifyUpdateError(error);
      logger.warn({ err: error, category: classified.category }, 'Failed to initialize auto-updater');
      this.transition('error', {
        error: classified.message,
        errorCategory: classified.category,
      });
    }
  }

  async checkForUpdates(): Promise<UpdateStateSnapshot> {
    if (this.disposed) {
      return this.getState();
    }

    if (
      this.state.status === 'checking' ||
      this.state.status === 'downloading' ||
      this.state.status === 'installing'
    ) {
      return this.getState();
    }

    if (!this.isPackaged || !this.adapter) {
      if (this.adapterFactory && this.isPackaged && !this.adapter) {
        await this.initialize();
      }
    }

    if (!this.isPackaged || !this.adapter) {
      this.state = {
        ...this.state,
        status: 'error',
        error: 'Update checks are only available in installed production builds.',
        errorCategory: 'dev-mode',
        lastCheckedAt: new Date().toISOString(),
      };
      this.emitState();
      return this.getState();
    }

    const opId = ++this.operationId;
    this.transition('checking', {
      error: null,
      errorCategory: null,
      downloadProgress: null,
    });

    try {
      await this.adapter.checkForUpdates();
    } catch (error) {
      if (opId !== this.operationId || this.disposed) {
        return this.getState();
      }
      const classified = classifyUpdateError(error);
      logger.warn({ err: error, category: classified.category }, 'Update check failed');
      this.transition('error', {
        error: classified.message,
        errorCategory: classified.category,
        lastCheckedAt: new Date().toISOString(),
      });
    }

    return this.getState();
  }

  async downloadUpdate(): Promise<UpdateStateSnapshot> {
    if (this.disposed || !this.adapter) {
      return this.getState();
    }

    if (this.state.status !== 'available' && this.state.status !== 'error') {
      return this.getState();
    }

    if (!this.state.availableVersion) {
      return this.getState();
    }

    const opId = ++this.operationId;
    this.transition('downloading', {
      error: null,
      errorCategory: null,
      downloadProgress: {
        percent: 0,
        transferredBytes: 0,
        totalBytes: 0,
        bytesPerSecond: 0,
      },
    });

    try {
      await this.adapter.downloadUpdate();
    } catch (error) {
      if (opId !== this.operationId || this.disposed) {
        return this.getState();
      }
      const classified = classifyUpdateError(error);
      logger.warn({ err: error, category: classified.category }, 'Update download failed');
      this.transition('error', {
        error: classified.message,
        errorCategory: classified.category,
        downloadProgress: null,
      });
    }

    return this.getState();
  }

  async quitAndInstall(): Promise<{ readonly started: boolean }> {
    if (this.disposed || !this.adapter || this.installing) {
      return { started: false };
    }

    if (this.state.status !== 'downloaded') {
      return { started: false };
    }

    this.installing = true;
    this.transition('installing', {
      error: null,
      errorCategory: null,
    });

    try {
      if (this.prepareForInstall) {
        await this.prepareForInstall();
      }
      this.adapter.quitAndInstall(false, true);
      return { started: true };
    } catch (error) {
      this.installing = false;
      logger.error({ err: error }, 'Failed to launch update installer');
      this.transition('error', {
        error: 'Unable to restart and install the update. Please try again.',
        errorCategory: 'install-failed',
      });
      return { started: false };
    }
  }

  dispose(): void {
    if (this.disposed) {
      return;
    }
    this.disposed = true;
    this.clearTimers();
    this.adapter?.removeAllListeners();
    this.adapter = null;
  }

  private bindAdapterEvents(adapter: AutoUpdaterAdapter): void {
    adapter.on('checking-for-update', () => {
      if (this.disposed) return;
      if (this.state.status !== 'checking') {
        this.transition('checking', { error: null, errorCategory: null });
      }
    });

    adapter.on('update-available', (info) => {
      if (this.disposed) return;
      this.handleUpdateAvailable(info);
    });

    adapter.on('update-not-available', () => {
      if (this.disposed) return;
      this.transition('up-to-date', {
        availableVersion: null,
        releaseNotes: null,
        releaseDate: null,
        downloadProgress: null,
        error: null,
        errorCategory: null,
        lastCheckedAt: new Date().toISOString(),
      });
    });

    adapter.on('download-progress', (progress) => {
      if (this.disposed || this.state.status !== 'downloading') return;
      this.state = {
        ...this.state,
        downloadProgress: {
          percent: Math.max(0, Math.min(100, Number(progress.percent) || 0)),
          transferredBytes: Math.max(0, Number(progress.transferredBytes) || 0),
          totalBytes: Math.max(0, Number(progress.totalBytes) || 0),
          bytesPerSecond: Math.max(0, Number(progress.bytesPerSecond) || 0),
        },
      };
      this.emitState();
    });

    adapter.on('update-downloaded', (info) => {
      if (this.disposed) return;
      this.notifiedVersions.add(info.version);
      this.transition('downloaded', {
        availableVersion: info.version,
        releaseNotes: sanitizeReleaseNotes(info.releaseNotes) ?? this.state.releaseNotes,
        releaseDate: info.releaseDate ?? this.state.releaseDate,
        downloadProgress: {
          percent: 100,
          transferredBytes: this.state.downloadProgress?.totalBytes ?? 0,
          totalBytes: this.state.downloadProgress?.totalBytes ?? 0,
          bytesPerSecond: 0,
        },
        error: null,
        errorCategory: null,
      });

      const prefs = this.settingsRepository.get();
      if (prefs.autoInstall && !this.installing) {
        void this.quitAndInstall();
      }
    });

    adapter.on('error', (error) => {
      if (this.disposed || this.state.status === 'installing') return;
      const classified = classifyUpdateError(error);
      logger.warn({ err: error, category: classified.category }, 'Auto-updater error event');
      this.transition('error', {
        error: classified.message,
        errorCategory: classified.category,
        lastCheckedAt: new Date().toISOString(),
        downloadProgress: null,
      });
    });
  }

  private handleUpdateAvailable(info: UpdaterUpdateInfo): void {
    const prefs = this.settingsRepository.get();
    if (!isEligibleUpdateVersion(info.version, this.currentVersion, prefs.channel)) {
      logger.info(
        { candidate: info.version, current: this.currentVersion, channel: prefs.channel },
        'Ignored ineligible update version (downgrade or channel mismatch)',
      );
      this.transition('up-to-date', {
        availableVersion: null,
        releaseNotes: null,
        releaseDate: null,
        downloadProgress: null,
        error: null,
        errorCategory: null,
        lastCheckedAt: new Date().toISOString(),
      });
      return;
    }

    const alreadyNotified = this.notifiedVersions.has(info.version);
    this.notifiedVersions.add(info.version);

    this.transition('available', {
      availableVersion: info.version,
      releaseNotes: sanitizeReleaseNotes(info.releaseNotes),
      releaseDate: info.releaseDate ?? null,
      downloadProgress: null,
      error: null,
      errorCategory: null,
      lastCheckedAt: new Date().toISOString(),
    });

    if (!alreadyNotified && prefs.autoDownload) {
      void this.downloadUpdate();
    }
  }

  private configureScheduler(prefs: UpdatePreferences): void {
    this.clearTimers();
    if (!this.isPackaged || !this.adapter || !prefs.autoCheckEnabled || this.disposed) {
      return;
    }

    this.startupTimer = setTimeout(() => {
      this.startupTimer = null;
      void this.checkForUpdates();
    }, this.startupDelayMs);
    this.startupTimer.unref?.();

    this.intervalTimer = setInterval(() => {
      void this.checkForUpdates();
    }, this.checkIntervalMs);
    this.intervalTimer.unref?.();
  }

  private clearTimers(): void {
    if (this.startupTimer) {
      clearTimeout(this.startupTimer);
      this.startupTimer = null;
    }
    if (this.intervalTimer) {
      clearInterval(this.intervalTimer);
      this.intervalTimer = null;
    }
  }

  private transition(
    nextStatus: UpdateStatus,
    patch: Partial<Omit<UpdateStateSnapshot, 'status' | 'currentVersion' | 'isDevMode' | 'cancellationSupported' | 'codeSigningConfigured'>>,
  ): void {
    if (!canTransitionUpdateStatus(this.state.status, nextStatus)) {
      logger.warn(
        { from: this.state.status, to: nextStatus },
        'Blocked invalid update state transition',
      );
      return;
    }

    this.state = {
      ...this.state,
      ...patch,
      status: nextStatus,
    };
    this.emitState();
  }

  private emitState(): void {
    this.onStateChanged?.(this.getState());
  }
}
