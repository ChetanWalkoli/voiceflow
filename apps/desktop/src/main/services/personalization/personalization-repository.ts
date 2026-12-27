import type Database from 'better-sqlite3';
import {
  DEFAULT_WRITING_PREFERENCES,
  type DeleteCustomContextResult,
  type WritingContextDescriptor,
  type WritingFormality,
  type WritingLength,
  type WritingPreferences,
  type WritingPreferenceTone,
  type WritingPreferredLanguage,
  type WritingRule,
  type WritingStyle,
} from '@voiceflow/shared-types';

interface PreferencesRow {
  preferred_language: WritingPreferredLanguage;
  default_tone: WritingPreferenceTone;
  formality: WritingFormality;
  response_length: WritingLength;
  writing_style: WritingStyle;
  personalization_enabled: number;
  application_context_enabled: number;
  default_context_id: string;
  custom_rules_json: string;
  updated_at: number;
}

interface CustomContextRow {
  id: string;
  name: string;
  description: string | null;
  preferred_language: WritingPreferredLanguage;
  tone: WritingPreferenceTone;
  formality: WritingFormality;
  response_length: WritingLength;
  writing_style: WritingStyle;
  custom_instructions: string | null;
  enabled: number;
  created_at: number;
  updated_at: number;
}

function parseRules(json: string): WritingRule[] {
  try {
    const parsed: unknown = JSON.parse(json);
    if (!Array.isArray(parsed)) {
      return [];
    }
    return parsed.filter(
      (item): item is WritingRule =>
        typeof item === 'object' &&
        item !== null &&
        typeof (item as WritingRule).id === 'string' &&
        typeof (item as WritingRule).text === 'string' &&
        typeof (item as WritingRule).enabled === 'boolean',
    );
  } catch {
    return [];
  }
}

function mapCustomContext(row: CustomContextRow): WritingContextDescriptor {
  return {
    id: row.id,
    name: row.name,
    description: row.description ?? '',
    isBuiltIn: false,
    preferredLanguage: row.preferred_language,
    tone: row.tone,
    formality: row.formality,
    responseLength: row.response_length,
    writingStyle: row.writing_style,
    customInstructions: row.custom_instructions,
    enabled: row.enabled === 1,
  };
}

/**
 * Parameterized SQLite repository for local writing preferences and custom
 * writing contexts. Never stores prompts, transcripts, or generated text.
 */
export class PersonalizationRepository {
  constructor(private readonly db: Database.Database) {}

  getPreferences(): WritingPreferences {
    const row = this.db
      .prepare("SELECT * FROM writing_preferences WHERE id = 'default'")
      .get() as PreferencesRow | undefined;

    if (!row) {
      return {
        ...DEFAULT_WRITING_PREFERENCES,
        customRules: [],
        updatedAt: 0,
      };
    }

    return {
      preferredLanguage: row.preferred_language,
      defaultTone: row.default_tone,
      formality: row.formality,
      responseLength: row.response_length,
      writingStyle: row.writing_style,
      personalizationEnabled: row.personalization_enabled === 1,
      applicationContextEnabled: row.application_context_enabled === 1,
      defaultContextId: row.default_context_id,
      customRules: parseRules(row.custom_rules_json),
      updatedAt: row.updated_at,
    };
  }

  savePreferences(prefs: WritingPreferences): WritingPreferences {
    this.db
      .prepare(
        `INSERT INTO writing_preferences (
          id, preferred_language, default_tone, formality, response_length,
          writing_style, personalization_enabled, application_context_enabled,
          default_context_id, custom_rules_json, updated_at
        ) VALUES ('default', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          preferred_language = excluded.preferred_language,
          default_tone = excluded.default_tone,
          formality = excluded.formality,
          response_length = excluded.response_length,
          writing_style = excluded.writing_style,
          personalization_enabled = excluded.personalization_enabled,
          application_context_enabled = excluded.application_context_enabled,
          default_context_id = excluded.default_context_id,
          custom_rules_json = excluded.custom_rules_json,
          updated_at = excluded.updated_at`,
      )
      .run(
        prefs.preferredLanguage,
        prefs.defaultTone,
        prefs.formality,
        prefs.responseLength,
        prefs.writingStyle,
        prefs.personalizationEnabled ? 1 : 0,
        prefs.applicationContextEnabled ? 1 : 0,
        prefs.defaultContextId,
        JSON.stringify(prefs.customRules),
        prefs.updatedAt,
      );

    return prefs;
  }

  listCustomContexts(): readonly WritingContextDescriptor[] {
    const rows = this.db
      .prepare('SELECT * FROM custom_writing_contexts ORDER BY updated_at DESC, id DESC')
      .all() as CustomContextRow[];
    return rows.map(mapCustomContext);
  }

  getCustomContextById(id: string): WritingContextDescriptor | null {
    const row = this.db
      .prepare('SELECT * FROM custom_writing_contexts WHERE id = ?')
      .get(id) as CustomContextRow | undefined;
    return row ? mapCustomContext(row) : null;
  }

  countCustomContexts(): number {
    const row = this.db
      .prepare('SELECT COUNT(*) AS total FROM custom_writing_contexts')
      .get() as { total: number };
    return row.total;
  }

  insertCustomContext(
    context: WritingContextDescriptor,
    now: number,
  ): WritingContextDescriptor {
    this.db
      .prepare(
        `INSERT INTO custom_writing_contexts (
          id, name, description, preferred_language, tone, formality,
          response_length, writing_style, custom_instructions, enabled,
          created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        context.id,
        context.name,
        context.description || null,
        context.preferredLanguage,
        context.tone,
        context.formality,
        context.responseLength,
        context.writingStyle,
        context.customInstructions,
        context.enabled ? 1 : 0,
        now,
        now,
      );
    return context;
  }

  updateCustomContext(
    context: WritingContextDescriptor,
    now: number,
  ): WritingContextDescriptor {
    this.db
      .prepare(
        `UPDATE custom_writing_contexts SET
          name = ?,
          description = ?,
          preferred_language = ?,
          tone = ?,
          formality = ?,
          response_length = ?,
          writing_style = ?,
          custom_instructions = ?,
          enabled = ?,
          updated_at = ?
         WHERE id = ?`,
      )
      .run(
        context.name,
        context.description || null,
        context.preferredLanguage,
        context.tone,
        context.formality,
        context.responseLength,
        context.writingStyle,
        context.customInstructions,
        context.enabled ? 1 : 0,
        now,
        context.id,
      );
    return context;
  }

  deleteCustomContext(id: string): DeleteCustomContextResult {
    const result = this.db
      .prepare('DELETE FROM custom_writing_contexts WHERE id = ?')
      .run(id);
    return { deleted: result.changes > 0, id };
  }
}
