import { GoogleGenAI } from '@google/genai';
import {
  WRITING_LIMITS,
  type GeminiModelId,
  type WritingErrorCode,
  type WritingErrorInfo,
} from '@voiceflow/shared-types';
import { logger } from '../logger.js';

export interface GeminiGenerateParams {
  readonly apiKey: string;
  readonly modelId: GeminiModelId;
  readonly systemInstruction: string;
  readonly contents: string;
  readonly maxOutputTokens?: number;
  readonly timeoutMs?: number;
  readonly abortSignal?: AbortSignal;
}

export interface GeminiGenerateResult {
  readonly ok: boolean;
  readonly text: string | null;
  readonly error: WritingErrorInfo | null;
}

export interface GeminiValidateResult {
  readonly ok: boolean;
  readonly error: WritingErrorInfo | null;
}

export interface GeminiGenerateContentArgs {
  readonly model: string;
  readonly contents: string;
  readonly config: {
    readonly systemInstruction: string;
    readonly abortSignal: AbortSignal;
    readonly maxOutputTokens: number;
  };
}

export interface GeminiClientLike {
  readonly models: {
    generateContent: (
      params: GeminiGenerateContentArgs,
    ) => Promise<{ readonly text?: string | undefined }>;
  };
}

export interface GeminiProviderOptions {
  readonly createClient?: (apiKey: string) => GeminiClientLike;
  readonly defaultTimeoutMs?: number;
  readonly defaultMaxOutputTokens?: number;
}

const DEFAULT_MAX_OUTPUT_TOKENS = 2048;

function makeError(
  code: WritingErrorCode,
  message: string,
  retryable = false,
): WritingErrorInfo {
  return { code, message, retryable };
}

function extractHttpStatus(error: unknown): number | null {
  if (!error || typeof error !== 'object') {
    return null;
  }

  const record = error as { status?: unknown; statusCode?: unknown; code?: unknown };
  for (const candidate of [record.status, record.statusCode, record.code]) {
    if (typeof candidate === 'number' && candidate >= 100 && candidate < 600) {
      return candidate;
    }
  }

  return null;
}

/**
 * Converts arbitrary `@google/genai` SDK errors into safe, user-facing
 * `WritingErrorInfo` objects without ever exposing raw SDK internals,
 * API keys, or prompt text.
 */
export function mapGeminiError(
  error: unknown,
  options: { readonly timedOut?: boolean; readonly cancelled?: boolean } = {},
): WritingErrorInfo {
  if (options.cancelled) {
    return makeError(
      'GEMINI_REQUEST_CANCELLED',
      'This writing request was cancelled.',
      false,
    );
  }

  if (options.timedOut) {
    return makeError(
      'GEMINI_REQUEST_TIMEOUT',
      'The request timed out. Please try again.',
      false,
    );
  }

  const status = extractHttpStatus(error);
  if (status === 401 || status === 403) {
    return makeError(
      'GEMINI_API_KEY_INVALID',
      'Your Gemini API key could not be verified. Check or replace it in Settings.',
      false,
    );
  }
  if (status === 404) {
    return makeError(
      'GEMINI_MODEL_UNAVAILABLE',
      'The selected Gemini model is currently unavailable. Choose another model in Settings.',
      false,
    );
  }
  if (status === 429) {
    return makeError(
      'GEMINI_RATE_LIMITED',
      'Gemini is temporarily rate-limiting requests. Please try again later.',
      false,
    );
  }
  if (status !== null && status >= 500) {
    return makeError(
      'WRITING_PROVIDER_ERROR',
      'Gemini could not complete this request right now. Please try again.',
      true,
    );
  }

  const rawMessage = error instanceof Error ? error.message.toLowerCase() : '';
  const rawName = error instanceof Error ? error.name : '';

  if (rawName === 'AbortError' || rawMessage.includes('abort')) {
    return makeError(
      'GEMINI_REQUEST_CANCELLED',
      'This writing request was cancelled.',
      false,
    );
  }

  if (
    rawMessage.includes('api key') ||
    rawMessage.includes('unauthorized') ||
    rawMessage.includes('permission_denied') ||
    rawMessage.includes('invalid_api_key')
  ) {
    return makeError(
      'GEMINI_API_KEY_INVALID',
      'Your Gemini API key could not be verified. Check or replace it in Settings.',
      false,
    );
  }

  if (rawMessage.includes('not found') || rawMessage.includes('model')) {
    if (rawMessage.includes('unavailable') || rawMessage.includes('not found')) {
      return makeError(
        'GEMINI_MODEL_UNAVAILABLE',
        'The selected Gemini model is currently unavailable. Choose another model in Settings.',
        false,
      );
    }
  }

  if (
    rawMessage.includes('fetch failed') ||
    rawMessage.includes('network') ||
    rawMessage.includes('enotfound') ||
    rawMessage.includes('econnreset') ||
    rawMessage.includes('econnrefused')
  ) {
    return makeError(
      'GEMINI_NETWORK_ERROR',
      'Unable to reach Google Gemini. Check your internet connection.',
      true,
    );
  }

  return makeError(
    'WRITING_PROVIDER_ERROR',
    'Gemini could not complete this request right now. Please try again.',
    false,
  );
}

