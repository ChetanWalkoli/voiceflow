import { resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { IpcMainInvokeEvent } from 'electron';

export interface TrustedSenderPolicy {
  readonly allowedDevOrigin: string | null;
  readonly packagedRendererDir: string | null;
  readonly mainWindowOnly?: boolean;
}

function normalizeForComparison(filePath: string): string {
  const resolved = resolve(filePath);
  return process.platform === 'win32' ? resolved.toLowerCase() : resolved;
}

/**
 * Strictly validates that a `file://` URL resolves INSIDE the exact packaged
 * renderer directory. Rejects encoded traversal, sibling prefix tricks
 * (e.g. `renderer-evil/`), and non-file protocols.
 */
export function isTrustedPackagedFileUrl(
  rawUrl: string,
  packagedRendererDir: string,
): boolean {
  if (!rawUrl || !packagedRendererDir) {
    return false;
  }

  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return false;
  }

  if (parsed.protocol !== 'file:') {
    return false;
  }

  let filePath: string;
  try {
    filePath = fileURLToPath(parsed);
  } catch {
    return false;
  }

  const normalizedTarget = normalizeForComparison(filePath);
  const normalizedBase = normalizeForComparison(packagedRendererDir);
  const baseWithSep = normalizedBase.endsWith(sep)
    ? normalizedBase
    : `${normalizedBase}${sep}`;

  return normalizedTarget === normalizedBase || normalizedTarget.startsWith(baseWithSep);
}

/**
 * Validates whether a renderer URL originates from either the explicit dev
 * server origin or the exact packaged renderer directory.
 */
export function isTrustedAppUrl(
  rawUrl: string,
  allowedDevOrigin: string | null,
  packagedRendererDir: string | null,
): boolean {
  if (!rawUrl) {
    return false;
  }

  if (allowedDevOrigin) {
    try {
      const targetOrigin = new URL(rawUrl).origin;
      const devOrigin = new URL(allowedDevOrigin).origin;
      if (targetOrigin === devOrigin) {
        return true;
      }
    } catch {
      return false;
    }
  }

  if (packagedRendererDir) {
    return isTrustedPackagedFileUrl(rawUrl, packagedRendererDir);
  }

  return false;
}

export function isMainWindowUrl(rawUrl: string): boolean {
  try {
    const pathname = new URL(rawUrl).pathname.toLowerCase();
    return !pathname.endsWith('/widget.html');
  } catch {
    return false;
  }
}

/**
 * Throws if an IPC invocation originates from an untrusted sender, unexpected
 * frame, invalid URL, or (when `mainWindowOnly` is set) the floating widget.
 */
export function assertTrustedIpcSender(
  event: Pick<IpcMainInvokeEvent, 'senderFrame'>,
  policy: TrustedSenderPolicy,
): void {
  const frameUrl = event.senderFrame?.url ?? '';
  if (!isTrustedAppUrl(frameUrl, policy.allowedDevOrigin, policy.packagedRendererDir)) {
    throw new Error('Unauthorized IPC sender origin.');
  }
  if (policy.mainWindowOnly && !isMainWindowUrl(frameUrl)) {
    throw new Error('This IPC operation is restricted to the main window.');
  }
}
