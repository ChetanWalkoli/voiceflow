import type {
  DeepgramCredentialStatus,
  SpeechSessionStatus,
  StartSpeechSessionResult,
  ValidateCredentialResult,
} from '@voiceflow/shared-types';
import {
  ApiKeyInputSchema,
  DeepgramCredentialStatusSchema,
  SendAudioChunkRequestSchema,
  SpeechSessionStatusSchema,
  StartSpeechSessionRequestSchema,
  StartSpeechSessionResultSchema,
  ValidateCredentialResultSchema,
} from '@voiceflow/shared-schemas';
import type { CredentialManager } from '../services/speech/credential-manager.js';
import type { SpeechSessionManager } from '../services/speech/speech-session-manager.js';

export interface SpeechIpcHandlers {
  readonly getCredentialStatus: () => DeepgramCredentialStatus;
  readonly saveApiKey: (rawKey: unknown) => DeepgramCredentialStatus;
  readonly removeApiKey: () => DeepgramCredentialStatus;
  readonly validateApiKey: () => Promise<ValidateCredentialResult>;
  readonly getStatus: () => SpeechSessionStatus;
  readonly startSession: (rawRequest: unknown) => Promise<StartSpeechSessionResult>;
  readonly stopSession: () => Promise<SpeechSessionStatus>;
  readonly sendAudioChunk: (rawRequest: unknown) => boolean;
}

export function createSpeechIpcHandlers(
  credentialManager: CredentialManager,
  sessionManager: SpeechSessionManager,
): SpeechIpcHandlers {
  return {
    getCredentialStatus: () =>
      DeepgramCredentialStatusSchema.parse(credentialManager.getStatus()),

    saveApiKey: (rawKey: unknown) => {
      const apiKey = ApiKeyInputSchema.parse(rawKey);
      return DeepgramCredentialStatusSchema.parse(credentialManager.saveApiKey(apiKey));
    },

    removeApiKey: () =>
      DeepgramCredentialStatusSchema.parse(credentialManager.removeApiKey()),

    validateApiKey: async () =>
      ValidateCredentialResultSchema.parse(await sessionManager.validateApiKey()),

    getStatus: () => SpeechSessionStatusSchema.parse(sessionManager.getStatus()),

    startSession: async (rawRequest: unknown) => {
      const request =
        rawRequest === undefined
          ? {}
          : StartSpeechSessionRequestSchema.parse(rawRequest);
      return StartSpeechSessionResultSchema.parse(
        await sessionManager.startSession(request.language, request.purpose),
      );
    },

    stopSession: async () =>
      SpeechSessionStatusSchema.parse(await sessionManager.stopSession()),

    sendAudioChunk: (rawRequest: unknown) => {
      const parsed = SendAudioChunkRequestSchema.safeParse(rawRequest);
      if (!parsed.success) {
        return false;
      }
      return sessionManager.sendAudioChunk(
        parsed.data.sessionId,
        parsed.data.sequence,
        parsed.data.data,
      );
    },
  };
}
