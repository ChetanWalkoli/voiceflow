import { describe, expect, it, vi } from 'vitest';
import { createConversationIpcHandlers } from '../../src/main/ipc/conversation-handlers.js';
import type { ConversationService } from '../../src/main/services/conversation/conversation-service.js';

function makeService(): ConversationService {
  return {
    listConversations: vi.fn(() => ({
      items: [],
      total: 0,
      page: 1,
      pageSize: 30,
      totalPages: 0,
    })),
    createConversation: vi.fn(() => ({
      id: 'conv-1',
      title: 'New Conversation',
      status: 'active',
      modelId: 'gemini-3.5-flash-lite',
      createdAt: 1,
      updatedAt: 1,
    })),
    getConversation: vi.fn(() => null),
    renameConversation: vi.fn(),
    deleteConversation: vi.fn((id: string) => ({ deleted: true, id })),
    getMessages: vi.fn(),
    deleteMessage: vi.fn(),
    sendMessage: vi.fn(),
    cancel: vi.fn(() => true),
    getSettings: vi.fn(() => ({
      ttsEnabled: true,
      ttsVoiceUri: null,
      ttsRate: 1.0,
      ttsPitch: 1.0,
      updatedAt: 0,
    })),
    updateSettings: vi.fn(),
  } as unknown as ConversationService;
}

describe('conversation IPC handlers', () => {
  it('validates and delegates create, cancel, and delete', () => {
    const service = makeService();
    const handlers = createConversationIpcHandlers(service);

    expect(handlers.create({}).id).toBe('conv-1');
    expect(handlers.cancel({ requestId: 'r1' })).toEqual({ cancelled: true });
    expect(handlers.delete({ id: 'conv-1' })).toEqual({ deleted: true, id: 'conv-1' });
  });

  it('rejects unknown fields and invalid TTS rates', () => {
    const service = makeService();
    const handlers = createConversationIpcHandlers(service);

    expect(() =>
      handlers.sendMessage({
        conversationId: 'conv-1',
        requestId: 'r1',
        content: 'hello',
        apiKey: 'secret',
      }),
    ).toThrow();

    expect(() => handlers.updateSettings({ ttsRate: 5.0 })).toThrow();
    expect(() => handlers.delete({ id: '' })).toThrow();
  });
});
