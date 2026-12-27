import { randomUUID } from 'node:crypto';
import {
  CONVERSATION_LIMITS,
  type ConversationDeleteResult,
  type ConversationMessagePage,
  type ConversationPage,
  type ConversationSettings,
  type ConversationStreamEvent,
  type ConversationSummary,
  type ConversationTurnResult,
  type CreateConversationInput,
  type RenameConversationInput,
  type SendConversationMessageInput,
  type UpdateConversationSettingsInput,
} from '@voiceflow/shared-types';
import {
  CreateConversationSchema,
  RenameConversationSchema,
  SendConversationMessageSchema,
  UpdateConversationSettingsSchema,
} from '@voiceflow/shared-schemas';
import { logger } from '../logger.js';
import type { GeminiCredentialManager } from '../writing/gemini-credential-manager.js';
import {
  DEFAULT_GEMINI_MODEL_ID,
  isSupportedGeminiModel,
} from '../writing/gemini-models.js';
import { ConversationPromptBuilder } from './conversation-prompt-builder.js';
import type { ConversationRepository } from './conversation-repository.js';
import type { GeminiConversationProvider } from './gemini-conversation-provider.js';

export interface ConversationServiceOptions {
  readonly repository: ConversationRepository;
  readonly credentialManager: Pick<GeminiCredentialManager, 'hasApiKey' | 'getApiKey'>;
  readonly provider: Pick<GeminiConversationProvider, 'streamReply'>;
  readonly promptBuilder?: ConversationPromptBuilder;
  readonly getDictionaryBlock?: () => string;
  readonly onStreamEvent?: (event: ConversationStreamEvent) => void;
}

function deriveTitle(content: string): string {
  const singleLine = content.replace(/\s+/g, ' ').trim();
  if (singleLine.length <= 48) {
    return singleLine || 'New Conversation';
  }
  return `${singleLine.slice(0, 45).trimEnd()}...`;
}

/**
 * Coordinates persistent multi-turn AI Voice Conversations with a single
 * active generation lock, streaming updates, cancellation, and zero logging
 * of conversation content or API credentials.
 */
export class ConversationService {
  private readonly repository: ConversationRepository;
  private readonly credentialManager: Pick<
    GeminiCredentialManager,
    'hasApiKey' | 'getApiKey'
  >;
  private readonly provider: Pick<GeminiConversationProvider, 'streamReply'>;
  private readonly promptBuilder: ConversationPromptBuilder;
  private readonly getDictionaryBlock: () => string;
  private readonly onStreamEvent: (event: ConversationStreamEvent) => void;

  private activeRequestId: string | null = null;
  private activeController: AbortController | null = null;

  constructor(options: ConversationServiceOptions) {
    this.repository = options.repository;
    this.credentialManager = options.credentialManager;
    this.provider = options.provider;
    this.promptBuilder = options.promptBuilder ?? new ConversationPromptBuilder();
    this.getDictionaryBlock = options.getDictionaryBlock ?? (() => '');
    this.onStreamEvent = options.onStreamEvent ?? (() => undefined);
  }

  listConversations(query?: {
    readonly search?: string | undefined;
    readonly page?: number | undefined;
    readonly pageSize?: number | undefined;
  }): ConversationPage {
    return this.repository.listConversations(query);
  }

  getConversation(id: string): ConversationSummary | null {
    return this.repository.getConversationById(id);
  }

  createConversation(rawInput: CreateConversationInput = {}): ConversationSummary {
    const input = CreateConversationSchema.parse(rawInput);
    const modelId = input.modelId ?? DEFAULT_GEMINI_MODEL_ID;
    if (!isSupportedGeminiModel(modelId)) {
      throw new Error('The selected Gemini model is not supported.');
    }
    const now = Date.now();
    const created: ConversationSummary = {
      id: `conv-${randomUUID()}`,
      title: input.title ?? 'New Conversation',
      status: 'active',
      modelId,
      createdAt: now,
      updatedAt: now,
    };
    logger.debug({ id: created.id }, 'Conversation created');
    return this.repository.createConversation(created);
  }

  renameConversation(rawInput: RenameConversationInput): ConversationSummary {
    const input = RenameConversationSchema.parse(rawInput);
    const updated = this.repository.renameConversation(input.id, input.title, Date.now());
    if (!updated) {
      throw new Error('Conversation not found.');
    }
    return updated;
  }

  deleteConversation(id: string): ConversationDeleteResult {
    return this.repository.deleteConversation(id);
  }

  getMessages(query: {
    readonly conversationId: string;
    readonly page?: number | undefined;
    readonly pageSize?: number | undefined;
  }): ConversationMessagePage {
    return this.repository.getMessages(query);
  }

  deleteMessage(id: string): ConversationDeleteResult {
    return this.repository.deleteMessage(id);
  }

  getSettings(): ConversationSettings {
    return this.repository.getSettings();
  }

  updateSettings(rawInput: UpdateConversationSettingsInput): ConversationSettings {
    const input = UpdateConversationSettingsSchema.parse(rawInput);
    const current = this.repository.getSettings();
    const next: ConversationSettings = {
      ttsEnabled: input.ttsEnabled ?? current.ttsEnabled,
      ttsVoiceUri:
        input.ttsVoiceUri !== undefined ? input.ttsVoiceUri : current.ttsVoiceUri,
      ttsRate: input.ttsRate ?? current.ttsRate,
      ttsPitch: input.ttsPitch ?? current.ttsPitch,
      updatedAt: Date.now(),
    };
    return this.repository.saveSettings(next);
  }

