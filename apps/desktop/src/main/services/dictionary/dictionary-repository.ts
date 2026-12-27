import type Database from 'better-sqlite3';
import {
  DICTIONARY_LIMITS,
  type DictionaryCategory,
  type DictionaryDeleteResult,
  type DictionaryEntry,
  type DictionaryListQuery,
  type DictionaryPage,
  type DictionaryStats,
} from '@voiceflow/shared-types';

interface DictionaryRow {
  id: string;
  term: string;
  normalized_term: string;
  category: DictionaryCategory;
  description: string | null;
  pronunciation: string | null;
  aliases_json: string;
  preferred_replacement: string | null;
  case_sensitive: number;
  enabled: number;
  created_at: number;
  updated_at: number;
}

interface CountRow {
  total: number;
}

interface CategoryCountRow {
  category: DictionaryCategory;
  total: number;
}

export interface PersistDictionaryEntryRecord {
  readonly id: string;
  readonly term: string;
  readonly normalizedTerm: string;
  readonly category: DictionaryCategory;
  readonly description: string | null;
  readonly pronunciation: string | null;
  readonly aliases: readonly string[];
  readonly preferredReplacement: string | null;
  readonly caseSensitive: boolean;
  readonly enabled: boolean;
  readonly createdAt: number;
  readonly updatedAt: number;
}

function escapeLikePattern(raw: string): string {
  return raw.replaceAll('\\', '\\\\').replaceAll('%', '\\%').replaceAll('_', '\\_');
}

function parseAliases(json: string): string[] {
  try {
    const parsed: unknown = JSON.parse(json);
    if (!Array.isArray(parsed)) {
      return [];
    }
    return parsed.filter((item): item is string => typeof item === 'string');
  } catch {
    return [];
  }
}

