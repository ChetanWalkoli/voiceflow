import Database from 'better-sqlite3';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { MigrationRunner } from '../../src/main/database/migration-runner.js';
import { DATABASE_MIGRATIONS } from '../../src/main/database/migrations/index.js';

describe('DB-01 â€” Full sequential migration chain (001 â†’ 015)', () => {
  let tempDir: string;
  let dbPath: string;

  beforeEach(() => {
    tempDir = mkdtempSync(join(tmpdir(), 'voiceflow-mig-chain-'));
    dbPath = join(tempDir, 'voiceflow.db');
  });

  afterEach(() => {
    rmSync(tempDir, { recursive: true, force: true });
  });

  it('runs migrations 001 â†’ 015 sequentially, is idempotent, and preserves data across reopen', () => {
    const db = new Database(dbPath);
    db.pragma('journal_mode = WAL');
    db.pragma('foreign_keys = ON');

    const runner = new MigrationRunner(DATABASE_MIGRATIONS);
    runner.run(db);
    // Repeated execution must be a safe no-op
    runner.run(db);

    const tables = (
      db
        .prepare("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name ASC")
        .all() as Array<{ name: string }>
    ).map((t) => t.name);

    expect(tables).toContain('app_settings');
    expect(tables).toContain('transcription_history');
    expect(tables).toContain('personal_dictionary');
    expect(tables).toContain('writing_preferences');
    expect(tables).toContain('custom_writing_contexts');
    expect(tables).toContain('conversations');
    expect(tables).toContain('conversation_messages');
    expect(tables).toContain('voice_command_settings');
    expect(tables).toContain('personal_command_aliases');
    expect(tables).toContain('command_usage_aggregates');
    expect(tables).toContain('speech_intelligence_settings');

    // Verify seeded data survives reopen & FK cascade works
    db.prepare(
      `INSERT INTO conversations (id, title, status, model_id, created_at, updated_at)
       VALUES ('c1', 'Test', 'active', 'gemini-3.5-flash-lite', 1, 1)`,
    ).run();
    db.prepare(
      `INSERT INTO conversation_messages (id, conversation_id, role, content, sequence, created_at)
       VALUES ('m1', 'c1', 'user', 'Hello', 1, 1)`,
    ).run();
    db.close();

    const reopened = new Database(dbPath);
    reopened.pragma('foreign_keys = ON');
    try {
      const msgCount = reopened
        .prepare('SELECT COUNT(*) AS count FROM conversation_messages')
        .get() as { count: number };
      expect(msgCount.count).toBe(1);

      reopened.prepare('DELETE FROM conversations WHERE id = ?').run('c1');
      const afterCascade = reopened
        .prepare('SELECT COUNT(*) AS count FROM conversation_messages')
        .get() as { count: number };
      expect(afterCascade.count).toBe(0);
    } finally {
      reopened.close();
    }
  });

  it('upgrades a seeded older DB (v9) through v15 without losing personal_dictionary data', () => {
    const db = new Database(dbPath);
    db.pragma('foreign_keys = ON');
    try {
      const throughV9 = DATABASE_MIGRATIONS.filter((m) => m.version <= 9);
      new MigrationRunner(throughV9).run(db);

      db.prepare(
        `INSERT INTO personal_dictionary (
          id, term, normalized_term, category, aliases_json, enabled, created_at, updated_at
        ) VALUES ('d1', 'Voiceflow', 'voiceflow', 'product', '[]', 1, 1, 1)`,
      ).run();

      // Upgrade remaining migrations 010 â†’ 015
      new MigrationRunner(DATABASE_MIGRATIONS).run(db);

      const dictCount = db
        .prepare('SELECT COUNT(*) AS count FROM personal_dictionary')
        .get() as { count: number };
      expect(dictCount.count).toBe(1);
    } finally {
      db.close();
    }
  });

  it('rolls back cleanly when a migration throws', () => {
    const db = new Database(':memory:');
    try {
      const failing = [
        ...DATABASE_MIGRATIONS,
        {
          version: 99,
          name: 'failing-migration',
          up: (conn: Database.Database) => {
            conn.exec('CREATE TABLE should_rollback (id TEXT PRIMARY KEY)');
            throw new Error('simulated failure');
          },
        },
      ];
      expect(() => new MigrationRunner(failing).run(db)).toThrow(/Failed to apply database migration 99 \(failing-migration\)/);

      const row = db
        .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'should_rollback'")
        .get();
      expect(row).toBeUndefined();
    } finally {
      db.close();
    }
  });
});

