import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { app } from 'electron';

export const DATABASE_DIRECTORY_NAME = 'data';
export const DATABASE_FILE_NAME = 'voiceflow.db';

export interface DatabaseConfig {
  readonly filePath: string;
  readonly busyTimeoutMs: number;
}

export function resolveDatabaseFilePath(userDataPath?: string): string {
  const baseDir = userDataPath ?? app.getPath('userData');
  return join(baseDir, DATABASE_DIRECTORY_NAME, DATABASE_FILE_NAME);
}

export function ensureDatabaseDirectory(databaseFilePath: string): void {
  const dir = dirname(databaseFilePath);
  mkdirSync(dir, { recursive: true });
}

export function createDatabaseConfig(filePath?: string): DatabaseConfig {
  return {
    filePath: filePath ?? resolveDatabaseFilePath(),
    busyTimeoutMs: 5000,
  };
}
