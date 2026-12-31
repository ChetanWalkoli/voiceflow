export type UpdateStatus =
  | 'idle'
  | 'checking'
  | 'up-to-date'
  | 'available'
  | 'downloading'
  | 'downloaded'
  | 'installing'
  | 'error';

export type UpdateChannel = 'stable' | 'beta';

export type UpdateErrorCategory =
  | 'offline'
  | 'dns'
  | 'network'
  | 'timeout'
  | 'metadata-invalid'
  | 'metadata-unavailable'
  | 'signature-failed'
  | 'checksum-failed'
  | 'disk-space'
  | 'unsupported-version'
  | 'dev-mode'
  | 'busy'
  | 'install-failed'
  | 'unknown';

export interface UpdateDownloadProgress {
  readonly percent: number;
  readonly transferredBytes: number;
  readonly totalBytes: number;
  readonly bytesPerSecond: number;
}

export interface UpdatePreferences {
  readonly autoCheckEnabled: boolean;
  readonly channel: UpdateChannel;
  readonly notificationsEnabled: boolean;
  readonly autoDownload: boolean;
  readonly autoInstall: boolean;
  readonly updatedAt: string;
}

export interface UpdatePreferencesInput {
  readonly autoCheckEnabled?: boolean | undefined;
  readonly channel?: UpdateChannel | undefined;
  readonly notificationsEnabled?: boolean | undefined;
  readonly autoDownload?: boolean | undefined;
  readonly autoInstall?: boolean | undefined;
}

export const DEFAULT_UPDATE_PREFERENCES: Omit<UpdatePreferences, 'updatedAt'> = {
  autoCheckEnabled: true,
  channel: 'stable',
  notificationsEnabled: true,
  autoDownload: false,
  autoInstall: false,
} as const;

export interface UpdateStateSnapshot {
  readonly status: UpdateStatus;
  readonly currentVersion: string;
  readonly availableVersion: string | null;
  readonly releaseNotes: string | null;
  readonly releaseDate: string | null;
  readonly downloadProgress: UpdateDownloadProgress | null;
  readonly lastCheckedAt: string | null;
  readonly channel: UpdateChannel;
  readonly error: string | null;
  readonly errorCategory: UpdateErrorCategory | null;
  readonly isDevMode: boolean;
  readonly cancellationSupported: boolean;
  readonly codeSigningConfigured: boolean;
}
