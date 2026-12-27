import type { SpeechProviderId } from './whisper.js';

export type TranscriptConfidenceLevel = 'high' | 'review' | 'unavailable';

export interface SpeechProviderCapabilities {
  readonly providerId: SpeechProviderId;
  readonly streaming: boolean;
  readonly batch: boolean;
  readonly partialTranscripts: boolean;
  readonly finalTranscripts: boolean;
  readonly languageSelection: boolean;
  readonly vocabularyHints: boolean;
  readonly confidenceScore: boolean;
  readonly wordLevelConfidence: boolean;
  readonly punctuation: boolean;
  readonly cancellation: boolean;
}

export interface SpeechIntelligencePreferences {
  readonly normalizationEnabled: boolean;
  readonly punctuationCleanupEnabled: boolean;
  readonly capitalizeSentencesEnabled: boolean;
  readonly dictionaryReplacementsEnabled: boolean;
  readonly confidenceIndicatorsEnabled: boolean;
  readonly reviewConfidenceThreshold: number;
  readonly updatedAt: number;
}

export const DEFAULT_SPEECH_INTELLIGENCE_PREFERENCES: Omit<
  SpeechIntelligencePreferences,
  'updatedAt'
> = {
  normalizationEnabled: true,
  punctuationCleanupEnabled: true,
  capitalizeSentencesEnabled: true,
  dictionaryReplacementsEnabled: true,
  confidenceIndicatorsEnabled: true,
  reviewConfidenceThreshold: 0.75,
};

export interface UpdateSpeechIntelligencePreferencesInput {
  readonly normalizationEnabled?: boolean | undefined;
  readonly punctuationCleanupEnabled?: boolean | undefined;
  readonly capitalizeSentencesEnabled?: boolean | undefined;
  readonly dictionaryReplacementsEnabled?: boolean | undefined;
  readonly confidenceIndicatorsEnabled?: boolean | undefined;
  readonly reviewConfidenceThreshold?: number | undefined;
}

export interface ResolveTranscriptReviewRequest {
  readonly reviewId: string;
  readonly action: 'correct' | 'dismiss';
  readonly correctedText?: string | undefined;
}

export interface ResolveTranscriptReviewResult {
  readonly ok: boolean;
}
