import type Database from 'better-sqlite3';
import {
  DEFAULT_COMMAND_DISCOVERY_SETTINGS,
  type CommandAlias,
  type CommandDiscoverySettings,
  type CommandUsageSummary,
  type DeleteCommandAliasResult,
} from '@voiceflow/shared-types';

interface DiscoverySettingsRow {
  contextual_suggestions_enabled: number;
  personal_aliases_enabled: number;
  usage_based_suggestions_enabled: number;
  updated_at: number;
}

interface AliasRow {
  id: string;
  command_id: string;
  phrase: string;
  normalized_phrase: string;
  enabled: number;
  created_at: number;
  updated_at: number;
}

interface UsageRow {
  command_id: string;
  execution_count: number;
  last_executed_at: number;
}

function mapAlias(row: AliasRow): CommandAlias {
  return {
    id: row.id,
    commandId: row.command_id,
    phrase: row.phrase,
    normalizedPhrase: row.normalized_phrase,
    enabled: row.enabled === 1,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

/**
 * Parameterized SQLite repository for command discovery settings, personal
 * aliases, and optional aggregate command execution counters.
 * Never persists raw spoken phrases, transcripts, audio, or external app info.
 */
export class CommandDiscoveryRepository {
  constructor(private readonly db: Database.Database) {}

  getSettings(): CommandDiscoverySettings {
    const row = this.db
      .prepare("SELECT * FROM command_discovery_settings WHERE id = 'default'")
      .get() as DiscoverySettingsRow | undefined;

    if (!row) {
      return {
        ...DEFAULT_COMMAND_DISCOVERY_SETTINGS,
        updatedAt: 0,
      };
    }

    return {
      contextualSuggestionsEnabled: row.contextual_suggestions_enabled === 1,
      personalAliasesEnabled: row.personal_aliases_enabled === 1,
      usageBasedSuggestionsEnabled: row.usage_based_suggestions_enabled === 1,
      updatedAt: row.updated_at,
    };
  }

  saveSettings(settings: CommandDiscoverySettings): CommandDiscoverySettings {
    this.db
      .prepare(
        `INSERT INTO command_discovery_settings (
          id, contextual_suggestions_enabled, personal_aliases_enabled,
          usage_based_suggestions_enabled, updated_at
        ) VALUES ('default', ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          contextual_suggestions_enabled = excluded.contextual_suggestions_enabled,
          personal_aliases_enabled = excluded.personal_aliases_enabled,
          usage_based_suggestions_enabled = excluded.usage_based_suggestions_enabled,
          updated_at = excluded.updated_at`,
      )
      .run(
        settings.contextualSuggestionsEnabled ? 1 : 0,
        settings.personalAliasesEnabled ? 1 : 0,
        settings.usageBasedSuggestionsEnabled ? 1 : 0,
        settings.updatedAt,
      );
    return settings;
  }

  listAliases(): readonly CommandAlias[] {
    const rows = this.db
      .prepare('SELECT * FROM personal_command_aliases ORDER BY updated_at DESC, id DESC')
      .all() as AliasRow[];
    return rows.map(mapAlias);
  }

  getAliasById(id: string): CommandAlias | null {
    const row = this.db
      .prepare('SELECT * FROM personal_command_aliases WHERE id = ?')
      .get(id) as AliasRow | undefined;
    return row ? mapAlias(row) : null;
  }

  findByNormalizedPhrase(normalizedPhrase: string): CommandAlias | null {
    const row = this.db
      .prepare('SELECT * FROM personal_command_aliases WHERE normalized_phrase = ?')
      .get(normalizedPhrase) as AliasRow | undefined;
    return row ? mapAlias(row) : null;
  }

  countAliases(): number {
    const row = this.db
      .prepare('SELECT COUNT(*) AS total FROM personal_command_aliases')
      .get() as { total: number };
    return row.total;
  }

  insertAlias(alias: CommandAlias): CommandAlias {
    this.db
      .prepare(
        `INSERT INTO personal_command_aliases (
          id, command_id, phrase, normalized_phrase, enabled, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        alias.id,
        alias.commandId,
        alias.phrase,
        alias.normalizedPhrase,
        alias.enabled ? 1 : 0,
        alias.createdAt,
        alias.updatedAt,
      );
    return alias;
  }

  updateAlias(alias: CommandAlias): CommandAlias {
    this.db
      .prepare(
        `UPDATE personal_command_aliases SET
          phrase = ?,
          normalized_phrase = ?,
          enabled = ?,
          updated_at = ?
         WHERE id = ?`,
      )
      .run(
        alias.phrase,
        alias.normalizedPhrase,
        alias.enabled ? 1 : 0,
        alias.updatedAt,
        alias.id,
      );
    return alias;
  }

  deleteAlias(id: string): DeleteCommandAliasResult {
    const result = this.db
      .prepare('DELETE FROM personal_command_aliases WHERE id = ?')
      .run(id);
    return { deleted: result.changes > 0, id };
  }

  listUsage(): readonly CommandUsageSummary[] {
    const rows = this.db
      .prepare(
        'SELECT command_id, execution_count, last_executed_at FROM command_usage_aggregates ORDER BY execution_count DESC, command_id ASC',
      )
      .all() as UsageRow[];
    return rows.map((r) => ({
      commandId: r.command_id,
      executionCount: r.execution_count,
      lastExecutedAt: r.last_executed_at,
    }));
  }

  incrementUsage(commandId: string, now: number): void {
    this.db
      .prepare(
        `INSERT INTO command_usage_aggregates (command_id, execution_count, last_executed_at)
         VALUES (?, 1, ?)
         ON CONFLICT(command_id) DO UPDATE SET
           execution_count = execution_count + 1,
           last_executed_at = excluded.last_executed_at`,
      )
      .run(commandId, now);
  }

  clearUsage(): void {
    this.db.prepare('DELETE FROM command_usage_aggregates').run();
  }
}
