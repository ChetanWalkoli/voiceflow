import { randomUUID } from 'node:crypto';
import type {
  GeminiModelId,
  WritingErrorCode,
  WritingErrorInfo,
  WritingOperation,
  WritingRequest,
  WritingResult,
} from '@voiceflow/shared-types';
import {
  WritingRequestSchema,
  WritingResultSchema,
} from '@voiceflow/shared-schemas';
import { logger } from '../logger.js';
import type { GeminiCredentialManager } from './gemini-credential-manager.js';
import {
  DEFAULT_GEMINI_MODEL_ID,
  isSupportedGeminiModel,
} from './gemini-models.js';
import type { GeminiProvider } from './gemini-provider.js';
import { WritingOperationRegistry } from './writing-operation-registry.js';
import { WritingPromptBuilder } from './writing-prompt-builder.js';
import { WritingResponseValidator } from './writing-response-validator.js';

export interface WritingIntelligenceServiceOptions {
  readonly credentialManager: Pick<
    GeminiCredentialManager,
    'hasApiKey' | 'getApiKey'
  >;
  readonly provider: Pick<GeminiProvider, 'generate'>;
  readonly operationRegistry?: WritingOperationRegistry;
  readonly promptBuilder?: WritingPromptBuilder;
  readonly responseValidator?: WritingResponseValidator;
  readonly isModelSupported?: (modelId: string) => modelId is GeminiModelId;
  readonly getDictionaryBlock?: () => string;
  readonly getPersonalizationBlock?: (contextId?: string) => string;
}

export interface ExecuteWritingOptions {
  readonly requestId?: string;
  readonly contextId?: string;
  readonly abortSignal?: AbortSignal;
}

function makeErrorResult(
  requestId: string,
  operation: WritingOperation,
  modelId: GeminiModelId,
  code: WritingErrorCode,
  message: string,
  retryable = false,
): WritingResult {
  const status = code === 'GEMINI_REQUEST_CANCELLED' ? 'cancelled' : 'failed';
  const error: WritingErrorInfo = { code, message, retryable };
  return WritingResultSchema.parse({
    requestId,
    operation,
    modelId,
    status,
    outputText: null,
    error,
  }) as WritingResult;
}

/**
 * Orchestrates user-triggered AI writing operations without persisting
 * requests/results, logging sensitive text, or silently falling back models.
 *
 * Independent of React, IPC, renderer state, and browser globals.
 */
export class WritingIntelligenceService {
  private readonly credentialManager: Pick<
    GeminiCredentialManager,
    'hasApiKey' | 'getApiKey'
  >;
  private readonly provider: Pick<GeminiProvider, 'generate'>;
  private readonly operationRegistry: WritingOperationRegistry;
  private readonly promptBuilder: WritingPromptBuilder;
  private readonly responseValidator: WritingResponseValidator;
  private readonly isModelSupported: (modelId: string) => modelId is GeminiModelId;
  private readonly getDictionaryBlock: () => string;
  private readonly getPersonalizationBlock: (contextId?: string) => string;
  private activeRequestId: string | null = null;
  private activeController: AbortController | null = null;

  constructor(options: WritingIntelligenceServiceOptions) {
    this.credentialManager = options.credentialManager;
    this.provider = options.provider;
    this.operationRegistry = options.operationRegistry ?? new WritingOperationRegistry();
    this.promptBuilder = options.promptBuilder ?? new WritingPromptBuilder();
    this.responseValidator = options.responseValidator ?? new WritingResponseValidator();
    this.isModelSupported = options.isModelSupported ?? isSupportedGeminiModel;
    this.getDictionaryBlock = options.getDictionaryBlock ?? (() => '');
    this.getPersonalizationBlock = options.getPersonalizationBlock ?? (() => '');
  }