function mapRow(row: DictionaryRow): DictionaryEntry {
  return {
    id: row.id,
    term: row.term,
    normalizedTerm: row.normalized_term,
    category: row.category,
    description: row.description,
    pronunciation: row.pronunciation,
    aliases: parseAliases(row.aliases_json),
    preferredReplacement: row.preferred_replacement,
    caseSensitive: row.case_sensitive === 1,
    enabled: row.enabled === 1,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

/**
 * Parameterized SQLite repository for local personal dictionary entries.
 * Never logs dictionary terms, descriptions, or aliases.
 */
export class DictionaryRepository {
  constructor(private readonly db: Database.Database) {}

  countAll(): number {
    const row = this.db
      .prepare('SELECT COUNT(*) AS total FROM personal_dictionary')
      .get() as CountRow;
    return row.total;
  }

  getById(id: string): DictionaryEntry | null {
    const row = this.db
      .prepare('SELECT * FROM personal_dictionary WHERE id = ?')
      .get(id) as DictionaryRow | undefined;
    return row ? mapRow(row) : null;
  }

  findByNormalizedTerm(normalizedTerm: string): DictionaryEntry | null {
    const row = this.db
      .prepare('SELECT * FROM personal_dictionary WHERE normalized_term = ?')
      .get(normalizedTerm) as DictionaryRow | undefined;
    return row ? mapRow(row) : null;
  }

  insert(record: PersistDictionaryEntryRecord): DictionaryEntry {
    this.db
      .prepare(
        `INSERT INTO personal_dictionary (
          id, term, normalized_term, category, description, pronunciation,
          aliases_json, preferred_replacement, case_sensitive, enabled,
          created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        record.id,
        record.term,
        record.normalizedTerm,
        record.category,
        record.description,
        record.pronunciation,
        JSON.stringify(record.aliases),
        record.preferredReplacement,
        record.caseSensitive ? 1 : 0,
        record.enabled ? 1 : 0,
        record.createdAt,
        record.updatedAt,
      );

    return {
      ...record,
      aliases: [...record.aliases],
    };
  }

  update(record: PersistDictionaryEntryRecord): DictionaryEntry {
    this.db
      .prepare(
        `UPDATE personal_dictionary SET
          term = ?,
          normalized_term = ?,
          category = ?,
          description = ?,
          pronunciation = ?,
          aliases_json = ?,
          preferred_replacement = ?,
          case_sensitive = ?,
          enabled = ?,
          updated_at = ?
         WHERE id = ?`,
      )
      .run(
        record.term,
        record.normalizedTerm,
        record.category,
        record.description,
        record.pronunciation,
        JSON.stringify(record.aliases),
        record.preferredReplacement,
        record.caseSensitive ? 1 : 0,
        record.enabled ? 1 : 0,
        record.updatedAt,
        record.id,
      );

    return {
      ...record,
      aliases: [...record.aliases],
    };
  }

  delete(id: string): DictionaryDeleteResult {
    const result = this.db
      .prepare('DELETE FROM personal_dictionary WHERE id = ?')
      .run(id);
    return { deleted: result.changes > 0, id };
  }

  list(query: DictionaryListQuery = {}): DictionaryPage {
    const pageSize = Math.min(
      Math.max(1, query.pageSize ?? DICTIONARY_LIMITS.defaultPageSize),
      DICTIONARY_LIMITS.maxPageSize,
    );
    const page = Math.max(1, query.page ?? 1);
    const offset = (page - 1) * pageSize;

    const whereClauses: string[] = [];
    const params: unknown[] = [];

    if (query.category) {
      whereClauses.push('category = ?');
      params.push(query.category);
    }

    if (typeof query.enabled === 'boolean') {
      whereClauses.push('enabled = ?');
      params.push(query.enabled ? 1 : 0);
    }

    const search = query.query?.trim();
    if (search) {
      const pattern = `%${escapeLikePattern(search)}%`;
      whereClauses.push(
        `(LOWER(term) LIKE LOWER(?) ESCAPE '\\' OR LOWER(aliases_json) LIKE LOWER(?) ESCAPE '\\' OR LOWER(COALESCE(preferred_replacement, '')) LIKE LOWER(?) ESCAPE '\\')`,
      );
      params.push(pattern, pattern, pattern);
    }

    const whereSql =
      whereClauses.length > 0 ? `WHERE ${whereClauses.join(' AND ')}` : '';

    const countRow = this.db
      .prepare(`SELECT COUNT(*) AS total FROM personal_dictionary ${whereSql}`)
      .get(...params) as CountRow;
    const total = countRow.total;

    const rows = this.db
      .prepare(
        `SELECT * FROM personal_dictionary ${whereSql} ORDER BY updated_at DESC, id DESC LIMIT ? OFFSET ?`,
      )
      .all(...params, pageSize, offset) as DictionaryRow[];

    return {
      items: rows.map(mapRow),
      total,
      page,
      pageSize,
      totalPages: total === 0 ? 0 : Math.ceil(total / pageSize),
    };
  }

  listEnabled(limit: number = DICTIONARY_LIMITS.maxEntries): readonly DictionaryEntry[] {
    const rows = this.db
      .prepare(
        `SELECT * FROM personal_dictionary WHERE enabled = 1 ORDER BY updated_at DESC, id DESC LIMIT ?`,
      )
      .all(limit) as DictionaryRow[];
    return rows.map(mapRow);
  }

  listAllForExport(): readonly DictionaryEntry[] {
    const rows = this.db
      .prepare('SELECT * FROM personal_dictionary ORDER BY term COLLATE NOCASE ASC')
      .all() as DictionaryRow[];
    return rows.map(mapRow);
  }

  getStats(): DictionaryStats {
    const totalRow = this.db
      .prepare('SELECT COUNT(*) AS total FROM personal_dictionary')
      .get() as CountRow;
    const enabledRow = this.db
      .prepare('SELECT COUNT(*) AS total FROM personal_dictionary WHERE enabled = 1')
      .get() as CountRow;

    const byCategory: Record<DictionaryCategory, number> = {
      personal: 0,
      technical: 0,
      abbreviation: 0,
      organization: 0,
      product: 0,
      custom: 0,
    };

    const catRows = this.db
      .prepare(
        'SELECT category, COUNT(*) AS total FROM personal_dictionary GROUP BY category',
      )
      .all() as CategoryCountRow[];

    for (const row of catRows) {
      byCategory[row.category] = row.total;
    }

    return {
      total: totalRow.total,
      enabled: enabledRow.total,
      disabled: totalRow.total - enabledRow.total,
      byCategory,
    };
  }
}
