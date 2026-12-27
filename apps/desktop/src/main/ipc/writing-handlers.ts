import type {
  GeminiCredentialStatus,
  GeminiModelDescriptor,
  WritingErrorInfo,
  WritingResult,
} from '@voiceflow/shared-types';
import {
  GeminiApiKeyInputSchema,
  GeminiCredentialStatusSchema,
  GeminiModelDescriptorSchema,
  GeminiValidateRequestSchema,
  GeminiValidateResultSchema,
  WritingCancelRequestSchema,
  WritingCancelResultSchema,
  WritingExecuteEnvelopeSchema,
  WritingResultSchema,
} from '@voiceflow/shared-schemas';
import { logger } from '../services/logger.js';
import type { GeminiCredentialManager } from '../services/writing/gemini-credential-manager.js';
import {
  DEFAULT_GEMINI_MODEL_ID,
  GEMINI_MODELS,
} from '../services/writing/gemini-models.js';
import type { GeminiProvider } from '../services/writing/gemini-provider.js';
import type { WritingIntelligenceService } from '../services/writing/writing-intelligence-service.js';

export interface WritingIpcHandlers {
  readonly getCredentialStatus: () => GeminiCredentialStatus;
  readonly saveApiKey: (rawKey: unknown) => GeminiCredentialStatus;
  readonly removeApiKey: () => GeminiCredentialStatus;
  readonly validateApiKey: (rawRequest: unknown) => Promise<{
    readonly ok: boolean;
    readonly error: WritingErrorInfo | null;
  }>;
  readonly getModels: () => readonly GeminiModelDescriptor[];
  readonly execute: (rawRequest: unknown) => Promise<WritingResult>;
  readonly cancel: (rawRequest: unknown) => { readonly cancelled: boolean };
}

export function createWritingIpcHandlers(
  credentialManager: GeminiCredentialManager,
  provider: GeminiProvider,
  writingService: WritingIntelligenceService,
): WritingIpcHandlers {
  return {
    getCredentialStatus: () =>
      GeminiCredentialStatusSchema.parse(credentialManager.getStatus()),

    saveApiKey: (rawKey: unknown) => {
      const parsed = GeminiApiKeyInputSchema.safeParse(rawKey);
      if (!parsed.success) {
        logger.warn('Rejected invalid Gemini API key save request');
        throw new Error('Gemini API key format is invalid.');
      }
      return GeminiCredentialStatusSchema.parse(
        credentialManager.saveApiKey(parsed.data),
      );
    },

    removeApiKey: () =>
      GeminiCredentialStatusSchema.parse(credentialManager.removeApiKey()),

    validateApiKey: async (rawRequest: unknown) => {
      const parsed =
        rawRequest === undefined
          ? {}
          : GeminiValidateRequestSchema.parse(rawRequest);
      const modelId = parsed.modelId ?? DEFAULT_GEMINI_MODEL_ID;
      const apiKey = credentialManager.getApiKey();
      if (!apiKey) {
        return GeminiValidateResultSchema.parse({
          ok: false,
          error: {
            code: 'GEMINI_API_KEY_MISSING',
            message: 'Add your Gemini API key in Settings to validate connection.',
            retryable: false,
          },
        });
      }

      const result = await provider.validateApiKey(apiKey, modelId);
      return GeminiValidateResultSchema.parse(result);
    },

    getModels: () => GEMINI_MODELS.map((m) => GeminiModelDescriptorSchema.parse(m)),

    execute: async (rawRequest: unknown) => {
      const envelope = WritingExecuteEnvelopeSchema.parse(rawRequest);
      const result = await writingService.execute(envelope.payload, {
        ...(envelope.requestId ? { requestId: envelope.requestId } : {}),
        ...(envelope.contextId ? { contextId: envelope.contextId } : {}),
      });
      return WritingResultSchema.parse(result);
    },

    cancel: (rawRequest: unknown) => {
      const parsed =
        rawRequest === undefined
          ? {}
          : WritingCancelRequestSchema.parse(rawRequest);
      return WritingCancelResultSchema.parse({
        cancelled: writingService.cancel(parsed.requestId),
      });
    },
  };
}
