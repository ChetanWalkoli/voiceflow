import { join } from 'node:path';
import { BrowserWindow, screen } from 'electron';
import {
  IPC_CHANNELS,
  type FloatingWidgetState,
  type FloatingWidgetStatus,
  type SpeechSessionStatus,
  type TextInsertionStatus,
  type ThemeMode,
  type TranscriptSegment,
  type WidgetPosition,
} from '@voiceflow/shared-types';
import { attachNavigationGuards } from '../security/web-security.js';
import { logger } from '../services/logger.js';
import {
  buildFloatingWidgetWindowOptions,
  WIDGET_POSITION_DEBOUNCE_MS,
} from './floating-widget-config.js';
import { resolveWidgetPosition } from './floating-widget-positioning.js';
import type { FloatingWidgetManagerDeps } from './floating-widget-types.js';

const defaultDeps: FloatingWidgetManagerDeps = {
  createBrowserWindow: (options) => new BrowserWindow(options),
  getPreloadPath: () => join(__dirname, '../preload/index.cjs'),
  getWidgetFilePath: () => join(__dirname, '../renderer/widget.html'),
  getDevServerUrl: () => process.env.ELECTRON_RENDERER_URL,
  getDisplayWorkAreas: () => screen.getAllDisplays().map((d) => d.workArea),
  getPrimaryWorkArea: () => screen.getPrimaryDisplay().workArea,
  getSavedPosition: () => null,
  onPositionCommitted: () => undefined,
  onVisibilityChange: () => undefined,
  debounceMs: WIDGET_POSITION_DEBOUNCE_MS,
};

/**
 * Owns creation, visibility, positioning, always-on-top behavior, theme sync,
 * crash recovery, and disposal of Voiceflow AI's floating desktop widget window.
 */
export class FloatingWidgetManager {
  private window: BrowserWindow | null = null;
  private state: FloatingWidgetState = 'idle';
  private error: string | null = null;
  private pendingPositionTimer: ReturnType<typeof setTimeout> | null = null;
  private disposed = false;
  private readonly deps: FloatingWidgetManagerDeps;

  constructor(deps: Partial<FloatingWidgetManagerDeps> = {}) {
    this.deps = { ...defaultDeps, ...deps };
  }

  hasWindow(): boolean {
    return this.window !== null && !this.window.isDestroyed();
  }

  isVisible(): boolean {
    const win = this.window;
    return win !== null && !win.isDestroyed() && win.isVisible();
  }

  getStatus(): FloatingWidgetStatus {
    return {
      visible: this.isVisible(),
      state: this.state,
      error: this.error,
    };
  }

  create(): BrowserWindow | null {
    if (this.disposed) {
      logger.warn('FloatingWidgetManager.create() called after dispose');
      return null;
    }

    if (this.hasWindow() && this.window) {
      logger.debug('Floating widget window already exists; reusing existing instance');
      return this.window;
    }

    try {
      const preloadPath = this.deps.getPreloadPath();
      const devServerUrl = this.deps.getDevServerUrl();
      const position = resolveWidgetPosition(
        this.deps.getSavedPosition(),
        this.deps.getDisplayWorkAreas(),
        this.deps.getPrimaryWorkArea(),
      );

      const window = this.deps.createBrowserWindow(
        buildFloatingWidgetWindowOptions(preloadPath, position),
      );
      window.setAlwaysOnTop(true, 'floating');

      this.window = window;
      this.state = 'idle';
      this.error = null;

      attachNavigationGuards(window, devServerUrl ? new URL(devServerUrl).origin : null);

      window.on('show', () => {
        this.state = 'ready';
        this.deps.onVisibilityChange(true);
      });

      window.on('hide', () => {
        this.state = 'idle';
        this.deps.onVisibilityChange(false);
      });

      window.on('move', () => {
        this.schedulePositionPersist(window);
      });

      window.webContents.on('did-finish-load', () => {
        logger.info('Floating widget renderer loaded');
      });

      window.webContents.on(
        'did-fail-load',
        (_event, errorCode, errorDescription, validatedURL) => {
          this.state = 'unavailable';
          this.error = 'Floating widget failed to load.';
          logger.error(
            { errorCode, errorDescription, url: validatedURL },
            'Floating widget renderer failed to load',
          );
        },
      );

      window.webContents.on('render-process-gone', (_event, details) => {
        this.state = 'unavailable';
        this.error = 'Floating widget stopped unexpectedly.';
        logger.error(
          { reason: details.reason, exitCode: details.exitCode },
          'Floating widget renderer exited unexpectedly',
        );
      });

      window.on('closed', () => {
        this.clearPositionTimer();
        if (this.window === window) {
          this.window = null;
        }
        if (this.state !== 'unavailable') {
          this.state = 'idle';
        }
        this.deps.onVisibilityChange(false);
        logger.info('Floating widget closed');
      });

      this.loadRenderer(window, devServerUrl);
      logger.info({ position }, 'Floating widget window created');
      return window;
    } catch (error) {
      this.window = null;
      this.state = 'unavailable';
      this.error = 'Unable to initialize floating widget.';
      logger.error({ err: error }, 'Failed to create floating widget window');
      return null;
    }
  }

