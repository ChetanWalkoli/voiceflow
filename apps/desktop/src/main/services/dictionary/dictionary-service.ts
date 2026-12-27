import { randomUUID } from 'node:crypto';
import { readFileSync, renameSync, statSync, writeFileSync } from 'node:fs';
import { dialog } from 'electron';
import {
  DICTIONARY_LIMITS,
  type CreateDictionaryEntryInput,
  type DictionaryDeleteResult,
  type DictionaryEntry,
  type DictionaryExportPayload,
  type DictionaryImportResult,
  type DictionaryListQuery,
  type DictionaryPage,
  type DictionaryStats,
  type UpdateDictionaryEntryInput,
} from '@voiceflow/shared-types';
import {
  CreateDictionaryEntrySchema,
  DictionaryExportPayloadSchema,
  UpdateDictionaryEntrySchema,
} from '@voiceflow/shared-schemas';
import { logger } from '../logger.js';
import {
  buildDeepgramKeyterms,
  buildGeminiTerminologyBlock,
  buildWhisperPrompt,
} from './dictionary-context-builder.js';
import {
  normalizeAliases,
  normalizeDictionaryTerm,
} from './dictionary-normalizer.js';
import type { DictionaryRepository } from './dictionary-repository.js';

export interface DictionaryDialogDeps {
  readonly showSaveDialog: (options: Electron.SaveDialogOptions) => Promise<Electron.SaveDialogReturnValue>;
  readonly showOpenDialog: (options: Electron.OpenDialogOptions) => Promise<Electron.OpenDialogReturnValue>;
}

/**
 * Coordinates local Personal Dictionary CRUD, duplicate prevention, bounds
 * enforcement, controlled JSON import/export via native dialogs, and bounded
 * provider vocabulary context building. Never logs dictionary contents.
 */
export class DictionaryService {
  private readonly repository: DictionaryRepository;
  private readonly dialogs: DictionaryDialogDeps;

  constructor(
    repository: DictionaryRepository,
    dialogs: DictionaryDialogDeps = dialog,
  ) {
    this.repository = repository;
    this.dialogs = dialogs;
  }

  list(query: DictionaryListQuery = {}): DictionaryPage {
    return this.repository.list(query);
  }

  getById(id: string): DictionaryEntry | null {
    return this.repository.getById(id);
  }

  getStats(): DictionaryStats {
    return this.repository.getStats();
  }

  add(rawInput: CreateDictionaryEntryInput): DictionaryEntry {
    const input = CreateDictionaryEntrySchema.parse(rawInput);
    if (this.repository.countAll() >= DICTIONARY_LIMITS.maxEntries) {
      throw new Error(
        `Personal dictionary limit reached (${DICTIONARY_LIMITS.maxEntries} entries).`,
      );
    }

    const caseSensitive = input.caseSensitive ?? false;
    const normalizedTerm = normalizeDictionaryTerm(input.term, caseSensitive);
    if (this.repository.findByNormalizedTerm(normalizedTerm)) {
      throw new Error('This term already exists in your personal dictionary.');
    }

    const now = Date.now();
    const created = this.repository.insert({
      id: randomUUID(),
      term: input.term.normalize('NFC').trim(),
      normalizedTerm,
      category: input.category ?? 'custom',
      description: input.description ?? null,
      pronunciation: input.pronunciation ?? null,
      aliases: normalizeAliases(input.aliases, input.term, caseSensitive),
      preferredReplacement: input.preferredReplacement ?? null,
      caseSensitive,
      enabled: input.enabled ?? true,
      createdAt: now,
      updatedAt: now,
    });

    logger.debug({ id: created.id, category: created.category }, 'Dictionary entry added');
    return created;
  }

  update(rawInput: UpdateDictionaryEntryInput): DictionaryEntry {
    const input = UpdateDictionaryEntrySchema.parse(rawInput);
    const existing = this.repository.getById(input.id);
    if (!existing) {
      throw new Error('Dictionary entry not found.');
    }

    const nextTerm = (input.term ?? existing.term).normalize('NFC').trim();
    const nextCaseSensitive = input.caseSensitive ?? existing.caseSensitive;
    const nextNormalized = normalizeDictionaryTerm(nextTerm, nextCaseSensitive);

    const conflict = this.repository.findByNormalizedTerm(nextNormalized);
    if (conflict && conflict.id !== existing.id) {
      throw new Error('Another dictionary entry already uses this term.');
    }

    const updated = this.repository.update({
      id: existing.id,
      term: nextTerm,
      normalizedTerm: nextNormalized,
      category: input.category ?? existing.category,
      description:
        input.description !== undefined ? input.description : existing.description,
      pronunciation:
        input.pronunciation !== undefined
          ? input.pronunciation
          : existing.pronunciation,
      aliases: normalizeAliases(
        input.aliases ?? existing.aliases,
        nextTerm,
        nextCaseSensitive,
      ),
      preferredReplacement:
        input.preferredReplacement !== undefined
          ? input.preferredReplacement
          : existing.preferredReplacement,
      caseSensitive: nextCaseSensitive,
      enabled: input.enabled ?? existing.enabled,
      createdAt: existing.createdAt,
      updatedAt: Date.now(),
    });

    logger.debug({ id: updated.id }, 'Dictionary entry updated');
    return updated;
  }

