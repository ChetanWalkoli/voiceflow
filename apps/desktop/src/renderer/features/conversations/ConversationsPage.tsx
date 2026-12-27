import { useEffect, useRef, useState } from 'react';
import {
  CONVERSATION_LIMITS,
  type ConversationMessage,
  type ConversationSettings,
  type ConversationSummary,
  type ConversationTurnState,
  type TranscriptSegment,
} from '@voiceflow/shared-types';
import { Badge } from '../../components/ui/Badge';
import { Card } from '../../components/ui/Card';
import { getVoiceflowApi } from '../../lib/ipc-client';
import { useAppStore } from '../../stores/use-app-store';
import { AudioEngine } from '../audio/audio-engine';
import { BrowserTtsService, type TtsVoiceInfo } from './tts-service';

function formatTurnState(state: ConversationTurnState): string {
  switch (state) {
    case 'listening':
      return 'Listening...';
    case 'transcribing':
      return 'Transcribing...';
    case 'processing':
      return 'Thinking...';
    case 'responding':
      return 'Responding...';
    case 'speaking':
      return 'Speaking...';
    case 'interrupted':
      return 'Interrupted';
    case 'error':
      return 'Error';
    default:
      return 'Ready';
  }
}

export function ConversationsPage() {
  const speechProvider = useAppStore((state) => state.settings.speechProvider);
  const speechLanguage = useAppStore((state) => state.settings.speechLanguage);

  const [conversations, setConversations] = useState<readonly ConversationSummary[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeId, setActiveId] = useState<string | null>(null);
  const [messages, setMessages] = useState<readonly ConversationMessage[]>([]);
  const [turnState, setTurnState] = useState<ConversationTurnState>('idle');
  const [draftText, setDraftText] = useState('');
  const [interimText, setInterimText] = useState('');
  const [streamingText, setStreamingText] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [renameId, setRenameId] = useState<string | null>(null);
  const [renameTitle, setRenameTitle] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const [ttsSettings, setTtsSettings] = useState<ConversationSettings | null>(null);
  const [voices, setVoices] = useState<readonly TtsVoiceInfo[]>([]);

  const ttsRef = useRef<BrowserTtsService | null>(null);
  const audioEngineRef = useRef<AudioEngine | null>(null);
  const activeRequestIdRef = useRef<string | null>(null);
  const activeConversationIdRef = useRef<string | null>(null);
  const activeSessionIdRef = useRef<string | null>(null);
  const chunkSequenceRef = useRef(0);
  const lastSpokenMessageIdRef = useRef<string | null>(null);

  useEffect(() => {
    activeConversationIdRef.current = activeId;
  }, [activeId]);

  const loadConversations = async (search?: string) => {
    const api = getVoiceflowApi();
    if (!api) {
      return;
    }
    if (!ttsRef.current) {
      ttsRef.current = new BrowserTtsService();
    }
    const page = await api.conversation.list(search ? { search } : {});
    setConversations(page.items);
  };

  useEffect(() => {
    const api = getVoiceflowApi();
    if (!api) {
      return;
    }
    if (!ttsRef.current) {
      ttsRef.current = new BrowserTtsService();
    }

    let cancelled = false;
    void Promise.all([
      api.conversation.list({}),
      api.conversation.getSettings(),
    ])
      .then(([page, settings]) => {
        if (cancelled) {
          return;
        }
        setConversations(page.items);
        setTtsSettings(settings);
        ttsRef.current?.setVoice(settings.ttsVoiceUri);
        ttsRef.current?.setRate(settings.ttsRate);
        ttsRef.current?.setPitch(settings.ttsPitch);
        setVoices(ttsRef.current?.getVoices() ?? []);
      })
      .catch(() => {
        if (!cancelled) {
          setErrorMessage('Unable to load AI conversations.');
        }
      });

    const unsubStream = api.conversation.onStreamEvent((event) => {
      if (
        event.requestId !== activeRequestIdRef.current ||
        event.conversationId !== activeConversationIdRef.current
      ) {
        return;
      }
      if (event.type === 'delta' && event.delta) {
        setTurnState('responding');
        setStreamingText((prev) => prev + event.delta);
      } else if (event.type === 'error' && event.error) {
        setErrorMessage(event.error.message);
        setTurnState('error');
      } else if (event.type === 'cancelled') {
        setTurnState('interrupted');
      }
    });

    const unsubTranscript = api.speech.onTranscript((segment: TranscriptSegment) => {
      if (!activeSessionIdRef.current || segment.sessionId !== activeSessionIdRef.current) {
        return;
      }
      if (segment.isFinal) {
        setInterimText('');
        setDraftText((prev) => (prev ? `${prev} ${segment.text}` : segment.text).trim());
      } else {
        setInterimText(segment.text);
      }
    });

    return () => {
      cancelled = true;
      unsubStream();
      unsubTranscript();
      ttsRef.current?.cancel();
      if (activeRequestIdRef.current) {
        void api.conversation.cancel({ requestId: activeRequestIdRef.current });
        activeRequestIdRef.current = null;
      }
      if (activeSessionIdRef.current) {
        void api.speech.stopSession();
        activeSessionIdRef.current = null;
      }
      void audioEngineRef.current?.stopCapture();
    };
  }, []);

  useEffect(() => {
    const api = getVoiceflowApi();
    if (!api || !activeId) {
      return;
    }

    let cancelled = false;
    void api.conversation
      .getMessages({ conversationId: activeId })
      .then((page) => {
        if (!cancelled) {
          setMessages(page.items);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setErrorMessage('Unable to load conversation messages.');
        }
      });

    return () => {
      cancelled = true;
    };
  }, [activeId]);

  const handleNewConversation = async () => {
    const api = getVoiceflowApi();
    if (!api) {
      return;
    }
    if (!ttsRef.current) {
      ttsRef.current = new BrowserTtsService();
    }
    setErrorMessage(null);
    const created = await api.conversation.create({});
    setConversations((prev) => [created, ...prev]);
    setActiveId(created.id);
    setMessages([]);
    setStreamingText('');
    setDraftText('');
    setInterimText('');
    setTurnState('idle');
  };

  const handleSelectConversation = (id: string) => {
    const api = getVoiceflowApi();
    ttsRef.current?.cancel();
    if (activeRequestIdRef.current && api) {
      void api.conversation.cancel({ requestId: activeRequestIdRef.current });
      activeRequestIdRef.current = null;
    }
    if (activeSessionIdRef.current && api) {
      void audioEngineRef.current?.stopCapture();
      void api.speech.stopSession();
      activeSessionIdRef.current = null;
    }
    setActiveId(id);
    setStreamingText('');
    setInterimText('');
    setErrorMessage(null);
    setTurnState('idle');
  };

  const handleRenameSubmit = async () => {
    const api = getVoiceflowApi();
    if (!api || !renameId || !renameTitle.trim()) {
      return;
    }
    const updated = await api.conversation.rename({
      id: renameId,
      title: renameTitle.trim(),
    });
    setConversations((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
    setRenameId(null);
    setRenameTitle('');
  };

  const handleDeleteConversation = async (id: string) => {
    const api = getVoiceflowApi();
    if (!api) {
      return;
    }
    if (!ttsRef.current) {
      ttsRef.current = new BrowserTtsService();
    }
    await api.conversation.delete({ id });
    setConversations((prev) => prev.filter((c) => c.id !== id));
    setConfirmDeleteId(null);
    if (activeId === id) {
      setActiveId(null);
      setMessages([]);
      setStreamingText('');
      setTurnState('idle');
    }
  };

  const speakAssistantMessage = (message: ConversationMessage) => {
    if (
      !ttsSettings?.ttsEnabled ||
      lastSpokenMessageIdRef.current === message.id ||
      !ttsRef.current?.isAvailable()
    ) {
      setTurnState('idle');
      return;
    }
    lastSpokenMessageIdRef.current = message.id;
    const started = ttsRef.current.speak(message.content, {
      onStart: () => setTurnState('speaking'),
      onEnd: () => setTurnState('idle'),
      onError: () => setTurnState('idle'),
    });
    if (!started) {
      setTurnState('idle');
    }
  };

  const handleSendText = async (overrideText?: string) => {
    const api = getVoiceflowApi();
    const content = (overrideText ?? draftText).trim();
    if (!api || !content || content.length > CONVERSATION_LIMITS.maxMessageChars) {
      return;
    }

    setErrorMessage(null);
    let conversationId = activeId;
    if (!conversationId) {
      const created = await api.conversation.create({});
      conversationId = created.id;
      setActiveId(conversationId);
      setConversations((prev) => [created, ...prev]);
    }

    const requestId = `turn-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    activeRequestIdRef.current = requestId;
    setTurnState('processing');
    setStreamingText('');
    setDraftText('');
    setInterimText('');

    try {
      const result = await api.conversation.sendMessage({
        conversationId,
        requestId,
        content,
      });

      if (activeRequestIdRef.current !== requestId) {
        return;
      }

      if (result.userMessage) {
        setMessages((prev) => [...prev, result.userMessage!]);
      }
      if (result.status === 'completed' && result.assistantMessage) {
        setStreamingText('');
        setMessages((prev) => [...prev, result.assistantMessage!]);
        void loadConversations(searchQuery);
        speakAssistantMessage(result.assistantMessage);
      } else if (result.status === 'cancelled') {
        setStreamingText('');
        setTurnState('interrupted');
      } else {
        setStreamingText('');
        setErrorMessage(result.error?.message ?? 'Unable to generate a response.');
        setTurnState('error');
      }
    } catch {
      if (activeRequestIdRef.current === requestId) {
        setStreamingText('');
        setErrorMessage('Failed to send message.');
        setTurnState('error');
      }
    } finally {
      if (activeRequestIdRef.current === requestId) {
        activeRequestIdRef.current = null;
      }
    }
  };

  const handleStartListening = async () => {
    const api = getVoiceflowApi();
    if (!api) {
      return;
    }
    if (!ttsRef.current) {
      ttsRef.current = new BrowserTtsService();
    }
    ttsRef.current?.cancel();
    setErrorMessage(null);
    setInterimText('');

    const started = await api.speech.startSession({
      language: speechLanguage,
      purpose: 'conversation',
    });
    if (!started.ok || !started.status.sessionId) {
      setErrorMessage(started.status.error ?? 'Unable to start speech recognition.');
      setTurnState('error');
      return;
    }

    activeSessionIdRef.current = started.status.sessionId;
    chunkSequenceRef.current = 0;

    if (!audioEngineRef.current) {
      audioEngineRef.current = new AudioEngine();
    }
    try {
      const ok = await audioEngineRef.current.startCapture({
        onChunk: (chunk) => {
          if (!activeSessionIdRef.current) {
            return;
          }
          api.speech.sendAudioChunk({
            sessionId: activeSessionIdRef.current,
            sequence: chunkSequenceRef.current++,
            data: new Uint8Array(
              chunk.data.buffer,
              chunk.data.byteOffset,
              chunk.data.byteLength,
            ),
          });
        },
        onStateChange: (state, error) => {
          if (state === 'error' && error) {
            setErrorMessage(error);
            setTurnState('error');
          }
        },
      });
      if (!ok) {
        await api.speech.stopSession();
        activeSessionIdRef.current = null;
        setTurnState('error');
        return;
      }
      setTurnState('listening');
    } catch {
      await api.speech.stopSession();
      activeSessionIdRef.current = null;
      setErrorMessage('Microphone capture failed.');
      setTurnState('error');
    }
  };

  const handleFinishTurn = async () => {
    const api = getVoiceflowApi();
    if (!api) {
      return;
    }
    if (!ttsRef.current) {
      ttsRef.current = new BrowserTtsService();
    }
    setTurnState('transcribing');
    await audioEngineRef.current?.stopCapture();
    await api.speech.stopSession();
    activeSessionIdRef.current = null;
    setInterimText('');
    if (draftText.trim()) {
      await handleSendText(draftText);
    } else {
      setTurnState('idle');
    }
  };

  const handleInterrupt = async () => {
    const api = getVoiceflowApi();
    ttsRef.current?.cancel();
    if (activeSessionIdRef.current && api) {
      await audioEngineRef.current?.stopCapture();
      await api.speech.stopSession();
      activeSessionIdRef.current = null;
    }
    if (activeRequestIdRef.current && api) {
      await api.conversation.cancel({ requestId: activeRequestIdRef.current });
      activeRequestIdRef.current = null;
    }
    setInterimText('');
    setStreamingText('');
    setTurnState('idle');
  };

  const handleUpdateTts = async (patch: Partial<ConversationSettings>) => {
    const api = getVoiceflowApi();
    if (!api) {
      return;
    }
    if (!ttsRef.current) {
      ttsRef.current = new BrowserTtsService();
    }
    const updated = await api.conversation.updateSettings(patch);
    setTtsSettings(updated);
    ttsRef.current?.setVoice(updated.ttsVoiceUri);
    ttsRef.current?.setRate(updated.ttsRate);
    ttsRef.current?.setPitch(updated.ttsPitch);
    if (!updated.ttsEnabled) {
      ttsRef.current?.cancel();
    }
  };

  return (
    <div style={{ display: 'grid', gridTemplateColumns: '260px 1fr', gap: 16 }}>
      <Card title="Conversations">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <button
            type="button"
            className="button-secondary"
            onClick={() => void handleNewConversation()}
          >
            New Conversation
          </button>
          <input
            type="search"
            className="settings-select"
            aria-label="Search conversations"
            placeholder="Search conversations..."
            value={searchQuery}
            onChange={(e) => {
              const next = e.target.value;
              setSearchQuery(next);
              void loadConversations(next);
            }}
          />

          {conversations.length === 0 ? (
            <p className="card-body" style={{ fontSize: 13 }}>
              No conversations yet.
            </p>
          ) : (
            <ul className="history-list" aria-label="Conversation list">
              {conversations.map((conv) => (
                <li
                  key={conv.id}
                  className="history-item"
                  style={{
                    flexDirection: 'column',
                    alignItems: 'stretch',
                    gap: 4,
                  }}
                >
                  {renameId === conv.id ? (
                    <div style={{ display: 'flex', gap: 4 }}>
                      <input
                        type="text"
                        className="settings-select"
                        style={{ flex: 1 }}
                        aria-label="Rename conversation"
                        maxLength={CONVERSATION_LIMITS.maxTitleLength}
                        value={renameTitle}
                        onChange={(e) => setRenameTitle(e.target.value)}
                      />
                      <button
                        type="button"
                        className="button-secondary"
                        onClick={() => void handleRenameSubmit()}
                      >
                        Save
                      </button>
                    </div>
                  ) : (
                    <>
                      <button
                        type="button"
                        className="nav-item"
                        aria-current={activeId === conv.id ? 'true' : undefined}
                        onClick={() => handleSelectConversation(conv.id)}
                      >
                        <span style={{ fontSize: 13 }}>{conv.title}</span>
                      </button>
                      <div style={{ display: 'flex', gap: 4 }}>
                        {confirmDeleteId === conv.id ? (
                          <>
                            <button
                              type="button"
                              className="button-danger"
                              onClick={() => void handleDeleteConversation(conv.id)}
                            >
                              Confirm Delete
                            </button>
                            <button
                              type="button"
                              className="button-secondary"
                              onClick={() => setConfirmDeleteId(null)}
                            >
                              Cancel
                            </button>
                          </>
                        ) : (
                          <>
                            <button
                              type="button"
                              className="button-secondary"
                              onClick={() => {
                                setRenameId(conv.id);
                                setRenameTitle(conv.title);
                              }}
                            >
                              Rename
                            </button>
                            <button
                              type="button"
                              className="button-secondary"
                              onClick={() => setConfirmDeleteId(conv.id)}
                            >
                              Delete
                            </button>
                          </>
                        )}
                      </div>
                    </>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      </Card>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <Card title="Voice Assistant">
          <div className="settings-row" style={{ marginBottom: 12 }}>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              <Badge variant={turnState === 'error' ? 'neutral' : 'ok'}>
                {formatTurnState(turnState)}
              </Badge>
              <Badge variant="neutral">
                {speechProvider === 'whisper-local'
                  ? 'Whisper (batch)'
                  : 'Deepgram (realtime)'}
              </Badge>
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              {turnState === 'listening' ? (
                <button
                  type="button"
                  className="button-secondary"
                  onClick={() => void handleFinishTurn()}
                >
                  Finish Turn
                </button>
              ) : (
                <button
                  type="button"
                  className="button-secondary"
                  disabled={
                    turnState === 'processing' ||
                    turnState === 'responding' ||
                    turnState === 'transcribing'
                  }
                  onClick={() => void handleStartListening()}
                >
                  Start Listening
                </button>
              )}
              <button
                type="button"
                className="button-danger"
                disabled={turnState === 'idle'}
                onClick={() => void handleInterrupt()}
              >
                Interrupt
              </button>
            </div>
          </div>

          {errorMessage ? (
            <p className="shortcut-error-text" role="alert">
              {errorMessage}
            </p>
          ) : null}

          <div
            role="log"
            aria-label="Conversation messages"
            style={{
              minHeight: 220,
              maxHeight: 420,
              overflowY: 'auto',
              display: 'flex',
              flexDirection: 'column',
              gap: 10,
              marginBottom: 12,
            }}
          >
            {messages.length === 0 && !streamingText ? (
              <p className="card-body">
                Start listening or type a message to begin a conversation with Gemini.
              </p>
            ) : (
              messages.map((msg) => (
                <div
                  key={msg.id}
                  style={{
                    padding: '10px 12px',
                    borderRadius: 8,
                    border: '1px solid var(--border-subtle)',
                    alignSelf: msg.role === 'user' ? 'flex-end' : 'flex-start',
                    maxWidth: '85%',
                  }}
                >
                  <div style={{ fontSize: 11, opacity: 0.7, marginBottom: 4 }}>
                    {msg.role === 'user' ? 'You' : 'Voiceflow AI'}
                  </div>
                  <div style={{ fontSize: 14, whiteSpace: 'pre-wrap' }}>{msg.content}</div>
                </div>
              ))
            )}

            {streamingText ? (
              <div
                style={{
                  padding: '10px 12px',
                  borderRadius: 8,
                  border: '1px solid var(--border-subtle)',
                  alignSelf: 'flex-start',
                  maxWidth: '85%',
                }}
              >
                <div style={{ fontSize: 11, opacity: 0.7, marginBottom: 4 }}>
                  Voiceflow AI (streaming...)
                </div>
                <div style={{ fontSize: 14, whiteSpace: 'pre-wrap' }}>{streamingText}</div>
              </div>
            ) : null}
          </div>

          {interimText ? (
            <p className="card-body" style={{ fontSize: 12, fontStyle: 'italic' }}>
              Hearing: {interimText}
            </p>
          ) : null}

          <div style={{ display: 'flex', gap: 8 }}>
            <input
              type="text"
              className="settings-select"
              style={{ flex: 1 }}
              aria-label="Conversation message"
              placeholder="Type a message or click Start Listening..."
              maxLength={CONVERSATION_LIMITS.maxMessageChars}
              value={draftText}
              onChange={(e) => setDraftText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  void handleSendText();
                }
              }}
            />
            <button
              type="button"
              className="button-secondary"
              disabled={!draftText.trim() || turnState === 'processing'}
              onClick={() => void handleSendText()}
            >
              Send
            </button>
          </div>
        </Card>

        {ttsSettings ? (
          <Card title="Voice Output (Speech Synthesis)">
            <div className="settings-rows">
              <label className="settings-row">
                <span>Speak assistant responses aloud</span>
                <input
                  type="checkbox"
                  checked={ttsSettings.ttsEnabled}
                  onChange={(e) =>
                    void handleUpdateTts({ ttsEnabled: e.target.checked })
                  }
                />
              </label>

              {voices.length > 0 ? (
                <label className="settings-row">
                  <span>Voice</span>
                  <select
                    className="settings-select"
                    aria-label="TTS voice"
                    value={ttsSettings.ttsVoiceUri ?? ''}
                    onChange={(e) =>
                      void handleUpdateTts({
                        ttsVoiceUri: e.target.value || null,
                      })
                    }
                  >
                    <option value="">System default</option>
                    {voices.map((v) => (
                      <option key={v.voiceURI} value={v.voiceURI}>
                        {v.name} ({v.lang})
                      </option>
                    ))}
                  </select>
                </label>
              ) : null}

              <label className="settings-row">
                <span>Speaking speed ({ttsSettings.ttsRate.toFixed(1)}x)</span>
                <input
                  type="range"
                  aria-label="Speaking speed"
                  min={CONVERSATION_LIMITS.minTtsRate}
                  max={CONVERSATION_LIMITS.maxTtsRate}
                  step={0.1}
                  value={ttsSettings.ttsRate}
                  onChange={(e) =>
                    void handleUpdateTts({ ttsRate: Number(e.target.value) })
                  }
                />
              </label>
            </div>
          </Card>
        ) : null}
      </div>
    </div>
  );
}
