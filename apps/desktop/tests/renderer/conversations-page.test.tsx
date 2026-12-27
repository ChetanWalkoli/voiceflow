import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { VoiceflowApi } from '@voiceflow/shared-types';
import { ConversationsPage } from '../../src/renderer/features/conversations/ConversationsPage';
import { BrowserTtsService } from '../../src/renderer/features/conversations/tts-service';

describe('ConversationsPage & BrowserTtsService', () => {
  beforeEach(() => {
    const mockApi = {
      conversation: {
        list: vi.fn().mockResolvedValue({
          items: [],
          total: 0,
          page: 1,
          pageSize: 30,
          totalPages: 0,
        }),
        create: vi.fn().mockResolvedValue({
          id: 'conv-1',
          title: 'New Conversation',
          status: 'active',
          modelId: 'gemini-3.5-flash-lite',
          createdAt: 1,
          updatedAt: 1,
        }),
        get: vi.fn().mockResolvedValue(null),
        rename: vi.fn(),
        delete: vi.fn(),
        getMessages: vi.fn().mockResolvedValue({
          items: [],
          total: 0,
          page: 1,
          pageSize: 50,
          totalPages: 0,
        }),
        deleteMessage: vi.fn(),
        sendMessage: vi.fn().mockResolvedValue({
          status: 'completed',
          requestId: 'req-1',
          conversationId: 'conv-1',
          userMessage: {
            id: 'm1',
            conversationId: 'conv-1',
            role: 'user',
            content: 'Hello assistant',
            sequence: 1,
            createdAt: 2,
          },
          assistantMessage: {
            id: 'm2',
            conversationId: 'conv-1',
            role: 'assistant',
            content: 'Hello human!',
            sequence: 2,
            createdAt: 3,
          },
          error: null,
        }),
        cancel: vi.fn().mockResolvedValue({ cancelled: true }),
        getSettings: vi.fn().mockResolvedValue({
          ttsEnabled: true,
          ttsVoiceUri: null,
          ttsRate: 1.0,
          ttsPitch: 1.0,
          updatedAt: 0,
        }),
        updateSettings: vi.fn().mockResolvedValue({
          ttsEnabled: false,
          ttsVoiceUri: null,
          ttsRate: 1.0,
          ttsPitch: 1.0,
          updatedAt: 1,
        }),
        onStreamEvent: vi.fn(() => () => undefined),
      },
      speech: {
        onTranscript: vi.fn(() => () => undefined),
        startSession: vi.fn(),
        stopSession: vi.fn(),
        sendAudioChunk: vi.fn(),
      },
    } as unknown as VoiceflowApi;

    Object.defineProperty(window, 'voiceflow', {
      value: mockApi,
      configurable: true,
      writable: true,
    });
  });

  it('renders empty state, sends a message, and shows assistant response', async () => {
    render(<ConversationsPage />);

    expect(screen.getByText('No conversations yet.')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Conversation message'), {
      target: { value: 'Hello assistant' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));

    await waitFor(() => {
      expect(screen.getByText('Hello assistant')).toBeInTheDocument();
      expect(screen.getByText('Hello human!')).toBeInTheDocument();
    });
  });

  it('handles unavailable SpeechSynthesis safely in BrowserTtsService', () => {
    const tts = new BrowserTtsService();
    tts.setRate(5.0);
    tts.setPitch(0.1);
    expect(tts.getVoices()).toEqual([]);
    expect(tts.speak('Hello')).toBe(false);
    expect(() => tts.cancel()).not.toThrow();
  });

  it('ignores delayed callbacks from a cancelled utterance via generation token', () => {
    const utterances: Array<{
      onstart?: (() => void) | null;
      onend?: (() => void) | null;
    }> = [];

    const mockSpeechSynthesis = {
      speak: vi.fn((u) => utterances.push(u)),
      cancel: vi.fn(),
      pause: vi.fn(),
      resume: vi.fn(),
      getVoices: vi.fn(() => []),
    };

    class FakeUtterance {
      rate = 1;
      pitch = 1;
      voice = null;
      onstart: (() => void) | null = null;
      onend: (() => void) | null = null;
      onerror: (() => void) | null = null;
      constructor(public text: string) {}
    }

    vi.stubGlobal('speechSynthesis', mockSpeechSynthesis);
    vi.stubGlobal('SpeechSynthesisUtterance', FakeUtterance);

    try {
      const tts = new BrowserTtsService();
      const firstEnd = vi.fn();
      const secondEnd = vi.fn();

      tts.speak('First', { onEnd: firstEnd });
      tts.cancel();
      tts.speak('Second', { onEnd: secondEnd });

      // Simulate stale onend from cancelled first utterance
      utterances[0]?.onend?.();
      expect(firstEnd).not.toHaveBeenCalled();

      // Current utterance callback fires normally
      utterances[1]?.onend?.();
      expect(secondEnd).toHaveBeenCalledTimes(1);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
