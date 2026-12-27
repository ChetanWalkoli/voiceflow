export type DictionaryCategory =
  | 'personal'
  | 'technical'
  | 'abbreviation'
  | 'organization'
  | 'product'
  | 'custom';

export const DICTIONARY_LIMITS = {
  maxEntries: 1000,
  maxTermLength: 100,
  maxAliasesPerEntry: 10,
  maxDescriptionLength: 500,
  maxPronunciationLength: 200,
  maxPageSize: 100,
  defaultPageSize: 25,
  maxDeepgramKeyterms: 50,
  maxWhisperPromptTerms: 25,
  maxWhisperPromptChars: 200,
  maxGeminiTerms: 40,
  exportSchemaVersion: 1,
} as const;

export interface DictionaryEntry {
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

export interface CreateDictionaryEntryInput {
  readonly term: string;
  readonly category?: DictionaryCategory | undefined;
  readonly description?: string | null | undefined;
  readonly pronunciation?: string | null | undefined;
  readonly aliases?: readonly string[] | undefined;
  readonly preferredReplacement?: string | null | undefined;
  readonly caseSensitive?: boolean | undefined;
  readonly enabled?: boolean | undefined;
}

export interface UpdateDictionaryEntryInput {
  readonly id: string;
  readonly term?: string | undefined;
  readonly category?: DictionaryCategory | undefined;
  readonly description?: string | null | undefined;
  readonly pronunciation?: string | null | undefined;
  readonly aliases?: readonly string[] | undefined;
  readonly preferredReplacement?: string | null | undefined;
  readonly caseSensitive?: boolean | undefined;
  readonly enabled?: boolean | undefined;
}

export interface DictionaryListQuery {
  readonly query?: string | undefined;
  readonly category?: DictionaryCategory | undefined;
  readonly enabled?: boolean | undefined;
  readonly page?: number | undefined;
  readonly pageSize?: number | undefined;
}

export interface DictionaryPage {
  readonly items: readonly DictionaryEntry[];
  readonly total: number;
  readonly page: number;
  readonly pageSize: number;
  readonly totalPages: number;
}

export interface DictionaryStats {
  readonly total: number;
  readonly enabled: number;
  readonly disabled: number;
  readonly byCategory: Record<DictionaryCategory, number>;
}

export interface DictionaryDeleteResult {
  readonly deleted: boolean;
  readonly id: string;
}

export interface DictionaryExportPayload {
  readonly schemaVersion: 1;
  readonly exportedAt: string;
  readonly entries: readonly CreateDictionaryEntryInput[];
}

export interface DictionaryImportResult {
  readonly ok: boolean;
  readonly cancelled: boolean;
  readonly imported: number;
  readonly skippedDuplicates: number;
  readonly invalidCount: number;
  readonly error: string | null;
}
