import type Database from 'better-sqlite3';
import {
  HISTORY_DEFAULTS,
  type DeleteTranscriptionResult,
  type SpeechLanguage,
  type TranscriptionHistoryDetail,
  type TranscriptionHistoryItem,
  type TranscriptionHistoryPage,
} from '@voiceflow/shared-types';

export interface InsertTranscriptionInput {
  readonly id: string;
  readonly sessionId: string;
  readonly sequence: number;
  readonly text: string;
  readonly language: SpeechLanguage;
  readonly createdAt: number;
  readonly updatedAt: number;
}

interface TranscriptionRow {
  id: string;
  session_id: string;
  sequence: number;
  text: string;
  language: SpeechLanguage;
  created_at: number;
  updated_at: number;
}

interface CountRow {
  total: number;
}

function escapeLikePattern(raw: string): string {
  return raw.replaceAll('\\', '\\\\').replaceAll('%', '\\%').replaceAll('_', '\\_');
}

function buildPreview(text: string): string {
  const normalized = text.replace(/\s+/g, ' ').trim();
  if (normalized.length <= HISTORY_DEFAULTS.previewLength) {
    return normalized;
  }
  return `${normalized.slice(0, HISTORY_DEFAULTS.previewLength - 1).trimEnd()}…`;
}

function mapItem(row: TranscriptionRow): TranscriptionHistoryItem {
  return {
    id: row.id,
    sessionId: row.session_id,
    sequence: row.sequence,
    preview: buildPreview(row.text),
    textLength: row.text.length,
    language: row.language,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapDetail(row: TranscriptionRow): TranscriptionHistoryDetail {
  return {
    id: row.id,
    sessionId: row.session_id,
    sequence: row.sequence,
    text: row.text,
    language: row.language,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

/**
 * Parameterized SQLite repository for finalized transcription segments.
 * Transcript text is never logged.
 */
export class TranscriptionRepository {
  constructor(private readonly db: Database.Database) {}

  insert(input: InsertTranscriptionInput): TranscriptionHistoryDetail | null {
    const trimmed = input.text.trim();
    if (!trimmed) {
      return null;
    }

    const result = this.db
      .prepare(
        `
        INSERT OR IGNORE INTO transcription_history
          (id, session_id, sequence, text, language, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `,
      )
      .run(
        input.id,
        input.sessionId,
        input.sequence,
        trimmed,
        input.language,
        input.createdAt,
        input.updatedAt,
      );

    if (result.changes === 0) {
      return null;
    }

    return {
      id: input.id,
      sessionId: input.sessionId,
      sequence: input.sequence,
      text: trimmed,
      language: input.language,
      createdAt: input.createdAt,
      updatedAt: input.updatedAt,
    };
  }

  getPage(options: { page?: number | undefined; pageSize?: number | undefined } = {}): TranscriptionHistoryPage {
    const pageSize = Math.min(
      Math.max(1, options.pageSize ?? HISTORY_DEFAULTS.pageSize),
      HISTORY_DEFAULTS.maxPageSize,
    );
    const page = Math.max(1, options.page ?? HISTORY_DEFAULTS.page);
    const offset = (page - 1) * pageSize;

    const countRow = this.db
      .prepare('SELECT COUNT(*) AS total FROM transcription_history')
      .get() as CountRow;
    const total = countRow.total;

    const rows = this.db
      .prepare(
        `
        SELECT id, session_id, sequence, text, language, created_at, updated_at
        FROM transcription_history
        ORDER BY created_at DESC, id DESC
        LIMIT ? OFFSET ?
      `,
      )
      .all(pageSize, offset) as TranscriptionRow[];

    return {
      items: rows.map(mapItem),
      total,
      page,
      pageSize,
      totalPages: total === 0 ? 0 : Math.ceil(total / pageSize),
    };
  }

  search(options: {
    query: string;
    page?: number | undefined;
    pageSize?: number | undefined;
  }): TranscriptionHistoryPage {
    const trimmed = options.query.trim();
    if (!trimmed) {
      return this.getPage({ page: options.page, pageSize: options.pageSize });
    }

    const pageSize = Math.min(
      Math.max(1, options.pageSize ?? HISTORY_DEFAULTS.pageSize),
      HISTORY_DEFAULTS.maxPageSize,
    );
    const page = Math.max(1, options.page ?? HISTORY_DEFAULTS.page);
    const offset = (page - 1) * pageSize;
    const pattern = `%${escapeLikePattern(trimmed)}%`;

    const countRow = this.db
      .prepare(
        `
        SELECT COUNT(*) AS total
        FROM transcription_history
        WHERE LOWER(text) LIKE LOWER(?) ESCAPE '\\'
      `,
      )
      .get(pattern) as CountRow;
    const total = countRow.total;

    const rows = this.db
      .prepare(
        `
        SELECT id, session_id, sequence, text, language, created_at, updated_at
        FROM transcription_history
        WHERE LOWER(text) LIKE LOWER(?) ESCAPE '\\'
        ORDER BY created_at DESC, id DESC
        LIMIT ? OFFSET ?
      `,
      )
      .all(pattern, pageSize, offset) as TranscriptionRow[];

    return {
      items: rows.map(mapItem),
      total,
      page,
      pageSize,
      totalPages: total === 0 ? 0 : Math.ceil(total / pageSize),
    };
  }

  getById(id: string): TranscriptionHistoryDetail | null {
    const row = this.db
      .prepare(
        `
        SELECT id, session_id, sequence, text, language, created_at, updated_at
        FROM transcription_history
        WHERE id = ?
      `,
      )
      .get(id) as TranscriptionRow | undefined;

    return row ? mapDetail(row) : null;
  }

  delete(id: string): DeleteTranscriptionResult {
    const result = this.db
      .prepare('DELETE FROM transcription_history WHERE id = ?')
      .run(id);

    return {
      deleted: result.changes > 0,
      id,
    };
  }
}