  show(): boolean {
    const win = this.hasWindow() ? this.window : this.create();
    if (!win || win.isDestroyed()) {
      return false;
    }

    const [currentX, currentY] = win.getPosition();
    const safePosition = resolveWidgetPosition(
      typeof currentX === 'number' && typeof currentY === 'number'
        ? { x: currentX, y: currentY }
        : null,
      this.deps.getDisplayWorkAreas(),
      this.deps.getPrimaryWorkArea(),
    );
    if (safePosition.x !== currentX || safePosition.y !== currentY) {
      win.setPosition(safePosition.x, safePosition.y);
    }

    if (!win.isVisible()) {
      win.show();
    }
    win.focus();
    this.state = 'ready';
    this.error = null;
    return true;
  }

  hide(): void {
    if (this.window && !this.window.isDestroyed() && this.window.isVisible()) {
      this.window.hide();
      logger.info('Floating widget hidden');
    }
  }

  toggle(): boolean {
    if (this.isVisible()) {
      this.hide();
      return false;
    }
    return this.show();
  }

  focus(): void {
    if (this.window && !this.window.isDestroyed()) {
      this.window.focus();
    }
  }

  notifyThemeChanged(theme: ThemeMode): void {
    if (
      this.window &&
      !this.window.isDestroyed() &&
      !this.window.webContents.isDestroyed()
    ) {
      this.window.webContents.send(IPC_CHANNELS.WIDGET_THEME_CHANGED, theme);
    }
  }

  sendSpeechTranscript(segment: TranscriptSegment): void {
    if (
      this.window &&
      !this.window.isDestroyed() &&
      !this.window.webContents.isDestroyed()
    ) {
      this.window.webContents.send(IPC_CHANNELS.SPEECH_TRANSCRIPT_EVENT, segment);
    }
  }

  sendSpeechStatus(status: SpeechSessionStatus): void {
    if (
      this.window &&
      !this.window.isDestroyed() &&
      !this.window.webContents.isDestroyed()
    ) {
      this.window.webContents.send(IPC_CHANNELS.SPEECH_STATUS_EVENT, status);
    }
  }

  sendInsertionStatus(status: TextInsertionStatus): void {
    if (
      this.window &&
      !this.window.isDestroyed() &&
      !this.window.webContents.isDestroyed()
    ) {
      this.window.webContents.send(IPC_CHANNELS.INSERTION_STATUS_EVENT, status);
    }
  }

  ensureWithinDisplayBounds(): void {
    const win = this.window;
    if (!win || win.isDestroyed()) {
      return;
    }

    const [x, y] = win.getPosition();
    const safe = resolveWidgetPosition(
      typeof x === 'number' && typeof y === 'number' ? { x, y } : null,
      this.deps.getDisplayWorkAreas(),
      this.deps.getPrimaryWorkArea(),
    );

    if (safe.x !== x || safe.y !== y) {
      win.setPosition(safe.x, safe.y);
      this.deps.onPositionCommitted(safe);
    }
  }

  destroy(): void {
    this.clearPositionTimer();
    const win = this.window;
    this.window = null;

    if (win && !win.isDestroyed()) {
      win.destroy();
      logger.info('Floating widget destroyed');
    }
  }

  dispose(): void {
    if (this.disposed) {
      return;
    }
    this.destroy();
    this.disposed = true;
    logger.info('FloatingWidgetManager disposed');
  }

  private schedulePositionPersist(window: BrowserWindow): void {
    this.clearPositionTimer();
    this.pendingPositionTimer = setTimeout(() => {
      this.pendingPositionTimer = null;
      if (window.isDestroyed()) {
        return;
      }

      const [x, y] = window.getPosition();
      if (typeof x !== 'number' || typeof y !== 'number') {
        return;
      }

      const position: WidgetPosition = {
        x: Math.round(x),
        y: Math.round(y),
      };
      this.deps.onPositionCommitted(position);
    }, this.deps.debounceMs);
  }

  private clearPositionTimer(): void {
    if (this.pendingPositionTimer) {
      clearTimeout(this.pendingPositionTimer);
      this.pendingPositionTimer = null;
    }
  }

  private loadRenderer(window: BrowserWindow, devServerUrl: string | undefined): void {
    const loadPromise = devServerUrl
      ? window.loadURL(`${devServerUrl.replace(/\/$/, '')}/widget.html`)
      : window.loadFile(this.deps.getWidgetFilePath());

    void loadPromise.catch((error: unknown) => {
      this.state = 'unavailable';
      this.error = 'Failed to load floating widget.';
      logger.error({ err: error }, 'Failed to load floating widget renderer');
    });
  }
}
