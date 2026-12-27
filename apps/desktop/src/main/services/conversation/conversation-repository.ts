import type Database from 'better-sqlite3';
import {
  CONVERSATION_LIMITS,
  DEFAULT_CONVERSATION_SETTINGS,
  type ConversationDeleteResult,
  type ConversationMessage,
  type ConversationMessagePage,
  type ConversationMessageRole,
  type ConversationPage,
  type ConversationSettings,
  type ConversationStatus,
  type ConversationSummary,
  type GeminiModelId,
} from '@voiceflow/shared-types';

interface ConversationRow {
  id: string;
  title: string;
  status: ConversationStatus;
  model_id: GeminiModelId;
  created_at: number;
  updated_at: number;
}

interface ConversationMessageRow {
  id: string;
  conversation_id: string;
  role: ConversationMessageRole;
  content: string;
  sequence: number;
  created_at: number;
}

interface ConversationSettingsRow {
  tts_enabled: number;
  tts_voice_uri: string | null;
  tts_rate: number;
  tts_pitch: number;
  updated_at: number;
}

function escapeLikePattern(query: string): string {
  return query.replaceAll('\\', '\\\\').replaceAll('%', '\\%').replaceAll('_', '\\_');
}

function mapConversation(row: ConversationRow): ConversationSummary {
  return {
    id: row.id,
    title: row.title,
    status: row.status,
    modelId: row.model_id,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapMessage(row: ConversationMessageRow): ConversationMessage {
  return {
    id: row.id,
    conversationId: row.conversation_id,
    role: row.role,
    content: row.content,
    sequence: row.sequence,
    createdAt: row.created_at,
  };
}

/**
 * Parameterized SQLite repository for AI Voice Conversations and TTS settings.
 * Never persists raw microphone audio or temporary streaming buffers.
 */
export class ConversationRepository {
  constructor(private readonly db: Database.Database) {}

  listConversations(options: {
    readonly search?: string | undefined;
    readonly page?: number | undefined;
    readonly pageSize?: number | undefined;
  } = {}): ConversationPage {
    const page = Math.max(1, options.page ?? 1);
    const pageSize = Math.min(
      CONVERSATION_LIMITS.maxPageSize,
      Math.max(1, options.pageSize ?? CONVERSATION_LIMITS.defaultPageSize),
    );
    const offset = (page - 1) * pageSize;
    const trimmedSearch = options.search?.trim() ?? '';

    if (trimmedSearch.length > 0) {
      const pattern = `%${escapeLikePattern(trimmedSearch)}%`;
      const countRow = this.db
        .prepare(
          "SELECT COUNT(*) AS total FROM conversations WHERE title LIKE ? ESCAPE '\\'",
        )
        .get(pattern) as { total: number };
      const rows = this.db
        .prepare(
          `SELECT * FROM conversations
           WHERE title LIKE ? ESCAPE '\\'
           ORDER BY updated_at DESC, id DESC
           LIMIT ? OFFSET ?`,
        )
        .all(pattern, pageSize, offset) as ConversationRow[];

      return {
        items: rows.map(mapConversation),
        total: countRow.total,
        page,
        pageSize,
        totalPages: countRow.total === 0 ? 0 : Math.ceil(countRow.total / pageSize),
      };
    }

    const countRow = this.db
      .prepare('SELECT COUNT(*) AS total FROM conversations')
      .get() as { total: number };
    const rows = this.db
      .prepare(
        `SELECT * FROM conversations
         ORDER BY updated_at DESC, id DESC
         LIMIT ? OFFSET ?`,
      )
      .all(pageSize, offset) as ConversationRow[];

    return {
      items: rows.map(mapConversation),
      total: countRow.total,
      page,
      pageSize,
      totalPages: countRow.total === 0 ? 0 : Math.ceil(countRow.total / pageSize),
    };
  }

  getConversationById(id: string): ConversationSummary | null {
    const row = this.db
      .prepare('SELECT * FROM conversations WHERE id = ?')
      .get(id) as ConversationRow | undefined;
    return row ? mapConversation(row) : null;
  }

  createConversation(conversation: ConversationSummary): ConversationSummary {
    this.db
      .prepare(
        `INSERT INTO conversations (id, title, status, model_id, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?)`,
      )
      .run(
        conversation.id,
        conversation.title,
        conversation.status,
        conversation.modelId,
        conversation.createdAt,
        conversation.updatedAt,
      );
    return conversation;
  }

  renameConversation(id: string, title: string, updatedAt: number): ConversationSummary | null {
    const result = this.db
      .prepare('UPDATE conversations SET title = ?, updated_at = ? WHERE id = ?')
      .run(title, updatedAt, id);
    if (result.changes === 0) {
      return null;
    }
    return this.getConversationById(id);
  }

  deleteConversation(id: string): ConversationDeleteResult {
    const result = this.db.prepare('DELETE FROM conversations WHERE id = ?').run(id);
    return { deleted: result.changes > 0, id };
  }

  getMessages(options: {
    readonly conversationId: string;
    readonly page?: number | undefined;
    readonly pageSize?: number | undefined;
  }): ConversationMessagePage {
    const page = Math.max(1, options.page ?? 1);
    const pageSize = Math.min(
      CONVERSATION_LIMITS.maxPageSize,
      Math.max(1, options.pageSize ?? 50),
    );
    const offset = (page - 1) * pageSize;

    const countRow = this.db
      .prepare(
        'SELECT COUNT(*) AS total FROM conversation_messages WHERE conversation_id = ?',
      )
      .get(options.conversationId) as { total: number };

    const rows = this.db
      .prepare(
        `SELECT * FROM conversation_messages
         WHERE conversation_id = ?
         ORDER BY sequence ASC
         LIMIT ? OFFSET ?`,
      )
      .all(options.conversationId, pageSize, offset) as ConversationMessageRow[];

    return {
      items: rows.map(mapMessage),
      total: countRow.total,
      page,
      pageSize,
      totalPages: countRow.total === 0 ? 0 : Math.ceil(countRow.total / pageSize),
    };
  }

  getRecentMessages(conversationId: string, limit: number): readonly ConversationMessage[] {
    const rows = this.db
      .prepare(
        `SELECT * FROM (
           SELECT * FROM conversation_messages
           WHERE conversation_id = ?
           ORDER BY sequence DESC
           LIMIT ?
         ) ORDER BY sequence ASC`,
      )
      .all(conversationId, limit) as ConversationMessageRow[];
    return rows.map(mapMessage);
  }

  appendMessage(params: {
    readonly id: string;
    readonly conversationId: string;
    readonly role: ConversationMessageRole;
    readonly content: string;
    readonly createdAt: number;
    readonly updateTitleIfDefault?: string | undefined;
  }): ConversationMessage {
    const tx = this.db.transaction(() => {
      const seqRow = this.db
        .prepare(
          'SELECT COALESCE(MAX(sequence), 0) AS maxSeq FROM conversation_messages WHERE conversation_id = ?',
        )
        .get(params.conversationId) as { maxSeq: number };
      const nextSequence = seqRow.maxSeq + 1;

      this.db
        .prepare(
          `INSERT INTO conversation_messages (id, conversation_id, role, content, sequence, created_at)
           VALUES (?, ?, ?, ?, ?, ?)`,
        )
        .run(
          params.id,
          params.conversationId,
          params.role,
          params.content,
          nextSequence,
          params.createdAt,
        );

      if (params.updateTitleIfDefault) {
        this.db
          .prepare(
            "UPDATE conversations SET title = ?, updated_at = ? WHERE id = ? AND title = 'New Conversation'",
          )
          .run(params.updateTitleIfDefault, params.createdAt, params.conversationId);
      }

      this.db
        .prepare('UPDATE conversations SET updated_at = ? WHERE id = ?')
        .run(params.createdAt, params.conversationId);

      return {
        id: params.id,
        conversationId: params.conversationId,
        role: params.role,
        content: params.content,
        sequence: nextSequence,
        createdAt: params.createdAt,
      };
    });

    return tx();
  }

  deleteMessage(id: string): ConversationDeleteResult {
    const result = this.db
      .prepare('DELETE FROM conversation_messages WHERE id = ?')
      .run(id);
    return { deleted: result.changes > 0, id };
  }

  getSettings(): ConversationSettings {
    const row = this.db
      .prepare("SELECT * FROM conversation_settings WHERE id = 'default'")
      .get() as ConversationSettingsRow | undefined;

    if (!row) {
      return {
        ...DEFAULT_CONVERSATION_SETTINGS,
        updatedAt: 0,
      };
    }

    return {
      ttsEnabled: row.tts_enabled === 1,
      ttsVoiceUri: row.tts_voice_uri,
      ttsRate: row.tts_rate,
      ttsPitch: row.tts_pitch,
      updatedAt: row.updated_at,
    };
  }

  saveSettings(settings: ConversationSettings): ConversationSettings {
    this.db
      .prepare(
        `INSERT INTO conversation_settings (id, tts_enabled, tts_voice_uri, tts_rate, tts_pitch, updated_at)
         VALUES ('default', ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           tts_enabled = excluded.tts_enabled,
           tts_voice_uri = excluded.tts_voice_uri,
           tts_rate = excluded.tts_rate,
           tts_pitch = excluded.tts_pitch,
           updated_at = excluded.updated_at`,
      )
      .run(
        settings.ttsEnabled ? 1 : 0,
        settings.ttsVoiceUri,
        settings.ttsRate,
        settings.ttsPitch,
        settings.updatedAt,
      );
    return settings;
  }
}
