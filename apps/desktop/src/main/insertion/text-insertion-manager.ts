import type {
  InsertionState,
  TextInsertionResult,
  TextInsertionStatus,
  TranscriptSegment,
} from '@voiceflow/shared-types';
import { logger } from '../services/logger.js';
import { ClipboardManager } from './clipboard-manager.js';
import type { TargetWindowManager } from './target-window-manager.js';
import type { Win32BridgeLike } from './win32-bridge.js';

export interface TextInsertionSettings {
  readonly autoInsertEnabled: boolean;
  readonly lockTargetWindow: boolean;
  readonly restoreClipboardAfterInsert: boolean;
}

export interface TextInsertionManagerOptions {
  readonly bridge: Win32BridgeLike;
  readonly targetManager: TargetWindowManager;
  readonly clipboardManager?: ClipboardManager;
  readonly getSettings: () => TextInsertionSettings;
  readonly onStatusChanged?: (status: TextInsertionStatus) => void;
  readonly focusDelayMs?: number;
  readonly restoreDelayMs?: number;
}

const MAX_DEDUPE_KEYS = 500;

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Inserts finalized transcript text into the validated Windows target window
 * using in-process Win32 focus + clipboard paste with bounded deduplication.
 *
 * Never logs transcript text or clipboard contents.
 */
export class TextInsertionManager {
  private readonly bridge: Win32BridgeLike;
  private readonly targetManager: TargetWindowManager;
  private readonly clipboardManager: ClipboardManager;
  private readonly getSettings: () => TextInsertionSettings;
  private onStatusChanged: ((status: TextInsertionStatus) => void) | undefined;
  private readonly focusDelayMs: number;
  private readonly restoreDelayMs: number;

  private state: InsertionState = 'idle';
  private lastSentAt: string | null = null;
  private error: string | null = null;
  private activeSessionId: string | null = null;
  private cancelledSessions = new Set<string>();
  private seenKeys: string[] = [];
  private seenKeySet = new Set<string>();
  private insertChain: Promise<void> = Promise.resolve();
  private disposed = false;

  constructor(options: TextInsertionManagerOptions) {
    this.bridge = options.bridge;
    this.targetManager = options.targetManager;
    this.clipboardManager = options.clipboardManager ?? new ClipboardManager();
    this.getSettings = options.getSettings;
    this.onStatusChanged = options.onStatusChanged;
    this.focusDelayMs = options.focusDelayMs ?? 45;
    this.restoreDelayMs = options.restoreDelayMs ?? 120;
  }

  setStatusListener(listener: (status: TextInsertionStatus) => void): void {
    this.onStatusChanged = listener;
  }

  getStatus(): TextInsertionStatus {
    return {
      state: this.state,
      target: this.targetManager.getCurrentTarget(),
      lastSentAt: this.lastSentAt,
      error: this.error,
    };
  }

  beginSession(sessionId: string): void {
    this.activeSessionId = sessionId;
    this.cancelledSessions.delete(sessionId);
  }

  cancelSession(sessionId: string): void {
    this.cancelledSessions.add(sessionId);
    if (this.activeSessionId === sessionId) {
      this.activeSessionId = null;
    }
  }

  endSession(sessionId: string): void {
    if (this.activeSessionId === sessionId) {
      this.activeSessionId = null;
    }
  }

  captureTarget(): TextInsertionStatus {
    const target = this.targetManager.captureTarget();
    if (target) {
      this.setState('target-captured', null);
    } else if (!this.bridge.isSupported()) {
      this.setState(
        'failed',
        'System-wide text insertion is available on Windows x64 only.',
      );
    } else {
      this.setState(
        'target-unavailable',
        'Focus another application before capturing a target window.',
      );
    }
    return this.getStatus();
  }

  clearTarget(): TextInsertionStatus {
    this.targetManager.clearTarget();
    this.setState('idle', null);
    return this.getStatus();
  }

  handleFinalTranscript(segment: TranscriptSegment): Promise<TextInsertionResult> {
    if (!segment.isFinal) {
      return Promise.resolve({
        ok: false,
        status: this.getStatus(),
        errorCode: 'empty-text',
      });
    }

    if (this.cancelledSessions.has(segment.sessionId)) {
      return Promise.resolve({
        ok: false,
        status: this.getStatus(),
        errorCode: 'session-cancelled',
      });
    }

    const dedupeKey = `${segment.sessionId}:${segment.sequence}`;
    if (this.seenKeySet.has(dedupeKey)) {
      return Promise.resolve({
        ok: false,
        status: this.getStatus(),
        errorCode: 'duplicate',
      });
    }

    const trimmed = segment.text.trim();
    if (!trimmed) {
      return Promise.resolve({
        ok: false,
        status: this.getStatus(),
        errorCode: 'empty-text',
      });
    }

    this.recordDedupeKey(dedupeKey);

    let resultPromise!: Promise<TextInsertionResult>;
    this.insertChain = this.insertChain.then(async () => {
      resultPromise = this.insertText(`${trimmed} `);
      await resultPromise;
    });

    return this.insertChain.then(() => resultPromise);
  }

