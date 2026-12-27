import type { GeminiModelId, WritingErrorInfo } from './writing.js';

export type ConversationStatus = 'active' | 'archived';

export type ConversationMessageRole = 'user' | 'assistant';

export type ConversationTurnState =
  | 'idle'
  | 'listening'
  | 'transcribing'
  | 'processing'
  | 'responding'
  | 'speaking'
  | 'interrupted'
  | 'error';

export const CONVERSATION_LIMITS = {
  maxTitleLength: 80,
  maxMessageChars: 8000,
  maxContextMessages: 20,
  maxContextChars: 16000,
  requestTimeoutMs: 45000,
  defaultPageSize: 30,
  maxPageSize: 100,
  minTtsRate: 0.5,
  maxTtsRate: 2.0,
  minTtsPitch: 0.5,
  maxTtsPitch: 2.0,
} as const;

export interface ConversationSummary {
  readonly id: string;
  readonly title: string;
  readonly status: ConversationStatus;
  readonly modelId: GeminiModelId;
  readonly createdAt: number;
  readonly updatedAt: number;
}

export interface ConversationMessage {
  readonly id: string;
  readonly conversationId: string;
  readonly role: ConversationMessageRole;
  readonly content: string;
  readonly sequence: number;
  readonly createdAt: number;
}

export interface ConversationPage {
  readonly items: readonly ConversationSummary[];
  readonly total: number;
  readonly page: number;
  readonly pageSize: number;
  readonly totalPages: number;
}

export interface ConversationMessagePage {
  readonly items: readonly ConversationMessage[];
  readonly total: number;
  readonly page: number;
  readonly pageSize: number;
  readonly totalPages: number;
}

export interface ConversationSettings {
  readonly ttsEnabled: boolean;
  readonly ttsVoiceUri: string | null;
  readonly ttsRate: number;
  readonly ttsPitch: number;
  readonly updatedAt: number;
}

export const DEFAULT_CONVERSATION_SETTINGS: Omit<ConversationSettings, 'updatedAt'> = {
  ttsEnabled: true,
  ttsVoiceUri: null,
  ttsRate: 1.0,
  ttsPitch: 1.0,
};

export interface UpdateConversationSettingsInput {
  readonly ttsEnabled?: boolean | undefined;
  readonly ttsVoiceUri?: string | null | undefined;
  readonly ttsRate?: number | undefined;
  readonly ttsPitch?: number | undefined;
}

export interface CreateConversationInput {
  readonly title?: string | undefined;
  readonly modelId?: GeminiModelId | undefined;
}

export interface RenameConversationInput {
  readonly id: string;
  readonly title: string;
}

export interface ConversationDeleteResult {
  readonly deleted: boolean;
  readonly id: string;
}

export interface SendConversationMessageInput {
  readonly conversationId: string;
  readonly requestId: string;
  readonly content: string;
  readonly modelId?: GeminiModelId | undefined;
}

export interface ConversationTurnResult {
  readonly status: 'completed' | 'cancelled' | 'failed';
  readonly requestId: string;
  readonly conversationId: string;
  readonly userMessage: ConversationMessage | null;
  readonly assistantMessage: ConversationMessage | null;
  readonly error: WritingErrorInfo | null;
}

export interface ConversationStreamEvent {
  readonly conversationId: string;
  readonly requestId: string;
  readonly type: 'delta' | 'completed' | 'cancelled' | 'error';
  readonly delta?: string | undefined;
  readonly error?: WritingErrorInfo | undefined;
}
