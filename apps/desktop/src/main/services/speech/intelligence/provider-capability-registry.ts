import type {
  SpeechProviderCapabilities,
  SpeechProviderId,
} from '@voiceflow/shared-types';

/**
 * Honest static capability matrix for supported speech providers.
 * Never claims confidence scores or streaming support where a provider omits them.
 */
const CAPABILITY_REGISTRY: Readonly<Record<SpeechProviderId, SpeechProviderCapabilities>> =
  Object.freeze({
    deepgram: {
      providerId: 'deepgram',
      streaming: true,
      batch: false,
      partialTranscripts: true,
      finalTranscripts: true,
      languageSelection: true,
      vocabularyHints: true,
      confidenceScore: true,
      wordLevelConfidence: true,
      punctuation: true,
      cancellation: true,
    },
    'whisper-local': {
      providerId: 'whisper-local',
      streaming: false,
      batch: true,
      partialTranscripts: false,
      finalTranscripts: true,
      languageSelection: true,
      vocabularyHints: true,
      confidenceScore: false,
      wordLevelConfidence: false,
      punctuation: false,
      cancellation: true,
    },
  });

export function getProviderCapabilities(
  providerId: SpeechProviderId,
): SpeechProviderCapabilities {
  return CAPABILITY_REGISTRY[providerId];
}

export function listProviderCapabilities(): readonly SpeechProviderCapabilities[] {
  return [CAPABILITY_REGISTRY.deepgram, CAPABILITY_REGISTRY['whisper-local']];
}
