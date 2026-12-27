import Database from 'better-sqlite3';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ConversationStreamEvent } from '@voiceflow/shared-types';
import { conversationsMigration } from '../../src/main/database/migrations/012-conversations.js';
import { ConversationRepository } from '../../src/main/services/conversation/conversation-repository.js';
import { ConversationService } from '../../src/main/services/conversation/conversation-service.js';
import type { GeminiConversationProvider } from '../../src/main/services/conversation/gemini-conversation-provider.js';

describe('ConversationService', () => {
  let db: Database.Database;
  let streamReplyMock: ReturnType<typeof vi.fn<GeminiConversationProvider['streamReply']>>;
  let events: ConversationStreamEvent[];
  let service: ConversationService;

  beforeEach(() => {
    db = new Database(':memory:');
    db.pragma('foreign_keys = ON');
    conversationsMigration.up(db);
    events = [];
    streamReplyMock = vi
      .fn<GeminiConversationProvider['streamReply']>()
      .mockImplementation(async (params) => {
        params.onDelta('Hello ');
        params.onDelta('there!');
        return { ok: true, text: 'Hello there!', error: null };
      });

    service = new ConversationService({
      repository: new ConversationRepository(db),
      credentialManager: {
        hasApiKey: () => true,
        getApiKey: () => 'fake-test-key',
      },
      provider: { streamReply: streamReplyMock },
      onStreamEvent: (ev) => events.push(ev),
    });
  });

  afterEach(() => {
    db.close();
  });

  it('streams assistant reply, persists both messages, and preserves multi-turn context', async () => {
    const conv = service.createConversation({});
    const turn1 = await service.sendMessage({
      conversationId: conv.id,
      requestId: 'req-1',
      content: 'Hi, my name is Chetan.',
    });

    expect(turn1.status).toBe('completed');
    expect(turn1.assistantMessage?.content).toBe('Hello there!');
    expect(events.filter((e) => e.type === 'delta')).toHaveLength(2);
    expect(events.at(-1)?.type).toBe('completed');

    await service.sendMessage({
      conversationId: conv.id,
      requestId: 'req-2',
      content: 'What is my name?',
    });

    const secondCall = streamReplyMock.mock.calls[1]?.[0];
    expect(secondCall?.contents).toContain('<untrusted_conversation_history>');
    expect(secondCall?.contents).toContain('Hi, my name is Chetan.');
    expect(secondCall?.systemInstruction).not.toContain('Hi, my name is Chetan.');
  });

  it('enforces single active request lock and cancellation', async () => {
    const conv = service.createConversation({});
    let resolveFirst: ((val: { ok: true; text: string; error: null }) => void) | undefined;
    streamReplyMock.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveFirst = resolve;
        }),
    );

    const first = service.sendMessage({
      conversationId: conv.id,
      requestId: 'req-a',
      content: 'First message',
    });
    const second = await service.sendMessage({
      conversationId: conv.id,
      requestId: 'req-b',
      content: 'Second message',
    });

    expect(second.status).toBe('failed');
    expect(second.error?.code).toBe('CONVERSATION_BUSY');
    expect(service.cancel('req-a')).toBe(true);

    resolveFirst?.({ ok: true, text: 'Done.', error: null });
    await first;
  });

  it('returns GEMINI_API_KEY_MISSING when no key is configured', async () => {
    const noKeyService = new ConversationService({
      repository: new ConversationRepository(db),
      credentialManager: {
        hasApiKey: () => false,
        getApiKey: () => null,
      },
      provider: { streamReply: streamReplyMock },
    });
    const conv = noKeyService.createConversation({});
    const result = await noKeyService.sendMessage({
      conversationId: conv.id,
      requestId: 'req-no-key',
      content: 'Hello',
    });
    expect(result.status).toBe('failed');
    expect(result.error?.code).toBe('GEMINI_API_KEY_MISSING');
  });
});
