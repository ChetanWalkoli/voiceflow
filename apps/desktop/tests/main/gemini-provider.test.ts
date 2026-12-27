import { afterEach, describe, expect, it, vi } from 'vitest';
import { logger } from '../../src/main/services/logger.js';
import {
  GeminiProvider,
  type GeminiClientLike,
} from '../../src/main/services/writing/gemini-provider.js';

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('GeminiProvider', () => {
  const sampleKey = 'AIza_mock_test_key_1234567890';

  it('calls generateContent with expected model, systemInstruction, abortSignal, and no deprecated sampling params', async () => {
    const generateContent = vi.fn().mockResolvedValue({
      text: '  Improved sentence.  ',
    });
    const fakeClient: GeminiClientLike = { models: { generateContent } };
    const provider = new GeminiProvider({ createClient: () => fakeClient });

    const result = await provider.generate({
      apiKey: sampleKey,
      modelId: 'gemini-3.5-flash-lite',
      systemInstruction: 'Fix grammar only.',
      contents: 'he go home',
      maxOutputTokens: 512,
    });

    expect(result).toEqual({
      ok: true,
      text: 'Improved sentence.',
      error: null,
    });

    const callArg = generateContent.mock.calls[0]?.[0];
    expect(callArg.model).toBe('gemini-3.5-flash-lite');
    expect(callArg.contents).toBe('he go home');
    expect(callArg.config.systemInstruction).toBe('Fix grammar only.');
    expect(callArg.config.maxOutputTokens).toBe(512);
    expect(callArg.config.abortSignal).toBeInstanceOf(AbortSignal);
    expect('temperature' in callArg.config).toBe(false);
    expect('top_p' in callArg.config).toBe(false);
    expect('top_k' in callArg.config).toBe(false);
  });

  it('returns WRITING_EMPTY_RESPONSE when provider returns blank or missing text', async () => {
    const provider = new GeminiProvider({
      createClient: () => ({
        models: { generateContent: vi.fn().mockResolvedValue({ text: '   ' }) },
      }),
    });

    const result = await provider.generate({
      apiKey: sampleKey,
      modelId: 'gemini-3.5-flash-lite',
      systemInstruction: 'Test',
      contents: 'Test',
    });

    expect(result.ok).toBe(false);
    expect(result.error?.code).toBe('WRITING_EMPTY_RESPONSE');
  });

  it('returns GEMINI_API_KEY_MISSING when apiKey is empty', async () => {
    const createClient = vi.fn();
    const provider = new GeminiProvider({ createClient });

    const result = await provider.generate({
      apiKey: '   ',
      modelId: 'gemini-3.5-flash-lite',
      systemInstruction: 'Test',
      contents: 'Test',
    });

    expect(result.ok).toBe(false);
    expect(result.error?.code).toBe('GEMINI_API_KEY_MISSING');
    expect(createClient).not.toHaveBeenCalled();
  });

  it('maps 401/403, 404, 429, and network errors safely without leaking API keys or prompts', async () => {
    const warnSpy = vi.spyOn(logger, 'warn');
    const secretPrompt = 'CONFIDENTIAL_USER_TEXT_ABC';

    const cases: Array<[unknown, string]> = [
      [Object.assign(new Error(`invalid key ${sampleKey}`), { status: 401 }), 'GEMINI_API_KEY_INVALID'],
      [Object.assign(new Error('forbidden'), { status: 403 }), 'GEMINI_API_KEY_INVALID'],
      [Object.assign(new Error('not found'), { status: 404 }), 'GEMINI_MODEL_UNAVAILABLE'],
      [Object.assign(new Error('too many requests'), { status: 429 }), 'GEMINI_RATE_LIMITED'],
      [new Error(`fetch failed for ${secretPrompt}`), 'GEMINI_NETWORK_ERROR'],
    ];

    for (const [thrown, expectedCode] of cases) {
      const provider = new GeminiProvider({
        createClient: () => ({
          models: { generateContent: vi.fn().mockRejectedValue(thrown) },
        }),
      });

      const result = await provider.generate({
        apiKey: sampleKey,
        modelId: 'gemini-3.6-flash',
        systemInstruction: 'Sys',
        contents: secretPrompt,
      });

      expect(result.ok).toBe(false);
      expect(result.error?.code).toBe(expectedCode);
      expect(JSON.stringify(result)).not.toContain(sampleKey);
      expect(JSON.stringify(result)).not.toContain(secretPrompt);
    }

    expect(JSON.stringify(warnSpy.mock.calls)).not.toContain(sampleKey);
    expect(JSON.stringify(warnSpy.mock.calls)).not.toContain(secretPrompt);
  });

  it('supports external cancellation via AbortSignal', async () => {
    const controller = new AbortController();
    const provider = new GeminiProvider({
      createClient: () => ({
        models: {
          generateContent: vi.fn(({ config }) =>
            new Promise<{ text?: string }>((_resolve, reject) => {
              config.abortSignal.addEventListener('abort', () => {
                reject(Object.assign(new Error('Aborted'), { name: 'AbortError' }));
              });
            }),
          ),
        },
      }),
    });

    const promise = provider.generate({
      apiKey: sampleKey,
      modelId: 'gemini-3.5-flash-lite',
      systemInstruction: 'Sys',
      contents: 'Hello',
      abortSignal: controller.signal,
    });

    controller.abort();
    const result = await promise;
    expect(result.ok).toBe(false);
    expect(result.error?.code).toBe('GEMINI_REQUEST_CANCELLED');
  });

  it('enforces request timeout cleanly', async () => {
    vi.useFakeTimers();
    const provider = new GeminiProvider({
      createClient: () => ({
        models: {
          generateContent: vi.fn(({ config }) =>
            new Promise<{ text?: string }>((_resolve, reject) => {
              config.abortSignal.addEventListener('abort', () => {
                reject(Object.assign(new Error('Aborted'), { name: 'AbortError' }));
              });
            }),
          ),
        },
      }),
    });

    const promise = provider.generate({
      apiKey: sampleKey,
      modelId: 'gemini-3.5-flash-lite',
      systemInstruction: 'Sys',
      contents: 'Hello',
      timeoutMs: 500,
    });

    await vi.advanceTimersByTimeAsync(500);
    const result = await promise;
    expect(result.ok).toBe(false);
    expect(result.error?.code).toBe('GEMINI_REQUEST_TIMEOUT');
  });

  it('validates API key using a minimal request', async () => {
    const provider = new GeminiProvider({
      createClient: () => ({
        models: { generateContent: vi.fn().mockResolvedValue({ text: 'OK' }) },
      }),
    });

    const result = await provider.validateApiKey(sampleKey, 'gemini-3.5-flash-lite');
    expect(result).toEqual({ ok: true, error: null });
  });
});
