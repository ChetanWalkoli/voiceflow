import { describe, expect, it } from 'vitest';
import {
  assertSupportedGeminiModel,
  DEFAULT_GEMINI_MODEL_ID,
  GEMINI_MODELS,
  getGeminiModelDescriptor,
  isSupportedGeminiModel,
} from '../../src/main/services/writing/gemini-models.js';

describe('Gemini model registry', () => {
  it('contains only the approved curated models with a valid default', () => {
    const ids = GEMINI_MODELS.map((m) => m.id);
    expect(ids).toEqual(['gemini-3.5-flash-lite', 'gemini-3.6-flash']);
    expect(isSupportedGeminiModel(DEFAULT_GEMINI_MODEL_ID)).toBe(true);
    expect(getGeminiModelDescriptor(DEFAULT_GEMINI_MODEL_ID).isDefault).toBe(true);
  });

  it('rejects unknown or arbitrary model IDs without silent fallback', () => {
    expect(isSupportedGeminiModel('gemini-2.5-flash')).toBe(false);
    expect(isSupportedGeminiModel('arbitrary-model-id')).toBe(false);
    expect(() => assertSupportedGeminiModel('unknown-model')).toThrow(
      'GEMINI_MODEL_UNAVAILABLE',
    );
  });
});