  isBusy(): boolean {
    return this.activeRequestId !== null;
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

  async execute(
    rawRequest: unknown,
    options: ExecuteWritingOptions = {},
  ): Promise<WritingResult> {
    const requestId = options.requestId ?? randomUUID();

    // 1. Validate request schema strictly
    const parsed = WritingRequestSchema.safeParse(rawRequest);
    if (!parsed.success) {
      return makeErrorResult(
        requestId,
        'grammar',
        DEFAULT_GEMINI_MODEL_ID,
        'WRITING_INPUT_INVALID',
        'Invalid writing request. Check your text and selected options.',
        false,
      );
    }

    const request = parsed.data as WritingRequest;

    // 2. Enforce single active request
    if (this.activeRequestId !== null) {
      return makeErrorResult(
        requestId,
        request.operation,
        request.modelId,
        'WRITING_BUSY',
        'An AI writing request is already running. Cancel it or wait for it to finish.',
        false,
      );
    }

    // 3. Validate operation and model allowlist (no silent fallback)
    if (!this.operationRegistry.hasOperation(request.operation)) {
      return makeErrorResult(
        requestId,
        'grammar',
        request.modelId,
        'WRITING_INPUT_INVALID',
        'Unsupported writing operation.',
        false,
      );
    }

    if (!this.isModelSupported(request.modelId)) {
      return makeErrorResult(
        requestId,
        request.operation,
        DEFAULT_GEMINI_MODEL_ID,
        'GEMINI_MODEL_UNAVAILABLE',
        'The selected Gemini model is currently unavailable.',
        false,
      );
    }

    // 4. Retrieve encrypted credential
    if (!this.credentialManager.hasApiKey()) {
      return makeErrorResult(
        requestId,
        request.operation,
        request.modelId,
        'GEMINI_API_KEY_MISSING',
        'Add your Gemini API key in Settings to use AI Writing.',
        false,
      );
    }

    const apiKey = this.credentialManager.getApiKey();
    if (!apiKey) {
      return makeErrorResult(
        requestId,
        request.operation,
        request.modelId,
        'GEMINI_CREDENTIAL_DECRYPTION_FAILED',
        'Unable to decrypt the saved Gemini API key. Re-save it in Settings.',
        false,
      );
    }

    const operationSpec = this.operationRegistry.getOperationSpec(request.operation);
    const controller = new AbortController();
    const onExternalAbort = () => controller.abort();
    options.abortSignal?.addEventListener('abort', onExternalAbort, { once: true });

    this.activeRequestId = requestId;
    this.activeController = controller;
    const startedAt = Date.now();

    try {
      const dictionaryBlock = this.getDictionaryBlock();
      const personalizationBlock = this.getPersonalizationBlock(options.contextId);
      const prompt = this.promptBuilder.build(
        request,
        dictionaryBlock,
        personalizationBlock,
      );
      const providerResult = await this.provider.generate({
        apiKey,
        modelId: request.modelId,
        systemInstruction: prompt.systemInstruction,
        contents: prompt.contents,
        maxOutputTokens: operationSpec.maxOutputTokens,
        abortSignal: controller.signal,
      });

      if (!providerResult.ok || providerResult.error) {
        const error = providerResult.error ?? {
          code: 'WRITING_PROVIDER_ERROR' as const,
          message: 'Gemini could not complete this request right now.',
          retryable: false,
        };
        logger.warn(
          {
            operation: request.operation,
            modelId: request.modelId,
            errorCode: error.code,
            durationMs: Date.now() - startedAt,
          },
          'Writing operation failed',
        );
        return makeErrorResult(
          requestId,
          request.operation,
          request.modelId,
          error.code,
          error.message,
          error.retryable,
        );
      }

      const validatedOutput = this.responseValidator.validate(providerResult.text);
      if (!validatedOutput.ok || !validatedOutput.text || validatedOutput.error) {
        const error = validatedOutput.error ?? {
          code: 'WRITING_EMPTY_RESPONSE' as const,
          message: 'Gemini returned an empty response. Please try again.',
          retryable: false,
        };
        return makeErrorResult(
          requestId,
          request.operation,
          request.modelId,
          error.code,
          error.message,
          error.retryable,
        );
      }

      logger.info(
        {
          operation: request.operation,
          modelId: request.modelId,
          durationMs: Date.now() - startedAt,
        },
        'Writing operation completed',
      );

      return WritingResultSchema.parse({
        requestId,
        operation: request.operation,
        modelId: request.modelId,
        status: 'completed',
        outputText: validatedOutput.text,
        error: null,
      }) as WritingResult;
    } catch {
      logger.error(
        {
          operation: request.operation,
          modelId: request.modelId,
          durationMs: Date.now() - startedAt,
        },
        'Unexpected writing service error',
      );
      return makeErrorResult(
        requestId,
        request.operation,
        request.modelId,
        'WRITING_PROVIDER_ERROR',
        'An unexpected error occurred while processing the writing request.',
        false,
      );
    } finally {
      options.abortSignal?.removeEventListener('abort', onExternalAbort);
      if (this.activeRequestId === requestId) {
        this.activeRequestId = null;
        this.activeController = null;
      }
    }
  }
}