  cancel(requestId?: string): boolean {
    if (!this.activeController || !this.activeRequestId) {
      return false;
    }
    if (requestId && requestId !== this.activeRequestId) {
      return false;
    }
    this.activeController.abort();
    return true;
  }

  dispose(): void {
    this.cancel();
    this.activeRequestId = null;
    this.activeController = null;
  }

  async sendMessage(rawInput: SendConversationMessageInput): Promise<ConversationTurnResult> {
    const input = SendConversationMessageSchema.parse(rawInput);
    const conversation = this.repository.getConversationById(input.conversationId);
    if (!conversation) {
      return {
        status: 'failed',
        requestId: input.requestId,
        conversationId: input.conversationId,
        userMessage: null,
        assistantMessage: null,
        error: {
          code: 'WRITING_INPUT_INVALID',
          message: 'Conversation not found.',
          retryable: false,
        },
      };
    }

    if (this.activeRequestId !== null) {
      return {
        status: 'failed',
        requestId: input.requestId,
        conversationId: input.conversationId,
        userMessage: null,
        assistantMessage: null,
        error: {
          code: 'CONVERSATION_BUSY',
          message: 'Another response is already being generated. Cancel it or wait.',
          retryable: false,
        },
      };
    }

    const modelId = input.modelId ?? conversation.modelId;
    if (!isSupportedGeminiModel(modelId)) {
      return {
        status: 'failed',
        requestId: input.requestId,
        conversationId: input.conversationId,
        userMessage: null,
        assistantMessage: null,
        error: {
          code: 'GEMINI_MODEL_UNAVAILABLE',
          message: 'The selected Gemini model is currently unavailable.',
          retryable: false,
        },
      };
    }

    if (!this.credentialManager.hasApiKey()) {
      return {
        status: 'failed',
        requestId: input.requestId,
        conversationId: input.conversationId,
        userMessage: null,
        assistantMessage: null,
        error: {
          code: 'GEMINI_API_KEY_MISSING',
          message: 'Add your Gemini API key in Settings to use AI Conversations.',
          retryable: false,
        },
      };
    }

    const apiKey = this.credentialManager.getApiKey();
    if (!apiKey) {
      return {
        status: 'failed',
        requestId: input.requestId,
        conversationId: input.conversationId,
        userMessage: null,
        assistantMessage: null,
        error: {
          code: 'GEMINI_CREDENTIAL_DECRYPTION_FAILED',
          message: 'Unable to decrypt the saved Gemini API key. Re-save it in Settings.',
          retryable: false,
        },
      };
    }

    // Load recent context before persisting the new user message
    const recentHistory = this.repository.getRecentMessages(
      input.conversationId,
      CONVERSATION_LIMITS.maxContextMessages,
    );

    const userMessage = this.repository.appendMessage({
      id: `msg-${randomUUID()}`,
      conversationId: input.conversationId,
      role: 'user',
      content: input.content,
      createdAt: Date.now(),
      updateTitleIfDefault: deriveTitle(input.content),
    });

    const prompt = this.promptBuilder.build({
      history: recentHistory,
      userMessage: input.content,
      dictionaryBlock: this.getDictionaryBlock(),
    });

    const controller = new AbortController();
    this.activeRequestId = input.requestId;
    this.activeController = controller;

    try {
      const response = await this.provider.streamReply({
        apiKey,
        modelId,
        systemInstruction: prompt.systemInstruction,
        contents: prompt.contents,
        abortSignal: controller.signal,
        onDelta: (delta) => {
          if (this.activeRequestId === input.requestId) {
            this.onStreamEvent({
              conversationId: input.conversationId,
              requestId: input.requestId,
              type: 'delta',
              delta,
            });
          }
        },
      });

      if (!response.ok || !response.text) {
        const isCancelled = response.error?.code === 'GEMINI_REQUEST_CANCELLED';
        this.onStreamEvent({
          conversationId: input.conversationId,
          requestId: input.requestId,
          type: isCancelled ? 'cancelled' : 'error',
          ...(response.error ? { error: response.error } : {}),
        });
        return {
          status: isCancelled ? 'cancelled' : 'failed',
          requestId: input.requestId,
          conversationId: input.conversationId,
          userMessage,
          assistantMessage: null,
          error: response.error,
        };
      }

      const assistantMessage = this.repository.appendMessage({
        id: `msg-${randomUUID()}`,
        conversationId: input.conversationId,
        role: 'assistant',
        content: response.text,
        createdAt: Date.now(),
      });

      this.onStreamEvent({
        conversationId: input.conversationId,
        requestId: input.requestId,
        type: 'completed',
      });

      return {
        status: 'completed',
        requestId: input.requestId,
        conversationId: input.conversationId,
        userMessage,
        assistantMessage,
        error: null,
      };
    } finally {
      if (this.activeRequestId === input.requestId) {
        this.activeRequestId = null;
        this.activeController = null;
      }
    }
  }
}
