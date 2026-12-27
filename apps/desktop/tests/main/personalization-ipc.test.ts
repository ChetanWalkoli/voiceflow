import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_WRITING_PREFERENCES, type WritingPreferences } from '@voiceflow/shared-types';
import { createPersonalizationIpcHandlers } from '../../src/main/ipc/personalization-handlers';
import type { PersonalizationService } from '../../src/main/services/personalization/personalization-service';

function makePrefs(overrides: Partial<WritingPreferences> = {}): WritingPreferences {
  return {
    ...DEFAULT_WRITING_PREFERENCES,
    customRules: [],
    updatedAt: 100,
    ...overrides,
  };
}

function makeService(): PersonalizationService {
  return {
    getPreferences: vi.fn(() => makePrefs()),
    updatePreferences: vi.fn((input) => makePrefs({ ...input, updatedAt: 200 })),
    resetPreferences: vi.fn(() => makePrefs({ updatedAt: 300 })),
    listContexts: vi.fn(() => []),
    createContext: vi.fn((input) => ({
      id: 'custom-1',
      name: input.name,
      description: input.description ?? '',
      isBuiltIn: false,
      preferredLanguage: input.preferredLanguage ?? 'auto',
      tone: input.tone ?? 'professional',
      formality: input.formality ?? 'balanced',
      responseLength: input.responseLength ?? 'concise',
      writingStyle: input.writingStyle ?? 'natural',
      customInstructions: input.customInstructions ?? null,
      enabled: input.enabled ?? true,
    })),
    updateContext: vi.fn((input) => ({
      id: input.id,
      name: input.name ?? 'Updated',
      description: input.description ?? '',
      isBuiltIn: false,
      preferredLanguage: input.preferredLanguage ?? 'auto',
      tone: input.tone ?? 'professional',
      formality: input.formality ?? 'balanced',
      responseLength: input.responseLength ?? 'concise',
      writingStyle: input.writingStyle ?? 'natural',
      customInstructions: input.customInstructions ?? null,
      enabled: input.enabled ?? true,
    })),
    deleteContext: vi.fn((id: string) => ({ deleted: true, id })),
    detectAppContext: vi.fn(() => ({
      status: 'disabled',
      category: 'unknown',
      resolvedContextId: 'general',
      source: 'default',
    })),
    getPersonalizationBlock: vi.fn(() => ''),
  } as unknown as PersonalizationService;
}

describe('personalization IPC handlers', () => {
  it('validates and delegates preference updates', () => {
    const service = makeService();
    const handlers = createPersonalizationIpcHandlers(service);

    const result = handlers.updatePreferences({
      preferredLanguage: 'en',
      defaultTone: 'friendly',
      responseLength: 'concise',
    });

    expect(service.updatePreferences).toHaveBeenCalledWith({
      preferredLanguage: 'en',
      defaultTone: 'friendly',
      responseLength: 'concise',
    });
    expect(result.preferredLanguage).toBe('en');
  });

  it('rejects unknown fields on updatePreferences and createContext', () => {
    const service = makeService();
    const handlers = createPersonalizationIpcHandlers(service);

    expect(() =>
      handlers.updatePreferences({ defaultTone: 'formal', apiKey: 'secret' }),
    ).toThrow();

    expect(() =>
      handlers.createContext({ name: 'Notes', unexpectedField: true }),
    ).toThrow();

    expect(service.updatePreferences).not.toHaveBeenCalled();
    expect(service.createContext).not.toHaveBeenCalled();
  });

  it('validates context CRUD requests and deletion IDs', () => {
    const service = makeService();
    const handlers = createPersonalizationIpcHandlers(service);

    const created = handlers.createContext({ name: 'Standup' });
    expect(created.id).toBe('custom-1');

    const updated = handlers.updateContext({ id: 'custom-1', name: 'Daily Standup' });
    expect(updated.name).toBe('Daily Standup');

    const deleted = handlers.deleteContext({ id: 'custom-1' });
    expect(deleted).toEqual({ deleted: true, id: 'custom-1' });

    expect(() => handlers.deleteContext({ id: '' })).toThrow();
  });
});
