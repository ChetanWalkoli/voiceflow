import type { UpdateChannel, UpdateDownloadProgress } from '@voiceflow/shared-types';

export interface UpdaterUpdateInfo {
  readonly version: string;
  readonly releaseNotes?: unknown;
  readonly releaseDate?: string | undefined;
}

export interface AutoUpdaterEventMap {
  'checking-for-update': () => void;
  'update-available': (info: UpdaterUpdateInfo) => void;
  'update-not-available': (info: UpdaterUpdateInfo) => void;
  'download-progress': (progress: UpdateDownloadProgress) => void;
  'update-downloaded': (info: UpdaterUpdateInfo) => void;
  error: (error: unknown) => void;
}

export interface AutoUpdaterAdapter {
  configure(options: {
    readonly channel: UpdateChannel;
    readonly autoDownload: boolean;
    readonly autoInstallOnAppQuit: boolean;
    readonly allowDowngrade: boolean;
  }): void;
  setChannel(channel: UpdateChannel): void;
  checkForUpdates(): Promise<void>;
  downloadUpdate(): Promise<void>;
  quitAndInstall(isSilent: boolean, isForceRunAfter: boolean): void;
  on<K extends keyof AutoUpdaterEventMap>(
    event: K,
    listener: AutoUpdaterEventMap[K],
  ): void;
  removeAllListeners(): void;
}

/**
 * Production adapter wrapping electron-updater's autoUpdater lazily so main-process
 * tests never need Electron or network connectivity.
 */
export async function createElectronUpdaterAdapter(): Promise<AutoUpdaterAdapter> {
  const mod = await import('electron-updater');
  const updater = mod.autoUpdater;

  return {
    configure(options) {
      updater.autoDownload = options.autoDownload;
      updater.autoInstallOnAppQuit = options.autoInstallOnAppQuit;
      updater.allowDowngrade = options.allowDowngrade;
      updater.allowPrerelease = options.channel === 'beta';
      updater.channel = options.channel;
    },
    setChannel(channel) {
      updater.channel = channel;
      updater.allowPrerelease = channel === 'beta';
      // Setting channel in electron-updater defaults allowDowngrade to true; force it false.
      updater.allowDowngrade = false;
    },
    async checkForUpdates() {
      await updater.checkForUpdates();
    },
    async downloadUpdate() {
      await updater.downloadUpdate();
    },
    quitAndInstall(isSilent, isForceRunAfter) {
      updater.quitAndInstall(isSilent, isForceRunAfter);
    },
    on<K extends keyof AutoUpdaterEventMap>(
      event: K,
      listener: AutoUpdaterEventMap[K],
    ) {
      updater.on(event as Parameters<typeof updater.on>[0], listener as never);
    },
    removeAllListeners() {
      updater.removeAllListeners();
    },
  };
}
