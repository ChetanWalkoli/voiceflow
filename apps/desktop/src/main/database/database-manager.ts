import Database from 'better-sqlite3';
import { logger } from '../services/logger.js';
import {
  createDatabaseConfig,
  ensureDatabaseDirectory,
  type DatabaseConfig,
} from './database-config.js';
import { MigrationRunner } from './migration-runner.js';
import type { DatabaseMigration } from './migration-types.js';
import { DATABASE_MIGRATIONS } from './migrations/index.js';

export interface DatabaseManagerOptions {
  readonly config?: Partial<DatabaseConfig>;
  readonly migrations?: readonly DatabaseMigration[];
}

/**
 * Owns the single SQLite connection for Electron's main process. Ensures the
 * parent directory exists, applies safe pragmas and versioned migrations, and
 * closes cleanly on shutdown without ever destroying a user database on error.
 */
export class DatabaseManager {
  private connection: Database.Database | null = null;
  private readonly configOverride: Partial<DatabaseConfig>;
  private readonly migrationRunner: MigrationRunner;
  private activeFilePath: string | null = null;

  constructor(options: DatabaseManagerOptions = {}) {
    this.configOverride = options.config ?? {};
    this.migrationRunner = new MigrationRunner(
      options.migrations ?? DATABASE_MIGRATIONS,
    );
  }

  isInitialized(): boolean {
    return this.connection !== null && this.connection.open;
  }

  getFilePath(): string | null {
    return this.activeFilePath;
  }

  initialize(): Database.Database {
    if (this.connection && this.connection.open) {
      logger.debug('DatabaseManager already initialized; reusing existing connection');
      return this.connection;
    }

    const defaults = createDatabaseConfig(this.configOverride.filePath);
    const config: DatabaseConfig = {
      filePath: defaults.filePath,
      busyTimeoutMs: this.configOverride.busyTimeoutMs ?? defaults.busyTimeoutMs,
    };

    ensureDatabaseDirectory(config.filePath);

    let db: Database.Database | null = null;
    try {
      db = new Database(config.filePath);
      db.pragma(`busy_timeout = ${Math.max(0, Math.trunc(config.busyTimeoutMs))}`);
      db.pragma('journal_mode = WAL');
      db.pragma('foreign_keys = ON');

      this.migrationRunner.run(db);

      this.connection = db;
      this.activeFilePath = config.filePath;
      logger.info({ filePath: config.filePath }, 'SQLite database initialized');
      return db;
    } catch (error) {
      if (db && db.open) {
        try {
          db.close();
        } catch (closeError) {
          logger.error(
            { err: closeError },
            'Failed closing SQLite database after initialization error',
          );
        }
      }
      logger.error(
        { err: error, filePath: config.filePath },
        'Failed to initialize SQLite database',
      );
      throw error;
    }
  }

  getConnection(): Database.Database {
    if (!this.connection || !this.connection.open) {
      throw new Error('Database connection has not been initialized.');
    }

    return this.connection;
  }

  close(): void {
    const db = this.connection;
    this.connection = null;

    if (!db) {
      return;
    }

    if (db.open) {
      db.close();
      logger.info({ filePath: this.activeFilePath }, 'SQLite database connection closed');
    }
  }
}
