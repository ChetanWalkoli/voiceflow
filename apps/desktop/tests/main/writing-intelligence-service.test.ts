import { afterEach, describe, expect, it, vi } from 'vitest';
import { logger } from '../../src/main/services/logger.js';
import type { GeminiProvider } from '../../src/main/services/writing/gemini-provider.js';
import { WritingIntelligenceService } from '../../src/main/services/writing/writing-intelligence-service.js';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('WritingIntelligenceService', () => {
  const sampleKey = 'AIza_mock_service_key_1234567890';
  const modelId = 'gemini-3.5-flash-lite' as const;

  function makeService(overrides?: {
    hasApiKey?: boolean;
    apiKey?: string | null;
    generate?: GeminiProvider['generate'];
  }) {
    const generate =
      overrides?.generate ??
      vi.fn().mockResolvedValue({
        ok: true,
        text: 'Polished output text.',
        error: null,
      });

    const service = new WritingIntelligenceService({
      credentialManager: {
        hasApiKey: () => overrides?.hasApiKey ?? true,
        getApiKey: () =>
          overrides && 'apiKey' in overrides ? (overrides.apiKey ?? null) : sampleKey,
      },
      provider: { generate },
    });

    return { service, generate };
  }

  it('executes valid writing requests and never logs api keys, prompts, or outputs', async () => {
    const infoSpy = vi.spyOn(logger, 'info');
    const warnSpy = vi.spyOn(logger, 'warn');
    const secretInput = 'SECRET_USER_INPUT_XYZ';
    const secretOutput = 'SECRET_GENERATED_OUTPUT_XYZ';

    const { service, generate } = makeService({
      generate: vi.fn().mockResolvedValue({
        ok: true,
        text: secretOutput,
        error: null,
      }),
    });

    const result = await service.execute(
      { operation: 'grammar', inputText: secretInput, modelId },
      { requestId: 'req-1' },
    );

    expect(result).toEqual({
      requestId: 'req-1',
      operation: 'grammar',
      modelId,
      status: 'completed',
      outputText: secretOutput,
      error: null,
    });
    expect(generate).toHaveBeenCalledTimes(1);
    expect(service.isBusy()).toBe(false);

    const allLogs = JSON.stringify([...infoSpy.mock.calls, ...warnSpy.mock.calls]);
    expect(allLogs).not.toContain(sampleKey);
    expect(allLogs).not.toContain(secretInput);
    expect(allLogs).not.toContain(secretOutput);
  });

  it('returns typed errors for missing key, decryption failure, and invalid schema', async () => {
    const missing = makeService({ hasApiKey: false }).service;
    expect(
      (await missing.execute({ operation: 'grammar', inputText: 'Hi', modelId }))
        .error?.code,
    ).toBe('GEMINI_API_KEY_MISSING');

    const decryptFail = makeService({ hasApiKey: true, apiKey: null }).service;
    expect(
      (await decryptFail.execute({ operation: 'grammar', inputText: 'Hi', modelId }))
        .error?.code,
    ).toBe('GEMINI_CREDENTIAL_DECRYPTION_FAILED');

    const invalid = makeService().service;
    expect(
      (await invalid.execute({ operation: 'grammar', inputText: '   ', modelId }))
        .error?.code,
    ).toBe('WRITING_INPUT_INVALID');
  });

  it('enforces single active request concurrency and releases slot after failure or cancel', async () => {
    let resolveFirst: ((val: { ok: true; text: string; error: null }) => void) | undefined;
    const generate = vi.fn().mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveFirst = resolve;
        }),
    );
    const { service } = makeService({ generate });

    const firstPromise = service.execute(
      { operation: 'rewrite', inputText: 'First text', modelId },
      { requestId: 'req-first' },
    );
    expect(service.isBusy()).toBe(true);

    const secondResult = await service.execute(
      { operation: 'rewrite', inputText: 'Second text', modelId },
      { requestId: 'req-second' },
    );
    expect(secondResult.status).toBe('failed');
    expect(secondResult.error?.code).toBe('WRITING_BUSY');

    expect(service.cancel('wrong-id')).toBe(false);
    expect(service.cancel('req-first')).toBe(true);

    resolveFirst?.({ ok: true, text: 'Done', error: null });
    await firstPromise;
    expect(service.isBusy()).toBe(false);
  });

  it('propagates empty response and provider errors cleanly', async () => {
    const emptySvc = makeService({
      generate: vi.fn().mockResolvedValue({ ok: true, text: '   ', error: null }),
    }).service;
    expect(
      (await emptySvc.execute({ operation: 'expand', inputText: 'note', modelId }))
        .error?.code,
    ).toBe('WRITING_EMPTY_RESPONSE');

    const errSvc = makeService({
      generate: vi.fn().mockResolvedValue({
        ok: false,
        text: null,
        error: {
          code: 'GEMINI_RATE_LIMITED',
          message: 'Rate limited',
          retryable: false,
        },
      }),
    }).service;
    const res = await errSvc.execute({
      operation: 'summarize',
      inputText: 'Some long text',
      modelId,
    });
    expect(res.status).toBe('failed');
    expect(res.error?.code).toBe('GEMINI_RATE_LIMITED');
  });
});
