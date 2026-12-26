import type { Session } from 'electron';
import { logger } from '../services/logger.js';

export function isTrustedRendererOrigin(
  requestingOrigin: string,
  allowedDevOrigin: string | null,
): boolean {
  if (!requestingOrigin) {
    return false;
  }

  if (requestingOrigin.startsWith('file://')) {
    return true;
  }

  if (!allowedDevOrigin) {
    return false;
  }

  try {
    return new URL(requestingOrigin).origin === new URL(allowedDevOrigin).origin;
  } catch {
    return false;
  }
}

export function isAudioOnlyMediaRequest(
  permission: string,
  mediaTypes?: readonly string[],
): boolean {
  if (permission !== 'media') {
    return false;
  }

  if (!mediaTypes || mediaTypes.length === 0) {
    return true;
  }

  return mediaTypes.every((type) => type === 'audio');
}

/**
 * Installs a strict Electron session permission policy allowing ONLY audio-only
 * `media` access from trusted app renderer origins. Denies camera/video,
 * geolocation, notifications, clipboard, and any untrusted origin.
 */
export function applyMediaPermissionPolicy(
  targetSession: Session,
  allowedDevOrigin: string | null,
): void {
  targetSession.setPermissionCheckHandler(
    (_webContents, permission, requestingOrigin, details) => {
      const origin = requestingOrigin || details?.requestingUrl || '';
      const mediaTypes =
        details && 'mediaType' in details && details.mediaType
          ? [details.mediaType]
          : undefined;

      const allowed =
        isTrustedRendererOrigin(origin, allowedDevOrigin) &&
        isAudioOnlyMediaRequest(permission, mediaTypes);

      if (!allowed && permission === 'media') {
        logger.warn(
          { permission, origin, mediaTypes },
          'Denied untrusted or non-audio media permission check',
        );
      }

      return allowed;
    },
  );

  targetSession.setPermissionRequestHandler(
    (_webContents, permission, callback, details) => {
      const origin = details?.requestingUrl ?? '';
      const mediaTypes =
        details && 'mediaTypes' in details && Array.isArray(details.mediaTypes)
          ? details.mediaTypes
          : undefined;

      const allowed =
        isTrustedRendererOrigin(origin, allowedDevOrigin) &&
        isAudioOnlyMediaRequest(permission, mediaTypes);

      if (!allowed) {
        logger.warn(
          { permission, origin, mediaTypes },
          'Denied renderer permission request',
        );
      } else {
        logger.info({ origin }, 'Approved audio-only microphone permission request');
      }

      callback(allowed);
    },
  );
}
