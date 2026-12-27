import type {
  GeminiModelDescriptor,
  GeminiModelId,
} from '@voiceflow/shared-types';

/**
 * Curated allowlist of verified Gemini Flash models for Feature 11.
 * No free-text model IDs are accepted and no silent model substitution occurs.
 * Pricing and account-specific quotas are intentionally omitted until verified
 * against the user's live Google AI Studio account.
 */
export const GEMINI_MODELS: readonly GeminiModelDescriptor[] = [
  {
    id: 'gemini-3.5-flash-lite',
    label: 'Gemini 3.5 Flash-Lite',
    description: 'Fast, lightweight model for grammar, quick rewrites, and translation.',
    isDefault: true,
  },
  {
    id: 'gemini-3.6-flash',
    label: 'Gemini 3.6 Flash',
    description: 'Stable Flash model for higher-complexity rewriting and summarization.',
    isDefault: false,
  },
];

export const DEFAULT_GEMINI_MODEL_ID: GeminiModelId = 'gemini-3.5-flash-lite';

const SUPPORTED_MODEL_IDS = new Set<string>(GEMINI_MODELS.map((model) => model.id));

export function isSupportedGeminiModel(value: string): value is GeminiModelId {
  return SUPPORTED_MODEL_IDS.has(value);
}

export function getGeminiModelDescriptor(modelId: GeminiModelId): GeminiModelDescriptor {
  const descriptor = GEMINI_MODELS.find((model) => model.id === modelId);
  if (!descriptor) {
    throw new Error('GEMINI_MODEL_UNAVAILABLE');
  }
  return descriptor;
}

export function assertSupportedGeminiModel(value: string): GeminiModelId {
  if (!isSupportedGeminiModel(value)) {
    throw new Error('GEMINI_MODEL_UNAVAILABLE');
  }
  return value;
}
