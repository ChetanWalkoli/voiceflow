import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { DatabaseManager } from '../../src/main/database/database-manager.js';

const tempDirs: string[] = [];

function makeTempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), 'voiceflow-db-test-'));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir && existsSync(dir)) {
      rmSync(dir, { recursive: true, force: true });
    }
  }
});

describe('DatabaseManager', () => {
  it('creates missing parent directories and initializes a single connection', () => {
    const dir = makeTempDir();
    const dbPath = join(dir, 'nested', 'data', 'voiceflow.db');
    const manager = new DatabaseManager({ config: { filePath: dbPath } });

    const first = manager.initialize();
    const second = manager.initialize();

    expect(existsSync(dbPath)).toBe(true);
    expect(first).toBe(second);
    expect(manager.isInitialized()).toBe(true);
    expect(manager.getConnection()).toBe(first);

    manager.close();
    expect(manager.isInitialized()).toBe(false);
  });

  it('throws when getConnection is called before initialization', () => {
    const manager = new DatabaseManager();
    expect(() => manager.getConnection()).toThrow();
  });

  it('fails safely without deleting an invalid/corrupted database file', () => {
    const dir = makeTempDir();
    const dbPath = join(dir, 'corrupt.db');
    writeFileSync(dbPath, 'not a valid sqlite database file content');

    const manager = new DatabaseManager({ config: { filePath: dbPath } });

    expect(() => manager.initialize()).toThrow();
    expect(existsSync(dbPath)).toBe(true);
    expect(manager.isInitialized()).toBe(false);
  });
});
