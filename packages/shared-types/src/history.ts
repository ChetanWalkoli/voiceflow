import type { SpeechLanguage } from './speech.js';

export const HISTORY_DEFAULTS = {
  page: 1,
  pageSize: 20,
  maxPageSize: 100,
  maxQueryLength: 200,
  previewLength: 140,
} as const;

export interface TranscriptionHistoryItem {
  readonly id: string;
  readonly sessionId: string;
  readonly sequence: number;
  readonly preview: string;
  readonly textLength: number;
  readonly language: SpeechLanguage;
  readonly createdAt: number;
  readonly updatedAt: number;
}

export interface TranscriptionHistoryDetail {
  readonly id: string;
  readonly sessionId: string;
  readonly sequence: number;
  readonly text: string;
  readonly language: SpeechLanguage;
  readonly createdAt: number;
  readonly updatedAt: number;
}

export interface TranscriptionHistoryQuery {
  readonly page?: number | undefined;
  readonly pageSize?: number | undefined;
}

export interface TranscriptionHistorySearchQuery {
  readonly query: string;
  readonly page?: number | undefined;
  readonly pageSize?: number | undefined;
}

export interface TranscriptionHistoryPage {
  readonly items: readonly TranscriptionHistoryItem[];
  readonly total: number;
  readonly page: number;
  readonly pageSize: number;
  readonly totalPages: number;
}

export interface DeleteTranscriptionResult {
  readonly deleted: boolean;
  readonly id: string;
}