  delete(id: string): DictionaryDeleteResult {
    const result = this.repository.delete(id);
    if (result.deleted) {
      logger.debug({ id }, 'Dictionary entry deleted');
    }
    return result;
  }

  getDeepgramKeyterms(maxTerms?: number): string[] {
    return buildDeepgramKeyterms(this.repository.listEnabled(), maxTerms);
  }

  getWhisperPrompt(maxTerms?: number, maxChars?: number): string {
    return buildWhisperPrompt(this.repository.listEnabled(), maxTerms, maxChars);
  }

  getGeminiTerminologyBlock(maxTerms?: number): string {
    return buildGeminiTerminologyBlock(this.repository.listEnabled(), maxTerms);
  }

  async exportToFile(): Promise<{
    readonly ok: boolean;
    readonly cancelled: boolean;
    readonly error: string | null;
  }> {
    try {
      const dialogResult = await this.dialogs.showSaveDialog({
        title: 'Export Personal Dictionary',
        defaultPath: 'voiceflow-dictionary.json',
        filters: [{ name: 'JSON Files', extensions: ['json'] }],
      });

      if (dialogResult.canceled || !dialogResult.filePath) {
        return { ok: false, cancelled: true, error: null };
      }

      const entries = this.repository.listAllForExport();
      const payload: DictionaryExportPayload = {
        schemaVersion: DICTIONARY_LIMITS.exportSchemaVersion,
        exportedAt: new Date().toISOString(),
        entries: entries.map((e) => ({
          term: e.term,
          category: e.category,
          description: e.description,
          pronunciation: e.pronunciation,
          aliases: [...e.aliases],
          preferredReplacement: e.preferredReplacement,
          caseSensitive: e.caseSensitive,
          enabled: e.enabled,
        })),
      };

      const tempPath = `${dialogResult.filePath}.tmp`;
      writeFileSync(tempPath, JSON.stringify(payload, null, 2), 'utf8');
      renameSync(tempPath, dialogResult.filePath);
      logger.info({ count: entries.length }, 'Personal dictionary exported');
      return { ok: true, cancelled: false, error: null };
    } catch {
      logger.error('Failed to export personal dictionary');
      return {
        ok: false,
        cancelled: false,
        error: 'Unable to export dictionary file.',
      };
    }
  }

  async importFromFile(): Promise<DictionaryImportResult> {
    try {
      const dialogResult = await this.dialogs.showOpenDialog({
        title: 'Import Personal Dictionary',
        properties: ['openFile'],
        filters: [{ name: 'JSON Files', extensions: ['json'] }],
      });

      const filePath = dialogResult.filePaths[0];
      if (dialogResult.canceled || !filePath) {
        return {
          ok: false,
          cancelled: true,
          imported: 0,
          skippedDuplicates: 0,
          invalidCount: 0,
          error: null,
        };
      }

      const maxImportBytes = 2 * 1024 * 1024; // 2 MB cap
      if (statSync(filePath).size > maxImportBytes) {
        return {
          ok: false,
          cancelled: false,
          imported: 0,
          skippedDuplicates: 0,
          invalidCount: 0,
          error: 'Dictionary import file exceeds the 2 MB limit.',
        };
      }

      const raw = readFileSync(filePath, 'utf8');
      const parsedJson: unknown = JSON.parse(raw);
      return this.importPayload(parsedJson);
    } catch {
      logger.warn('Failed to import personal dictionary file');
      return {
        ok: false,
        cancelled: false,
        imported: 0,
        skippedDuplicates: 0,
        invalidCount: 0,
        error: 'Selected file is not a valid Voiceflow dictionary JSON export.',
      };
    }
  }

  importPayload(rawJson: unknown): DictionaryImportResult {
    const parsed = DictionaryExportPayloadSchema.safeParse(rawJson);
    if (!parsed.success) {
      return {
        ok: false,
        cancelled: false,
        imported: 0,
        skippedDuplicates: 0,
        invalidCount: 0,
        error: 'Dictionary export schema version or format is invalid.',
      };
    }

    let imported = 0;
    let skippedDuplicates = 0;
    let invalidCount = 0;

    for (const entry of parsed.data.entries) {
      if (this.repository.countAll() >= DICTIONARY_LIMITS.maxEntries) {
        break;
      }
      const caseSensitive = entry.caseSensitive ?? false;
      const normalized = normalizeDictionaryTerm(entry.term, caseSensitive);
      if (this.repository.findByNormalizedTerm(normalized)) {
        skippedDuplicates++;
        continue;
      }

      try {
        this.add(entry);
        imported++;
      } catch {
        invalidCount++;
      }
    }

    logger.info(
      { imported, skippedDuplicates, invalidCount },
      'Personal dictionary import finished',
    );

    return {
      ok: true,
      cancelled: false,
      imported,
      skippedDuplicates,
      invalidCount,
      error: null,
    };
  }
}
