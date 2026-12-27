import {
  ResolveTranscriptReviewRequestSchema,
  SpeechIntelligencePreferencesSchema,
  UpdateSpeechIntelligencePreferencesSchema,
} from '@voiceflow/shared-schemas';
import type { SpeechIntelligenceService } from '../services/speech/intelligence/speech-intelligence-service.js';

export function createSpeechIntelligenceIpcHandlers(
  service: SpeechIntelligenceService,
  onResolveReview?: (request: {
    readonly reviewId: string;
    readonly action: 'correct' | 'dismiss';
    readonly correctedText?: string | undefined;
  }) => boolean,
) {
  return {
    getPreferences: () =>
      SpeechIntelligencePreferencesSchema.parse(service.getPreferences()),
    updatePreferences: (rawInput: unknown) => {
      const parsed = UpdateSpeechIntelligencePreferencesSchema.parse(rawInput);
      return SpeechIntelligencePreferencesSchema.parse(service.updatePreferences(parsed));
    },
    getCapabilities: () => service.getCapabilities(),
    resolveReview: (rawRequest: unknown) => {
      const parsed = ResolveTranscriptReviewRequestSchema.parse(rawRequest);
      return { ok: onResolveReview ? onResolveReview(parsed) : false };
    },
  };
}