  /**
   * Inserts explicitly user-approved text (e.g., from AI Writing preview)
   * using the existing target validation, clipboard snapshot/restore, and
   * UIPI-safe paste pipeline. Bypasses `autoInsertEnabled` because the user
   * explicitly clicked the insert button.
   */
  async insertApprovedText(rawText: string): Promise<TextInsertionResult> {
    const trimmed = rawText.trim();
    if (!trimmed) {
      return { ok: false, status: this.getStatus(), errorCode: 'empty-text' };
    }

    let resultPromise!: Promise<TextInsertionResult>;
    const run = async () => {
      resultPromise = this.insertText(trimmed, true);
      await resultPromise;
    };
    this.insertChain = this.insertChain.then(run, run);
    return this.insertChain.then(() => resultPromise);
  }

  async insertText(
    text: string,
    bypassAutoInsertCheck = false,
  ): Promise<TextInsertionResult> {
    if (this.disposed) {
      return { ok: false, status: this.getStatus(), errorCode: 'disabled' };
    }

    const settings = this.getSettings();
    if (!bypassAutoInsertCheck && !settings.autoInsertEnabled) {
      this.setState('disabled', null);
      return { ok: false, status: this.getStatus(), errorCode: 'disabled' };
    }

    if (!text) {
      return { ok: false, status: this.getStatus(), errorCode: 'empty-text' };
    }

    if (!this.bridge.isSupported()) {
      this.setState(
        'failed',
        'System-wide text insertion is available on Windows x64 only.',
      );
      return {
        ok: false,
        status: this.getStatus(),
        errorCode: 'platform-unsupported',
      };
    }

    const target = this.targetManager.validateTarget(settings.lockTargetWindow);
    if (!target) {
      this.setState(
        'target-unavailable',
        'Target window is unavailable. Focus your app and recapture.',
      );
      return {
        ok: false,
        status: this.getStatus(),
        errorCode: this.targetManager.getCurrentTarget()
          ? 'target-unavailable'
          : 'no-target',
      };
    }

    let snapshot = null;
    try {
      if (settings.restoreClipboardAfterInsert) {
        snapshot = await this.clipboardManager.snapshot();
      }
      await this.clipboardManager.writeText(text);
    } catch (error) {
      logger.error({ err: error }, 'Clipboard access failed during text insertion');
      this.setState('failed', 'Unable to access the clipboard for text insertion.');
      return { ok: false, status: this.getStatus(), errorCode: 'clipboard-error' };
    }

    this.bridge.focusWindow(target.handle);
    if (this.focusDelayMs > 0) {
      await delay(this.focusDelayMs);
    }

    const sent = this.bridge.sendCtrlV();

    if (snapshot) {
      const capturedSnapshot = snapshot;
      setTimeout(() => {
        void this.clipboardManager
          .restoreIfUnchanged(text, capturedSnapshot)
          .catch((error: unknown) => {
            logger.warn(
              { err: error },
              'Failed to restore previous clipboard contents',
            );
          });
      }, this.restoreDelayMs);
    }

    if (!sent) {
      this.setState(
        'failed',
        'Unable to send paste input. The target app may be running as Administrator (UIPI).',
      );
      return { ok: false, status: this.getStatus(), errorCode: 'input-failed' };
    }

    this.lastSentAt = new Date().toISOString();
    this.setState('sent', null);
    logger.info({ length: text.length }, 'Finalized transcript text sent to target');
    return { ok: true, status: this.getStatus(), errorCode: null };
  }

  dispose(): void {
    this.disposed = true;
    this.activeSessionId = null;
    this.cancelledSessions.clear();
    this.seenKeys = [];
    this.seenKeySet.clear();
    this.onStatusChanged = undefined;
  }

  private recordDedupeKey(key: string): void {
    this.seenKeySet.add(key);
    this.seenKeys.push(key);
    if (this.seenKeys.length > MAX_DEDUPE_KEYS) {
      const evicted = this.seenKeys.shift();
      if (evicted) {
        this.seenKeySet.delete(evicted);
      }
    }
  }

  private setState(state: InsertionState, error: string | null): void {
    this.state = state;
    this.error = error;
    this.onStatusChanged?.(this.getStatus());
  }
}
