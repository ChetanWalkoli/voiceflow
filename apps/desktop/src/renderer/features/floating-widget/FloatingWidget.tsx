import { useEffect, useRef, useState } from 'react';
import {
  DEFAULT_ACTIVATION_SHORTCUT,
  type AudioCaptureState,
  type FloatingWidgetState,
  type ResolvedTheme,
  type SpeechLanguage,
  type SpeechProviderId,
  type SpeechSessionState,
  type TextInsertionStatus,
  type ThemeMode,
} from '@voiceflow/shared-types';
import { getVoiceflowApi } from '../../lib/ipc-client';
import { AudioEngine } from '../audio';
import { formatAcceleratorForDisplay } from '../settings/shortcut-format';
import { FloatingWidgetHeader } from './FloatingWidgetHeader';

function resolveTheme(mode: ThemeMode): ResolvedTheme {
  if (mode === 'system') {
    if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
      return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    }
    return 'light';
  }
  return mode;
}

export function FloatingWidget() {
  const [state, setState] = useState<FloatingWidgetState>(() =>
    getVoiceflowApi() ? 'ready' : 'unavailable',
  );
  const [captureState, setCaptureState] = useState<AudioCaptureState>('idle');
  const [speechState, setSpeechState] = useState<SpeechSessionState>('idle');
  const [audioLevel, setAudioLevel] = useState(0);
  const [finalTranscript, setFinalTranscript] = useState('');
  const [interimTranscript, setInterimTranscript] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(() =>
    getVoiceflowApi() ? null : 'Desktop IPC bridge unavailable.',
  );
  const [shortcut, setShortcut] = useState<string>(DEFAULT_ACTIVATION_SHORTCUT);
  const [selectedMicId, setSelectedMicId] = useState<string | null>(null);
  const [speechLanguage, setSpeechLanguage] = useState<SpeechLanguage>('en');
  const [speechProvider, setSpeechProvider] = useState<SpeechProviderId>('deepgram');
  const [activeMode, setActiveMode] = useState<'voice_typing' | 'voice_command'>(
    'voice_typing',
  );
  const [commandMessage, setCommandMessage] = useState<string | null>(null);
  const [insertionStatus, setInsertionStatus] = useState<TextInsertionStatus | null>(
    null,
  );
  const [themeMode, setThemeMode] = useState<ThemeMode>('system');

  const engineRef = useRef<AudioEngine | null>(null);
  const sessionIdRef = useRef<string | null>(null);
  const chunkSeqRef = useRef(0);
  const seenTranscriptSeqRef = useRef<Set<number>>(new Set());

  useEffect(() => {
    const engine = new AudioEngine();
    engineRef.current = engine;

    const handleBeforeUnload = () => {
      void engine.dispose();
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    window.addEventListener('pagehide', handleBeforeUnload);

    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload);
      window.removeEventListener('pagehide', handleBeforeUnload);
      void engine.dispose();
      engineRef.current = null;
    };
  }, []);

  useEffect(() => {
    const apply = () => {
      document.documentElement.setAttribute('data-theme', resolveTheme(themeMode));
    };

    apply();

    if (
      themeMode !== 'system' ||
      typeof window === 'undefined' ||
      typeof window.matchMedia !== 'function'
    ) {
      return;
    }

    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
    const handleChange = () => apply();
    mediaQuery.addEventListener('change', handleChange);
    return () => mediaQuery.removeEventListener('change', handleChange);
  }, [themeMode]);

  useEffect(() => {
    const api = getVoiceflowApi();
    if (!api) {
      return;
    }

    let cancelled = false;

    void Promise.all([
      api.settings.getAll(),
      api.widget.getStatus(),
      api.speech.getStatus(),
      api.insertion.getStatus(),
    ])
      .then(([settings, widgetStatus, currentSpeechStatus, currentInsertionStatus]) => {
        if (cancelled) {
          return;
        }
        setThemeMode(settings.theme);
        setShortcut(settings.activationShortcut);
        setSelectedMicId(settings.selectedMicrophoneId);
        setSpeechLanguage(settings.speechLanguage);
        setSpeechProvider(settings.speechProvider);
        setState(widgetStatus.state === 'idle' ? 'ready' : widgetStatus.state);
        setSpeechState(currentSpeechStatus.state);
        setInsertionStatus(currentInsertionStatus);
        setErrorMessage(widgetStatus.error ?? currentSpeechStatus.error);
      })
      .catch(() => {
        if (cancelled) {
          return;
        }
        setState('unavailable');
        setErrorMessage('Unable to load widget state.');
      });

    const unsubscribeTheme = api.widget.onThemeChanged((nextTheme) => {
      setThemeMode(nextTheme);
    });

    const unsubscribeTranscript = api.speech.onTranscript((segment) => {
      if (segment.sessionId !== sessionIdRef.current) {
        return;
      }
      if (seenTranscriptSeqRef.current.has(segment.sequence)) {
        return;
      }
      seenTranscriptSeqRef.current.add(segment.sequence);

      if (segment.isFinal) {
        const trimmed = segment.text.trim();
        if (trimmed) {
          setFinalTranscript((prev) => (prev ? `${prev} ${trimmed}` : trimmed));
        }
        setInterimTranscript('');
      } else {
        setInterimTranscript(segment.text);
      }
    });

    const unsubscribeSpeechStatus = api.speech.onStatusChanged((status) => {
      setSpeechState(status.state);
      if (status.sessionId) {
        sessionIdRef.current = status.sessionId;
      } else if (status.state === 'idle' || status.state === 'error') {
        sessionIdRef.current = null;
      }
      if (status.error) {
        setErrorMessage(status.error);
      }
    });

    const unsubscribeInsertion = api.insertion.onStatusChanged((status) => {
      setInsertionStatus(status);
    });

    return () => {
      cancelled = true;
      unsubscribeTheme();
      unsubscribeTranscript();
      unsubscribeSpeechStatus();
      unsubscribeInsertion();
    };
  }, []);

  const stopAll = async () => {
    const engine = engineRef.current;
    if (engine) {
      await engine.stopCapture();
    }
    setAudioLevel(0);
    setInterimTranscript('');
    const api = getVoiceflowApi();
    if (api) {
      await api.speech.stopSession();
    }
    sessionIdRef.current = null;
  };

  const handleToggleTranscription = () => {
    const api = getVoiceflowApi();
    const engine = engineRef.current;
    if (!api || !engine) {
      return;
    }

    if (speechState === 'listening' || captureState === 'capturing') {
      void stopAll();
      return;
    }

    setErrorMessage(null);
    setInterimTranscript('');
    seenTranscriptSeqRef.current.clear();
    chunkSeqRef.current = 0;

    void (async () => {
      const started = await api.speech.startSession({ language: speechLanguage });
      if (!started.ok || !started.status.sessionId) {
        setErrorMessage(started.status.error ?? 'Unable to connect to Deepgram.');
        setSpeechState(started.status.state);
        return;
      }

      const activeSessionId = started.status.sessionId;
      sessionIdRef.current = activeSessionId;

      const micOk = await engine.startCapture({
        deviceId: selectedMicId,
        onLevel: (level) => setAudioLevel(level),
        onChunk: (chunk) => {
          if (sessionIdRef.current !== activeSessionId) {
            return;
          }
          const bytes = new Uint8Array(
            chunk.data.buffer,
            chunk.data.byteOffset,
            chunk.data.byteLength,
          );
          api.speech.sendAudioChunk({
            sessionId: activeSessionId,
            sequence: chunkSeqRef.current++,
            data: bytes,
          });
        },
        onStateChange: (nextState, error) => {
          setCaptureState(nextState);
          if (nextState === 'error') {
            setErrorMessage(error);
            void api.speech.stopSession();
            sessionIdRef.current = null;
          }
        },
      });

      if (!micOk) {
        await api.speech.stopSession();
        sessionIdRef.current = null;
      }
    })();
  };

  const handleHide = () => {
    void stopAll();
    const api = getVoiceflowApi();
    if (api) {
      void api.widget.hide();
    }
  };

  const handleOpenMain = () => {
    const api = getVoiceflowApi();
    if (api) {
      void api.widget.openMain();
    }
  };

  const handleToggleCommandMode = () => {
    const api = getVoiceflowApi();
    const engine = engineRef.current;
    if (!api || !engine || state === 'unavailable') {
      return;
    }

    if (isListening && activeMode === 'voice_command') {
      void stopAll();
      setActiveMode('voice_typing');
      setCommandMessage('Command cancelled.');
      return;
    }

    setErrorMessage(null);
    setCommandMessage(null);
    setInterimTranscript('');
    seenTranscriptSeqRef.current.clear();
    chunkSeqRef.current = 0;

    void (async () => {
      if (api.commands && typeof api.commands.getSettings === 'function') {
        const cmdSettings = await api.commands.getSettings();
        if (!cmdSettings.enabled) {
          setErrorMessage('Voice commands are disabled. Enable them in Settings.');
          return;
        }
      }

      const started = await api.speech.startSession({
        language: speechLanguage,
        purpose: 'voice_command',
      });
      if (!started.ok || !started.status.sessionId) {
        setErrorMessage(
          started.status.error ?? 'Unable to start voice command mode.',
        );
        return;
      }

      setActiveMode('voice_command');
      const activeSessionId = started.status.sessionId;
      sessionIdRef.current = activeSessionId;

      const micOk = await engine.startCapture({
        deviceId: selectedMicId,
        onLevel: (level) => setAudioLevel(level),
        onChunk: (chunk) => {
          if (sessionIdRef.current !== activeSessionId) {
            return;
          }
          const bytes = new Uint8Array(
            chunk.data.buffer,
            chunk.data.byteOffset,
            chunk.data.byteLength,
          );
          api.speech.sendAudioChunk({
            sessionId: activeSessionId,
            sequence: chunkSeqRef.current++,
            data: bytes,
          });
        },
        onStateChange: (nextState, error) => {
          setCaptureState(nextState);
          if (nextState === 'error') {
            setErrorMessage(error);
            void api.speech.stopSession();
            sessionIdRef.current = null;
            setActiveMode('voice_typing');
          }
        },
      });

      if (!micOk) {
        await api.speech.stopSession();
        sessionIdRef.current = null;
        setActiveMode('voice_typing');
      }
    })();
  };

  const isListening = speechState === 'listening' || captureState === 'capturing';
  const isTransitioning =
    speechState === 'connecting' ||
    speechState === 'finalizing' ||
    captureState === 'requesting-permission' ||
    captureState === 'stopping';

  const providerLabel = speechProvider === 'whisper-local' ? 'Whisper' : 'Deepgram';

  const isCommandMode = activeMode === 'voice_command';

  const statusLabel =
    isCommandMode && isListening
      ? `Command Mode: Listening (${providerLabel})`
      : isCommandMode && speechState === 'connecting'
        ? 'Command Mode: Connecting...'
        : isCommandMode && speechState === 'finalizing'
          ? 'Command Mode: Processing...'
          : speechState === 'connecting'
            ? `Connecting to ${providerLabel}...`
            : speechState === 'finalizing'
              ? 'Finalizing transcript...'
              : isListening
                ? `Listening (${providerLabel})`
                : speechState === 'error' || captureState === 'error'
                  ? 'Error'
                  : commandMessage
                    ? commandMessage
                    : insertionStatus?.state === 'sent'
                      ? 'Text sent'
                      : insertionStatus?.state === 'target-unavailable'
                        ? 'Target unavailable'
                        : insertionStatus?.state === 'failed'
                          ? 'Insertion failed'
                          : insertionStatus?.target
                            ? `Target: ${insertionStatus.target.title.slice(0, 22)}`
                            : `Ready (${providerLabel})`;

  const levelPct = Math.round(Math.max(0, Math.min(1, audioLevel)) * 100);

  return (
    <div className="floating-widget" aria-label="Voiceflow AI Floating Widget">
      <FloatingWidgetHeader
        state={state}
        onOpenMain={handleOpenMain}
        onHide={handleHide}
      />

      <div className="widget-status-bar">
        <span className="widget-status-label" role="status" aria-live="polite">
          {statusLabel}
        </span>
        {isListening ? (
          <div
            className="widget-level-track widget-level-track--inline"
            role="progressbar"
            aria-label="Microphone input level"
            aria-valuenow={levelPct}
            aria-valuemin={0}
            aria-valuemax={100}
          >
            <div className="widget-level-fill" style={{ width: `${levelPct}%` }} />
          </div>
        ) : null}
      </div>

      <div className="widget-transcript" aria-label="Live transcript">
        {finalTranscript || interimTranscript ? (
          <p className="widget-transcript-text">
            <span>{finalTranscript}</span>
            {interimTranscript ? (
              <span className="widget-transcript-interim">
                {finalTranscript ? ' ' : ''}
                {interimTranscript}
              </span>
            ) : null}
          </p>
        ) : (
          <p className="widget-transcript-placeholder">
            Click Start Mic to stream audio to Deepgram.
          </p>
        )}
      </div>

      {errorMessage ? (
        <p className="widget-error-text" role="alert">
          {errorMessage}
        </p>
      ) : null}

      <footer className="widget-footer">
        <span className="widget-shortcut">{formatAcceleratorForDisplay(shortcut)}</span>
        <div className="widget-footer-actions">
          {finalTranscript ? (
            <button
              type="button"
              className="widget-open-link"
              onClick={() => {
                setFinalTranscript('');
                setInterimTranscript('');
              }}
            >
              Clear
            </button>
          ) : null}
          <button
            type="button"
            className="widget-open-link"
            disabled={state === 'unavailable' || isTransitioning}
            onClick={handleToggleCommandMode}
          >
            {isListening && isCommandMode ? 'Cancel' : 'Command'}
          </button>
          <button
            type="button"
            className={`widget-capture-button ${isListening && !isCommandMode ? 'widget-capture-button--active' : ''}`}
            disabled={
              state === 'unavailable' ||
              isTransitioning ||
              (isListening && isCommandMode)
            }
            onClick={handleToggleTranscription}
          >
            {isListening && !isCommandMode ? 'Stop' : 'Start Mic'}
          </button>
        </div>
      </footer>
    </div>
  );
}
