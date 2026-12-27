import { describe, expect, it } from 'vitest';
import { WritingResponseValidator } from '../../src/main/services/writing/writing-response-validator.js';

describe('WritingResponseValidator', () => {
  const validator = new WritingResponseValidator(100);

  it('accepts valid English, Hindi Unicode, and multiline output', () => {
    const english = validator.validate('  Polished sentence.\nSecond line.  ');
    expect(english).toEqual({
      ok: true,
      text: 'Polished sentence.\nSecond line.',
      error: null,
    });

    const hindi = validator.validate('नमस्ते दुनिया।');
    expect(hindi.ok).toBe(true);
    expect(hindi.text).toBe('नमस्ते दुनिया।');
  });

  it('rejects missing, non-string, empty, whitespace, and oversized output', () => {
    expect(validator.validate(null).error?.code).toBe('WRITING_PROVIDER_ERROR');
    expect(validator.validate(undefined).error?.code).toBe('WRITING_PROVIDER_ERROR');
    expect(validator.validate(12345).error?.code).toBe('WRITING_PROVIDER_ERROR');
    expect(validator.validate('').error?.code).toBe('WRITING_EMPTY_RESPONSE');
    expect(validator.validate('   \n\t ').error?.code).toBe('WRITING_EMPTY_RESPONSE');
    expect(validator.validate('x'.repeat(101)).error?.code).toBe('WRITING_PROVIDER_ERROR');
  });
});
