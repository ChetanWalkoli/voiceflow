import { logger } from '../services/logger.js';

export type CleanupTask = () => void | Promise<void>;

interface RegisteredCleanup {
  readonly name: string;
  readonly task: CleanupTask;
}

/**
 * Coordinates deterministic, idempotent disposal of application-level resources
 * during Electron shutdown. Tasks execute in LIFO order so dependents tear down
 * before the services they rely on.
 */
export class CleanupManager {
  private readonly tasks: RegisteredCleanup[] = [];
  private isRunning = false;
  private hasCompleted = false;

  register(name: string, task: CleanupTask): void {
    if (this.hasCompleted) {
      logger.warn({ task: name }, 'Cleanup task registered after shutdown completed');
      return;
    }

    this.tasks.push({ name, task });
  }

  get size(): number {
    return this.tasks.length;
  }

  get completed(): boolean {
    return this.hasCompleted;
  }

  async run(): Promise<void> {
    if (this.isRunning || this.hasCompleted) {
      logger.debug('Skipping duplicate cleanup execution');
      return;
    }

    this.isRunning = true;
    const pending = [...this.tasks].reverse();

    for (const entry of pending) {
      try {
        await entry.task();
        logger.debug({ task: entry.name }, 'Cleanup task completed');
      } catch (error) {
        logger.error({ err: error, task: entry.name }, 'Cleanup task failed');
      }
    }

    this.tasks.length = 0;
    this.isRunning = false;
    this.hasCompleted = true;
    logger.info('Application cleanup finished');
  }
}
