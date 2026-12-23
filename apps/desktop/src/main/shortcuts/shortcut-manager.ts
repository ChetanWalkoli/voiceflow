import { globalShortcut } from 'electron';
import type { ShortcutState, ShortcutStatus } from '@voiceflow/shared-types';
import { isValidElectronAccelerator } from '@voiceflow/shared-schemas';
import { logger } from '../services/logger.js';
import { SHORTCUT_DEFAULTS, SHORTCUT_MESSAGES } from './shortcut-config.js';
import type {
  GlobalShortcutLike,
  ShortcutConfig,
  ShortcutManagerOptions,
  ShortcutUpdateOutcome,
} from './shortcut-types.js';

/**
 * Owns registration, runtime replacement with rollback, conflict reporting,
 * and idempotent cleanup for Voiceflow AI's single global activation shortcut.
 */
export class ShortcutManager {
  private readonly shortcutApi: GlobalShortcutLike;
  private readonly onActivate: () => void;

  private enabled: boolean = SHORTCUT_DEFAULTS.enabled;
  private configuredAccelerator: string = SHORTCUT_DEFAULTS.accelerator;
  private activeAccelerator: string | null = null;
  private state: ShortcutState = 'disabled';
  private error: string | null = null;
  private initialized = false;
  private disposed = false;

  constructor(options: ShortcutManagerOptions) {
    this.onActivate = options.onActivate;
    this.shortcutApi = options.globalShortcutApi ?? globalShortcut;
  }

  getStatus(): ShortcutStatus {
    return {
      enabled: this.enabled,
      configuredAccelerator: this.configuredAccelerator,
      activeAccelerator: this.activeAccelerator,
      state: this.state,
      error: this.error,
    };
  }

  initialize(config: ShortcutConfig): ShortcutUpdateOutcome {
    if (this.disposed) {
      logger.warn('ShortcutManager.initialize() called after dispose');
      return { ok: false, status: this.getStatus() };
    }

    if (this.initialized) {
      logger.debug('ShortcutManager already initialized; skipping duplicate setup');
      return { ok: this.state === 'active' || this.state === 'disabled', status: this.getStatus() };
    }

    this.initialized = true;
    this.enabled = config.enabled;
    this.configuredAccelerator = config.accelerator;

    if (!config.enabled) {
      this.state = 'disabled';
      this.error = null;
      logger.info('Global shortcut disabled by user setting');
      return { ok: true, status: this.getStatus() };
    }

    const result = this.registerShortcut(config.accelerator);
    return result;
  }

  registerShortcut(accelerator: string): ShortcutUpdateOutcome {
    if (this.disposed) {
      return { ok: false, status: this.getStatus() };
    }

    if (!isValidElectronAccelerator(accelerator)) {
      this.state = 'invalid';
      this.error = SHORTCUT_MESSAGES.invalid;
      logger.warn({ accelerator }, 'Rejected invalid global shortcut accelerator');
      return { ok: false, status: this.getStatus() };
    }

    if (this.activeAccelerator === accelerator) {
      this.enabled = true;
      this.configuredAccelerator = accelerator;
      this.state = 'active';
      this.error = null;
      logger.debug({ accelerator }, 'Global shortcut already registered');
      return { ok: true, status: this.getStatus() };
    }

    try {
      const registered = this.shortcutApi.register(accelerator, () => {
        logger.debug({ accelerator }, 'Global activation shortcut triggered');
        this.onActivate();
      });

      if (!registered) {
        this.state = 'conflict';
        this.error = SHORTCUT_MESSAGES.conflict;
        logger.warn(
          { accelerator },
          'Global shortcut registration failed (likely conflict with another app)',
        );
        return { ok: false, status: this.getStatus() };
      }

      this.enabled = true;
      this.configuredAccelerator = accelerator;
      this.activeAccelerator = accelerator;
      this.state = 'active';
      this.error = null;
      logger.info({ accelerator }, 'Global shortcut registered');
      return { ok: true, status: this.getStatus() };
    } catch (error) {
      this.state = 'conflict';
      this.error = SHORTCUT_MESSAGES.registrationError;
      logger.error({ err: error, accelerator }, 'Global shortcut registration threw');
      return { ok: false, status: this.getStatus() };
    }
  }

  unregisterShortcut(): void {
    if (!this.activeAccelerator) {
      return;
    }

    const previous = this.activeAccelerator;
    this.activeAccelerator = null;

    try {
      this.shortcutApi.unregister(previous);
      logger.info({ accelerator: previous }, 'Global shortcut unregistered');
    } catch (error) {
      logger.error({ err: error, accelerator: previous }, 'Failed to unregister shortcut');
    }
  }

  /**
   * Safely updates shortcut enabled state and/or accelerator at runtime.
   * When replacing an active shortcut fails, rolls back to the previous working
   * shortcut so the user is never left without a working activation binding.
   */
  updateConfig(config: ShortcutConfig): ShortcutUpdateOutcome {
    if (this.disposed) {
      return { ok: false, status: this.getStatus() };
    }

    if (!config.enabled) {
      if (!isValidElectronAccelerator(config.accelerator)) {
        return {
          ok: false,
          status: {
            ...this.getStatus(),
            error: SHORTCUT_MESSAGES.invalid,
          },
        };
      }

      this.unregisterShortcut();
      this.enabled = false;
      this.configuredAccelerator = config.accelerator;
      this.state = 'disabled';
      this.error = null;
      logger.info('Global shortcut disabled');
      return { ok: true, status: this.getStatus() };
    }

    if (!isValidElectronAccelerator(config.accelerator)) {
      logger.warn(
        { accelerator: config.accelerator },
        'Rejected invalid shortcut update request',
      );
      return {
        ok: false,
        status: {
          ...this.getStatus(),
          error: SHORTCUT_MESSAGES.invalid,
        },
      };
    }

    // No-op if already active with the exact same accelerator
    if (this.enabled && this.activeAccelerator === config.accelerator) {
      this.state = 'active';
      this.error = null;
      return { ok: true, status: this.getStatus() };
    }

    const previousAccelerator = this.activeAccelerator;
    const previousEnabled = this.enabled;
    const previousConfigured = this.configuredAccelerator;

    if (previousAccelerator) {
      this.unregisterShortcut();
    }

    const outcome = this.registerShortcut(config.accelerator);
    if (outcome.ok) {
      return outcome;
    }

    // Roll back to previous working shortcut when replacement fails
    if (previousEnabled && previousAccelerator) {
      logger.info(
        { previousAccelerator },
        'Rolling back to previous global shortcut after failed update',
      );
      const rollback = this.registerShortcut(previousAccelerator);
      if (rollback.ok) {
        this.configuredAccelerator = previousConfigured;
        return {
          ok: false,
          status: {
            enabled: true,
            configuredAccelerator: previousConfigured,
            activeAccelerator: previousAccelerator,
            state: 'active',
            error: outcome.status.error,
          },
        };
      }
    }

    // Keep previous configured metadata on failed enable/replace
    this.enabled = previousEnabled;
    this.configuredAccelerator = previousConfigured;
    return {
      ok: false,
      status: {
        enabled: previousEnabled,
        configuredAccelerator: previousConfigured,
        activeAccelerator: this.activeAccelerator,
        state: outcome.status.state,
        error: outcome.status.error,
      },
    };
  }

  dispose(): void {
    if (this.disposed) {
      return;
    }

    this.unregisterShortcut();
    this.disposed = true;
    this.state = 'disabled';
    this.error = null;
    logger.info('ShortcutManager disposed');
  }
}
