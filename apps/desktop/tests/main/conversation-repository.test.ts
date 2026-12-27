import Database from 'better-sqlite3';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { conversationsMigration } from '../../src/main/database/migrations/012-conversations.js';
import { ConversationRepository } from '../../src/main/services/conversation/conversation-repository.js';

describe('ConversationRepository & migration 012', () => {
  let db: Database.Database;
  let repository: ConversationRepository;

  beforeEach(() => {
    db = new Database(':memory:');
    db.pragma('foreign_keys = ON');
    conversationsMigration.up(db);
    conversationsMigration.up(db); // idempotent
    repository = new ConversationRepository(db);
  });

  afterEach(() => {
    db.close();
  });

  it('creates, searches, renames, appends ordered messages, and cascade-deletes', () => {
    const conv = repository.createConversation({
      id: 'conv-1',
      title: 'New Conversation',
      status: 'active',
      modelId: 'gemini-3.5-flash-lite',
      createdAt: 100,
      updatedAt: 100,
    });
    expect(conv.id).toBe('conv-1');

    const msg1 = repository.appendMessage({
      id: 'm1',
      conversationId: 'conv-1',
      role: 'user',
      content: 'Hello Voiceflow',
      createdAt: 110,
      updateTitleIfDefault: 'Hello Voiceflow',
    });
    const msg2 = repository.appendMessage({
      id: 'm2',
      conversationId: 'conv-1',
      role: 'assistant',
      content: 'Hi! How can I help?',
      createdAt: 120,
    });

    expect(msg1.sequence).toBe(1);
    expect(msg2.sequence).toBe(2);

    const fetched = repository.getConversationById('conv-1');
    expect(fetched?.title).toBe('Hello Voiceflow');

    const found = repository.listConversations({ search: 'Voiceflow' });
    expect(found.total).toBe(1);

    repository.renameConversation('conv-1', 'Morning Chat', 130);
    expect(repository.getConversationById('conv-1')?.title).toBe('Morning Chat');

    const page = repository.getMessages({ conversationId: 'conv-1' });
    expect(page.items.map((m) => m.id)).toEqual(['m1', 'm2']);

    repository.deleteConversation('conv-1');
    expect(repository.getMessages({ conversationId: 'conv-1' }).total).toBe(0);
  });

  it('persists conversation TTS settings with safe defaults', () => {
    const defaults = repository.getSettings();
    expect(defaults.ttsEnabled).toBe(true);
    expect(defaults.ttsRate).toBe(1.0);

    repository.saveSettings({
      ttsEnabled: false,
      ttsVoiceUri: 'Microsoft Aria',
      ttsRate: 1.2,
      ttsPitch: 1.0,
      updatedAt: 500,
    });

    const loaded = repository.getSettings();
    expect(loaded.ttsEnabled).toBe(false);
    expect(loaded.ttsVoiceUri).toBe('Microsoft Aria');
    expect(loaded.ttsRate).toBe(1.2);
  });
});
