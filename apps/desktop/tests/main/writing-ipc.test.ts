import { describe, expect, it, vi } from 'vitest';
import type { GeminiCredentialManager } from '../../src/main/services/writing/gemini-credential-manager.js';
import type { GeminiProvider } from '../../src/main/services/writing/gemini-provider.js';
import type { WritingIntelligenceService } from '../../src/main/services/writing/writing-intelligence-service.js';
import { createWritingIpcHandlers } from '../../src/main/ipc/writing-handlers.js';

describe('Writing IPC handlers', () => {
  it('validates inputs, exposes curated models, executes, cancels, and never leaks keys', async () => {
    const sampleKey = 'AIza_mock_ipc_key_1234567890';
    const credentialManager = {
      getStatus: vi.fn(() => ({
        configured: true,
        encryptionAvailable: true,
        decryptable: true,
      })),
      saveApiKey: vi.fn(() => ({
        configured: true,
        encryptionAvailable: true,
        decryptable: true,
      })),
      removeApiKey: vi.fn(() => ({
        configured: false,
        encryptionAvailable: true,
        decryptable: false,
      })),
      getApiKey: vi.fn(() => sampleKey),
    } as unknown as GeminiCredentialManager;

    const provider = {
      validateApiKey: vi.fn().mockResolvedValue({ ok: true, error: null }),
    } as unknown as GeminiProvider;

    const writingService = {
      execute: vi.fn().mockResolvedValue({
        requestId: 'req-1',
        operation: 'grammar',
        modelId: 'gemini-3.5-flash-lite',
        status: 'completed',
        outputText: 'Fixed text.',
        error: null,
      }),
      cancel: vi.fn(() => true),
    } as unknown as WritingIntelligenceService;

    const handlers = createWritingIpcHandlers(
      credentialManager,
      provider,
      writingService,
    );

    const status = handlers.getCredentialStatus();
    expect(status).toEqual({
      configured: true,
      encryptionAvailable: true,
      decryptable: true,
    });
    expect(JSON.stringify(status)).not.toContain(sampleKey);

    expect(handlers.getModels().map((m) => m.id)).toEqual([
      'gemini-3.5-flash-lite',
      'gemini-3.6-flash',
    ]);

    expect(() => handlers.saveApiKey('short')).toThrow();
    expect(await handlers.validateApiKey({ modelId: 'gemini-3.5-flash-lite' })).toEqual({
      ok: true,
      error: null,
    });

    const result = await handlers.execute({
      requestId: 'req-1',
      payload: {
        operation: 'grammar',
        inputText: 'he go home',
        modelId: 'gemini-3.5-flash-lite',
      },
    });
    expect(result.outputText).toBe('Fixed text.');

    expect(handlers.cancel({ requestId: 'req-1' })).toEqual({ cancelled: true });

    await expect(
      handlers.execute({
        payload: {
          operation: 'grammar',
          inputText: 'hello',
          modelId: 'arbitrary-model',
        },
      }),
    ).rejects.toThrow();
  });
});
