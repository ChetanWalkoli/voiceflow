import Database from 'better-sqlite3';
import { afterEach, describe, expect, it } from 'vitest';
import {
  MigrationError,
  MigrationRunner,
  UnsupportedSchemaVersionError,
} from '../../src/main/database/migration-runner.js';
import type { DatabaseMigration } from '../../src/main/database/migration-types.js';

const openDbs: Database.Database[] = [];

function createMemoryDb(): Database.Database {
  const db = new Database(':memory:');
  openDbs.push(db);
  return db;
}

afterEach(() => {
  while (openDbs.length > 0) {
    const db = openDbs.pop();
    if (db && db.open) {
      db.close();
    }
  }
});

describe('MigrationRunner', () => {
  it('applies migrations in version order and does not re-apply them', () => {
    const db = createMemoryDb();
    const migrations: DatabaseMigration[] = [
      {
        version: 2,
        name: 'second',
        up: (conn) => conn.exec('CREATE TABLE t2 (id INTEGER PRIMARY KEY);'),
      },
      {
        version: 1,
        name: 'first',
        up: (conn) => conn.exec('CREATE TABLE t1 (id INTEGER PRIMARY KEY);'),
      },
    ];

    const runner = new MigrationRunner(migrations);
    const firstRun = runner.run(db);
    const secondRun = runner.run(db);

    expect(firstRun).toEqual([1, 2]);
    expect(secondRun).toEqual([]);

    const rows = db
      .prepare('SELECT version FROM schema_migrations ORDER BY version ASC')
      .all() as { version: number }[];
    expect(rows.map((r) => r.version)).toEqual([1, 2]);
  });

  it('rolls back a failing migration transactionally', () => {
    const db = createMemoryDb();
    const migrations: DatabaseMigration[] = [
      {
        version: 1,
        name: 'failing-migration',
        up: (conn) => {
          conn.exec('CREATE TABLE should_rollback (id INTEGER PRIMARY KEY);');
          throw new Error('forced failure');
        },
      },
    ];

    const runner = new MigrationRunner(migrations);
    expect(() => runner.run(db)).toThrow(MigrationError);

    const tableExists = db
      .prepare(
        "SELECT name FROM sqlite_master WHERE type='table' AND name='should_rollback'",
      )
      .get();
    expect(tableExists).toBeUndefined();

    const applied = db.prepare('SELECT version FROM schema_migrations').all();
    expect(applied).toHaveLength(0);
  });

  it('rejects unsupported future schema versions', () => {
    const db = createMemoryDb();
    db.exec(`
      CREATE TABLE schema_migrations (
        version INTEGER PRIMARY KEY NOT NULL,
        name TEXT NOT NULL,
        applied_at TEXT NOT NULL
      );
      INSERT INTO schema_migrations (version, name, applied_at)
      VALUES (99, 'future-migration', '2030-01-01T00:00:00.000Z');
    `);

    const runner = new MigrationRunner([
      {
        version: 1,
        name: 'initial',
        up: () => undefined,
      },
    ]);

    expect(() => runner.run(db)).toThrow(UnsupportedSchemaVersionError);
  });
});
