import {
  WRITING_LIMITS,
  type WritingErrorInfo,
} from '@voiceflow/shared-types';

export interface ResponseValidationResult {
  readonly ok: boolean;
  readonly text: string | null;
  readonly error: WritingErrorInfo | null;
}

/**
 * Validates untrusted Gemini output text before returning it to callers.
 * Never truncates silently and never treats malformed output as success.
 */
export class WritingResponseValidator {
  private readonly maxOutputChars: number;

  constructor(maxOutputChars: number = WRITING_LIMITS.maxOutputChars) {
    this.maxOutputChars = maxOutputChars;
  }

  validate(rawOutput: unknown): ResponseValidationResult {
    if (typeof rawOutput !== 'string') {
      return {
        ok: false,
        text: null,
        error: {
          code: 'WRITING_PROVIDER_ERROR',
          message: 'Gemini returned an unexpected response format.',
          retryable: false,
        },
      };
    }

    const trimmed = rawOutput.trim();
    if (trimmed.length === 0) {
      return {
        ok: false,
        text: null,
        error: {
          code: 'WRITING_EMPTY_RESPONSE',
          message: 'Gemini returned an empty response. Please try again.',
          retryable: false,
        },
      };
    }

    if (trimmed.length > this.maxOutputChars) {
      return {
        ok: false,
        text: null,
        error: {
          code: 'WRITING_PROVIDER_ERROR',
          message: 'Generated text exceeded the maximum allowed length.',
          retryable: false,
        },
      };
    }

    return { ok: true, text: trimmed, error: null };
  }
}
