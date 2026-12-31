import type {
  UpdateChannel,
  UpdateErrorCategory,
  UpdateStatus,
} from '@voiceflow/shared-types';

const ALLOWED_TRANSITIONS: Readonly<Record<UpdateStatus, readonly UpdateStatus[]>> = {
  idle: ['checking', 'error'],
  checking: ['up-to-date', 'available', 'error', 'idle'],
  'up-to-date': ['checking', 'error', 'idle'],
  available: ['downloading', 'checking', 'up-to-date', 'error', 'idle'],
  downloading: ['downloaded', 'error', 'available', 'idle'],
  downloaded: ['installing', 'error', 'idle'],
  installing: ['error', 'idle'],
  error: ['checking', 'downloading', 'idle'],
};

export function canTransitionUpdateStatus(
  from: UpdateStatus,
  to: UpdateStatus,
): boolean {
  if (from === to) {
    return true;
  }
  return ALLOWED_TRANSITIONS[from].includes(to);
}

export interface ParsedSemver {
  readonly major: number;
  readonly minor: number;
  readonly patch: number;
  readonly prerelease: readonly string[];
}

const SEMVER_REGEX =
  /^v?(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?(?:\+[0-9A-Za-z.-]+)?$/;

export function parseSemver(version: string): ParsedSemver | null {
  if (typeof version !== 'string') {
    return null;
  }
  const match = SEMVER_REGEX.exec(version.trim());
  if (!match) {
    return null;
  }
  const major = Number(match[1]);
  const minor = Number(match[2]);
  const patch = Number(match[3]);
  if (!Number.isSafeInteger(major) || !Number.isSafeInteger(minor) || !Number.isSafeInteger(patch)) {
    return null;
  }
  const prerelease = match[4] ? match[4].split('.') : [];
  return { major, minor, patch, prerelease };
}

/**
 * Compares two semver strings. Returns:
 *   1 if a > b, -1 if a < b, 0 if equal, or null if either is malformed.
 */
export function compareSemver(a: string, b: string): -1 | 0 | 1 | null {
  const pa = parseSemver(a);
  const pb = parseSemver(b);
  if (!pa || !pb) {
    return null;
  }

  if (pa.major !== pb.major) return pa.major > pb.major ? 1 : -1;
  if (pa.minor !== pb.minor) return pa.minor > pb.minor ? 1 : -1;
  if (pa.patch !== pb.patch) return pa.patch > pb.patch ? 1 : -1;

  if (pa.prerelease.length === 0 && pb.prerelease.length === 0) return 0;
  if (pa.prerelease.length === 0) return 1;
  if (pb.prerelease.length === 0) return -1;

  const len = Math.max(pa.prerelease.length, pb.prerelease.length);
  for (let i = 0; i < len; i++) {
    const ia = pa.prerelease[i];
    const ib = pb.prerelease[i];
    if (ia === undefined) return -1;
    if (ib === undefined) return 1;
    if (ia === ib) continue;

    const na = /^\d+$/.test(ia) ? Number(ia) : null;
    const nb = /^\d+$/.test(ib) ? Number(ib) : null;
    if (na !== null && nb !== null) return na > nb ? 1 : -1;
    if (na !== null) return -1;
    if (nb !== null) return 1;
    return ia > ib ? 1 : -1;
  }

  return 0;
}

/**
 * Validates that a candidate release version is strictly newer than currentVersion
 * and compatible with the selected release channel (stable never accepts prereleases).
 */
export function isEligibleUpdateVersion(
  candidateVersion: string,
  currentVersion: string,
  channel: UpdateChannel,
): boolean {
  const parsed = parseSemver(candidateVersion);
  if (!parsed) {
    return false;
  }
  if (channel === 'stable' && parsed.prerelease.length > 0) {
    return false;
  }
  const cmp = compareSemver(candidateVersion, currentVersion);
  return cmp === 1;
}

/**
 * Normalizes and truncates release notes safely without returning arbitrary HTML or oversized payloads.
 */
export function sanitizeReleaseNotes(raw: unknown): string | null {
  if (typeof raw === 'string') {
    const stripped = raw.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
    return stripped.length > 0 ? stripped.slice(0, 16_000) : null;
  }
  if (Array.isArray(raw)) {
    const parts = raw
      .map((entry) => {
        if (entry && typeof entry === 'object' && 'note' in entry && typeof entry.note === 'string') {
          return entry.note.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
        }
        return '';
      })
      .filter(Boolean);
    const joined = parts.join('\n\n').trim();
    return joined.length > 0 ? joined.slice(0, 16_000) : null;
  }
  return null;
}

export interface ClassifiedUpdateError {
  readonly category: UpdateErrorCategory;
  readonly message: string;
}

/**
 * Converts raw updater/network exceptions into safe user-facing messages
 * without exposing filesystem paths, stack traces, or tokens.
 */
export function classifyUpdateError(error: unknown): ClassifiedUpdateError {
  const raw =
    error instanceof Error
      ? `${error.name} ${error.message}`.toLowerCase()
      : String(error ?? '').toLowerCase();

  if (raw.includes('enotfound') || raw.includes('dns')) {
    return {
      category: 'dns',
      message: 'Unable to reach the update server. Check your internet connection or DNS settings.',
    };
  }
  if (raw.includes('enospc') || raw.includes('disk') || raw.includes('no space')) {
    return {
      category: 'disk-space',
      message: 'Not enough disk space to download the update. Free some space and try again.',
    };
  }
  if (raw.includes('timeout') || raw.includes('etimedout')) {
    return {
      category: 'timeout',
      message: 'The update check timed out. Please try again later.',
    };
  }
  if (raw.includes('signature') || raw.includes('not signed') || raw.includes('publisher')) {
    return {
      category: 'signature-failed',
      message: 'The update signature could not be verified and installation was blocked.',
    };
  }
  if (raw.includes('sha512') || raw.includes('checksum') || raw.includes('integrity')) {
    return {
      category: 'checksum-failed',
      message: 'The downloaded update failed integrity verification and was discarded.',
    };
  }
  if (raw.includes('404') || raw.includes('cannot find latest') || raw.includes('no published versions')) {
    return {
      category: 'metadata-unavailable',
      message: 'Update information is not currently available for this release channel.',
    };
  }
  if (raw.includes('yaml') || raw.includes('invalid version') || raw.includes('malformed')) {
    return {
      category: 'metadata-invalid',
      message: 'Received invalid update metadata from the release server.',
    };
  }
  if (
    raw.includes('offline') ||
    raw.includes('err_internet_disconnected') ||
    raw.includes('econnrefused') ||
    raw.includes('econnreset') ||
    raw.includes('network')
  ) {
    return {
      category: 'offline',
      message: 'Unable to check for updates while offline. Voiceflow AI will continue working normally.',
    };
  }
  return {
    category: 'unknown',
    message: 'An unexpected error occurred while checking or downloading updates. Please try again.',
  };
}
