import { GoogleGenAI } from '@google/genai';
import {
  CONVERSATION_LIMITS,
  type GeminiModelId,
  type WritingErrorInfo,
} from '@voiceflow/shared-types';
import { mapGeminiError } from '../writing/gemini-provider.js';

export interface GeminiConversationStreamParams {
  readonly apiKey: string;
  readonly modelId: GeminiModelId;
  readonly systemInstruction: string;
  readonly contents: string;
  readonly abortSignal?: AbortSignal | undefined;
  readonly timeoutMs?: number | undefined;
  readonly onDelta: (delta: string) => void;
}

export interface GeminiConversationResult {
  readonly ok: boolean;
  readonly text: string | null;
  readonly error: WritingErrorInfo | null;
}

export interface GeminiConversationClientLike {
  readonly models: {
    generateContentStream?: (params: {
      readonly model: string;
      readonly contents: string;
      readonly config: {
        readonly systemInstruction: string;
        readonly abortSignal: AbortSignal;
        readonly maxOutputTokens: number;
      };
    }) => Promise<AsyncIterable<{ readonly text?: string | undefined }>>;
    generateContent?: (params: {
      readonly model: string;
      readonly contents: string;
      readonly config: {
        readonly systemInstruction: string;
        readonly abortSignal: AbortSignal;
        readonly maxOutputTokens: number;
      };
    }) => Promise<{ readonly text?: string | undefined }>;
  };
}

export interface GeminiConversationProviderOptions {
  readonly createClient?: (apiKey: string) => GeminiConversationClientLike;
  readonly defaultTimeoutMs?: number;
}

/**
 * Streaming adapter around Google's official `@google/genai` SDK dedicated to
 * multi-turn AI Voice Conversations. Runs exclusively in Electron's main process.
 * Never logs keys, prompts, or responses.
 */
export class GeminiConversationProvider {
  private readonly createClient: (apiKey: string) => GeminiConversationClientLike;
  private readonly defaultTimeoutMs: number;

  constructor(options: GeminiConversationProviderOptions = {}) {
    this.createClient =
      options.createClient ??
      ((apiKey: string) =>
        new GoogleGenAI({ apiKey }) as unknown as GeminiConversationClientLike);
    this.defaultTimeoutMs =
      options.defaultTimeoutMs ?? CONVERSATION_LIMITS.requestTimeoutMs;
  }

  async streamReply(
    params: GeminiConversationStreamParams,
  ): Promise<GeminiConversationResult> {
    if (!params.apiKey.trim()) {
      return {
        ok: false,
        text: null,
        error: {
          code: 'GEMINI_API_KEY_MISSING',
          message: 'Add your Gemini API key in Settings to use AI Conversations.',
          retryable: false,
        },
      };
    }

    if (params.abortSignal?.aborted) {
      return {
        ok: false,
        text: null,
        error: mapGeminiError(null, { cancelled: true }),
      };
    }

    const controller = new AbortController();
    let timedOut = false;
    let cancelled = false;

    const handleExternalAbort = () => {
      cancelled = true;
      controller.abort();
    };

    params.abortSignal?.addEventListener('abort', handleExternalAbort, { once: true });
    const timer = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, params.timeoutMs ?? this.defaultTimeoutMs);

    try {
      const client = this.createClient(params.apiKey);
      const requestArgs = {
        model: params.modelId,
        contents: params.contents,
        config: {
          systemInstruction: params.systemInstruction,
          abortSignal: controller.signal,
          maxOutputTokens: 1024,
        },
      };

      if (typeof client.models.generateContentStream === 'function') {
        const stream = await client.models.generateContentStream(requestArgs);
        let fullText = '';
        for await (const chunk of stream) {
          if (controller.signal.aborted) {
            return {
              ok: false,
              text: null,
              error: mapGeminiError(null, { cancelled, timedOut }),
            };
          }
          const delta = chunk.text ?? '';
          if (delta.length > 0) {
            fullText += delta;
            params.onDelta(delta);
          }
        }
        const trimmed = fullText.trim();
        if (!trimmed) {
          return {
            ok: false,
            text: null,
            error: {
              code: 'WRITING_PROVIDER_ERROR',
              message: 'Gemini returned an empty response. Please try again.',
              retryable: true,
            },
          };
        }
        return { ok: true, text: trimmed, error: null };
      }

      if (typeof client.models.generateContent === 'function') {
        const response = await client.models.generateContent(requestArgs);
        const trimmed = (response.text ?? '').trim();
        if (!trimmed) {
          return {
            ok: false,
            text: null,
            error: {
              code: 'WRITING_PROVIDER_ERROR',
              message: 'Gemini returned an empty response. Please try again.',
              retryable: true,
            },
          };
        }
        params.onDelta(trimmed);
        return { ok: true, text: trimmed, error: null };
      }

      return {
        ok: false,
        text: null,
        error: {
          code: 'WRITING_PROVIDER_ERROR',
          message: 'Gemini client does not support content generation.',
          retryable: false,
        },
      };
    } catch (error) {
      return {
        ok: false,
        text: null,
        error: mapGeminiError(error, { cancelled, timedOut }),
      };
    } finally {
      clearTimeout(timer);
      params.abortSignal?.removeEventListener('abort', handleExternalAbort);
    }
  }
}
