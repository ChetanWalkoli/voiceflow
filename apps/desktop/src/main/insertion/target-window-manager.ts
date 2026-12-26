import type { TargetWindowInfo } from '@voiceflow/shared-types';
import { logger } from '../services/logger.js';
import type { Win32BridgeLike } from './win32-bridge.js';

export interface TargetWindowManagerOptions {
  readonly bridge: Win32BridgeLike;
  readonly ownProcessId?: number;
}

/**
 * Tracks and validates the external Windows foreground application targeted for
 * text insertion. Always excludes Voiceflow AI's own process.
 */
export class TargetWindowManager {
  private readonly bridge: Win32BridgeLike;
  private readonly ownProcessId: number;
  private currentTarget: TargetWindowInfo | null = null;

  constructor(options: TargetWindowManagerOptions) {
    this.bridge = options.bridge;
    this.ownProcessId = options.ownProcessId ?? process.pid;
  }

  captureTarget(): TargetWindowInfo | null {
    if (!this.bridge.isSupported()) {
      return null;
    }

    const foreground = this.bridge.getForegroundWindow();
    if (!foreground) {
      return null;
    }

    if (foreground.processId === this.ownProcessId) {
      logger.debug('Ignoring Voiceflow AI window as insertion target');
      return null;
    }

    const target: TargetWindowInfo = {
      handle: foreground.handle,
      title: foreground.title || 'Untitled window',
      processId: foreground.processId,
      capturedAt: new Date().toISOString(),
    };

    this.currentTarget = target;
    logger.info(
      { processId: target.processId, hasTitle: target.title.length > 0 },
      'Text insertion target window captured',
    );
    return target;
  }

  getCurrentTarget(): TargetWindowInfo | null {
    return this.currentTarget;
  }

  isTargetAvailable(target: TargetWindowInfo | null = this.currentTarget): boolean {
    if (!target) {
      return false;
    }
    return this.bridge.isWindowValid(target.handle);
  }

  validateTarget(lockToCaptured: boolean): TargetWindowInfo | null {
    if (lockToCaptured) {
      if (!this.currentTarget || !this.bridge.isWindowValid(this.currentTarget.handle)) {
        return null;
      }
      return this.currentTarget;
    }

    // Dynamic mode: prefer current non-Voiceflow foreground window, else captured
    const foreground = this.bridge.getForegroundWindow();
    if (foreground && foreground.processId !== this.ownProcessId) {
      const target: TargetWindowInfo = {
        handle: foreground.handle,
        title: foreground.title || 'Untitled window',
        processId: foreground.processId,
        capturedAt: new Date().toISOString(),
      };
      this.currentTarget = target;
      return target;
    }

    if (this.currentTarget && this.bridge.isWindowValid(this.currentTarget.handle)) {
      return this.currentTarget;
    }

    return null;
  }

  clearTarget(): void {
    this.currentTarget = null;
  }
}
