import type { ApplicationCategory } from '@voiceflow/shared-types';
import { categorizeExecutable } from './app-categorizer.js';

export interface AppMetadataTargetSource {
  readonly getCurrentTarget: () => { readonly handle: string; readonly processId: number } | null;
  readonly isTargetAvailable: () => boolean;
}

export interface ProcessBasenameLookup {
  readonly getProcessBasename?: (processId: number) => string | null;
}

export interface AppMetadataProviderOptions {
  readonly targetManager: AppMetadataTargetSource;
  readonly bridge: ProcessBasenameLookup;
  readonly ownProcessId?: number;
}

/**
 * Resolves ONLY the local application category for the last explicitly
 * captured external target window. Never polls in the background, never reads
 * window titles, and never returns full executable paths or PIDs to the renderer.
 */
export class WindowsAppMetadataProvider {
  private readonly targetManager: AppMetadataTargetSource;
  private readonly bridge: ProcessBasenameLookup;
  private readonly ownProcessId: number;

  constructor(options: AppMetadataProviderOptions) {
    this.targetManager = options.targetManager;
    this.bridge = options.bridge;
    this.ownProcessId = options.ownProcessId ?? process.pid;
  }

  detectCategory(): ApplicationCategory | null {
    try {
      const target = this.targetManager.getCurrentTarget();
      if (!target || target.processId <= 0 || target.processId === this.ownProcessId) {
        return null;
      }
      if (!this.targetManager.isTargetAvailable()) {
        return null;
      }
      const basename = this.bridge.getProcessBasename?.(target.processId) ?? null;
      if (!basename) {
        return null;
      }
      return categorizeExecutable(basename);
    } catch {
      return null;
    }
  }
}
