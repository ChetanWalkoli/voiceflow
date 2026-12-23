import type Database from 'better-sqlite3';
import { logger } from '../services/logger.js';
import type { DatabaseMigration } from './migration-types.js';

export interface AppliedMigrationRow {
  readonly version: number;
  readonly name: string;
  readonly applied_at: string;
}

export class UnsupportedSchemaVersionError extends Error {
  constructor(
    public readonly currentVersion: number,
    public readonly supportedVersion: number,
  ) {
    super(
      `Database schema version ${currentVersion} is newer than supported version ${supportedVersion}.`,
    );
    this.name = 'UnsupportedSchemaVersionError';
  }
}

export class MigrationError extends Error {
  constructor(
    public readonly version: number,
    public readonly migrationName: string,
    cause: unknown,
  ) {
    super(`Failed to apply database migration ${version} (${migrationName}).`, {
      cause,
    });
    this.name = 'MigrationError';
  }
}

/**
 * Applies versioned SQLite migrations deterministically inside per-migration
 * transactions. Never re-runs applied versions and rejects newer unknown schemas.
 */
export class MigrationRunner {
  private readonly migrations: readonly DatabaseMigration[];

  constructor(migrations: readonly DatabaseMigration[]) {
    this.migrations = [...migrations].sort((a, b) => a.version - b.version);
    this.assertUniqueVersions();
  }

  run(db: Database.Database): readonly number[] {
    db.exec(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        version INTEGER PRIMARY KEY NOT NULL,
        name TEXT NOT NULL,
        applied_at TEXT NOT NULL
      );
    `);

    const appliedRows = db
      .prepare('SELECT version, name, applied_at FROM schema_migrations ORDER BY version ASC')
      .all() as AppliedMigrationRow[];

    const appliedVersions = new Set(appliedRows.map((row) => row.version));
    const latestApplied = appliedRows.at(-1)?.version ?? 0;
    const latestKnown = this.migrations.at(-1)?.version ?? 0;

    if (latestApplied > latestKnown) {
      throw new UnsupportedSchemaVersionError(latestApplied, latestKnown);
    }

    const insertMigration = db.prepare(
      'INSERT INTO schema_migrations (version, name, applied_at) VALUES (?, ?, ?)',
    );

    const newlyApplied: number[] = [];

    for (const migration of this.migrations) {
      if (appliedVersions.has(migration.version)) {
        continue;
      }

      const executeMigration = db.transaction(() => {
        migration.up(db);
        insertMigration.run(migration.version, migration.name, new Date().toISOString());
      });

      try {
        executeMigration();
        newlyApplied.push(migration.version);
        logger.info(
          { version: migration.version, name: migration.name },
          'Database migration applied',
        );
      } catch (error) {
        logger.error(
          { err: error, version: migration.version, name: migration.name },
          'Database migration failed and was rolled back',
        );
        throw new MigrationError(migration.version, migration.name, error);
      }
    }

    return newlyApplied;
  }

  private assertUniqueVersions(): void {
    const seen = new Set<number>();
    for (const migration of this.migrations) {
      if (seen.has(migration.version)) {
        throw new Error(`Duplicate database migration version: ${migration.version}`);
      }
      seen.add(migration.version);
    }
  }
}
