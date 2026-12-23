import type Database from 'better-sqlite3';

export interface DatabaseMigration {
  readonly version: number;
  readonly name: string;
  readonly up: (db: Database.Database) => void;
}