/**
 * Thin wrapper around Google's official `@google/genai` SDK.
 * Runs exclusively in Electron's main process. Never caches decrypted keys,
 * never logs prompts/outputs/keys, and omits deprecated sampling parameters
 * (`temperature`, `top_p`, `top_k`) as required by Gemini 3.5/3.6 Flash models.
 */
export class GeminiProvider {
  private readonly createClient: (apiKey: string) => GeminiClientLike;
  private readonly defaultTimeoutMs: number;
  private readonly defaultMaxOutputTokens: number;

  constructor(options: GeminiProviderOptions = {}) {
    this.createClient =
      options.createClient ??
      ((apiKey: string) => new GoogleGenAI({ apiKey }) as unknown as GeminiClientLike);
    this.defaultTimeoutMs = options.defaultTimeoutMs ?? WRITING_LIMITS.requestTimeoutMs;
    this.defaultMaxOutputTokens =
      options.defaultMaxOutputTokens ?? DEFAULT_MAX_OUTPUT_TOKENS;
  }

  async generate(params: GeminiGenerateParams): Promise<GeminiGenerateResult> {
    if (!params.apiKey.trim()) {
      return {
        ok: false,
        text: null,
        error: makeError(
          'GEMINI_API_KEY_MISSING',
          'Add your Gemini API key in Settings to use AI Writing.',
          false,
        ),
      };
    }

    const controller = new AbortController();
    let timedOut = false;
    let cancelled = false;
    const timeoutMs = params.timeoutMs ?? this.defaultTimeoutMs;
    const maxOutputTokens = params.maxOutputTokens ?? this.defaultMaxOutputTokens;

    const handleExternalAbort = () => {
      cancelled = true;
      controller.abort();
    };

    if (params.abortSignal?.aborted) {
      return {
        ok: false,
        text: null,
        error: makeError(
          'GEMINI_REQUEST_CANCELLED',
          'This writing request was cancelled.',
          false,
        ),
      };
    }

    params.abortSignal?.addEventListener('abort', handleExternalAbort, { once: true });

    const timer = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, timeoutMs);

    const startedAt = Date.now();
    try {
      const client = this.createClient(params.apiKey);
      const response = await client.models.generateContent({
        model: params.modelId,
        contents: params.contents,
        config: {
          systemInstruction: params.systemInstruction,
          abortSignal: controller.signal,
          maxOutputTokens,
        },
      });

      const rawText = typeof response?.text === 'string' ? response.text.trim() : '';
      if (!rawText) {
        logger.warn(
          { modelId: params.modelId, durationMs: Date.now() - startedAt },
          'Gemini returned an empty response',
        );
        return {
          ok: false,
          text: null,
          error: makeError(
            'WRITING_EMPTY_RESPONSE',
            'Gemini returned an empty response. Please try again.',
            false,
          ),
        };
      }

      logger.info(
        { modelId: params.modelId, durationMs: Date.now() - startedAt },
        'Gemini generation completed',
      );

      return { ok: true, text: rawText, error: null };
    } catch (error) {
      const mapped = mapGeminiError(error, { timedOut, cancelled });
      logger.warn(
        {
          modelId: params.modelId,
          errorCode: mapped.code,
          durationMs: Date.now() - startedAt,
        },
        'Gemini generation failed',
      );
      return { ok: false, text: null, error: mapped };
    } finally {
      clearTimeout(timer);
      params.abortSignal?.removeEventListener('abort', handleExternalAbort);
    }
  }

  async validateApiKey(
    apiKey: string,
    modelId: GeminiModelId,
    abortSignal?: AbortSignal,
  ): Promise<GeminiValidateResult> {
    const result = await this.generate({
      apiKey,
      modelId,
      systemInstruction: 'Reply with OK.',
      contents: 'OK',
      maxOutputTokens: 16,
      timeoutMs: 15_000,
      ...(abortSignal ? { abortSignal } : {}),
    });

    if (result.ok) {
      return { ok: true, error: null };
    }

    return { ok: false, error: result.error };
  }
}
