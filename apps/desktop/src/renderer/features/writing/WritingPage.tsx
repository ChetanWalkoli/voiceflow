import { useEffect, useRef, useState } from 'react';
import {
  WRITING_LIMITS,
  type GeminiCredentialStatus,
  type GeminiModelDescriptor,
  type GeminiModelId,
  type WritingContextDescriptor,
  type WritingOperation,
  type WritingRequest,
  type WritingRewriteStyle,
  type WritingSummaryStyle,
  type WritingTargetLanguage,
  type WritingTone,
} from '@voiceflow/shared-types';
import { Badge } from '../../components/ui/Badge';
import { Card } from '../../components/ui/Card';
import { getVoiceflowApi } from '../../lib/ipc-client';
import { useAppStore } from '../../stores/use-app-store';

const OPERATIONS: readonly {
  readonly id: WritingOperation;
  readonly label: string;
  readonly description: string;
}[] = [
  { id: 'grammar', label: 'Grammar', description: 'Fix grammar, spelling, and punctuation.' },
  { id: 'rewrite', label: 'Rewrite', description: 'Improve clarity and flow.' },
  { id: 'tone', label: 'Tone', description: 'Adjust tone while keeping meaning.' },
  { id: 'translate', label: 'Translate', description: 'English, Hindi, or Hinglish.' },
  { id: 'summarize', label: 'Summarize', description: 'Condense key points.' },
  { id: 'expand', label: 'Expand', description: 'Turn short notes into full writing.' },
];

const TONE_OPTIONS: readonly { readonly value: WritingTone; readonly label: string }[] = [
  { value: 'professional', label: 'Professional' },
  { value: 'formal', label: 'Formal' },
  { value: 'casual', label: 'Casual' },
  { value: 'friendly', label: 'Friendly' },
  { value: 'confident', label: 'Confident' },
  { value: 'polite', label: 'Polite' },
  { value: 'concise', label: 'Concise' },
];

const TARGET_LANGUAGES: readonly {
  readonly value: WritingTargetLanguage;
  readonly label: string;
}[] = [
  { value: 'en', label: 'English' },
  { value: 'hi', label: 'Hindi (Devanagari)' },
  { value: 'hinglish', label: 'Hinglish (Roman)' },
];

export function WritingPage() {
  const setRoute = useAppStore((state) => state.setRoute);
  const writingDraftText = useAppStore((state) => state.writingDraftText);
  const clearWritingDraft = useAppStore((state) => state.clearWritingDraft);

  const [credStatus, setCredStatus] = useState<GeminiCredentialStatus | null>(null);
  const [models, setModels] = useState<readonly GeminiModelDescriptor[]>([]);
  const [modelId, setModelId] = useState<GeminiModelId>('gemini-3.5-flash-lite');
  const [contexts, setContexts] = useState<readonly WritingContextDescriptor[]>([]);
  const [contextId, setContextId] = useState<string>('general');

  const [inputText, setInputText] = useState(() => writingDraftText);
  const [operation, setOperation] = useState<WritingOperation>('grammar');
  const [rewriteStyle, setRewriteStyle] = useState<WritingRewriteStyle>('natural');
  const [tone, setTone] = useState<WritingTone>('professional');
  const [targetLanguage, setTargetLanguage] = useState<WritingTargetLanguage>('en');
  const [summaryStyle, setSummaryStyle] = useState<WritingSummaryStyle>('short');

  const [outputText, setOutputText] = useState<string | null>(null);
  const [submittedSource, setSubmittedSource] = useState<string | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [noticeMessage, setNoticeMessage] = useState<string | null>(null);
  const [copySuccess, setCopySuccess] = useState(false);
  const [isInserting, setIsInserting] = useState(false);

  const activeRequestIdRef = useRef<string | null>(null);

  useEffect(() => {
    if (writingDraftText) {
      clearWritingDraft();
    }
  }, [writingDraftText, clearWritingDraft]);

  useEffect(() => {
    const api = getVoiceflowApi();
    if (!api) {
      return;
    }

    let cancelled = false;
    void Promise.all([
      api.writing.getCredentialStatus(),
      api.writing.getModels(),
    ])
      .then(([status, modelList]) => {
        if (cancelled) {
          return;
        }
        setCredStatus(status);
        setModels(modelList);
        const defaultModel = modelList.find((m) => m.isDefault);
        if (defaultModel) {
          setModelId(defaultModel.id);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setErrorMessage('Unable to load Gemini configuration.');
        }
      });

    if (api.personalization && typeof api.personalization.listContexts === 'function') {
      void Promise.all([
        api.personalization.listContexts(),
        typeof api.personalization.getPreferences === 'function'
          ? api.personalization.getPreferences()
          : Promise.resolve(null),
      ])
        .then(([ctxList, loadedPrefs]) => {
          if (cancelled) {
            return;
          }
          setContexts(ctxList);
          if (
            loadedPrefs?.defaultContextId &&
            ctxList.some((ctx) => ctx.id === loadedPrefs.defaultContextId && ctx.enabled)
          ) {
            setContextId(loadedPrefs.defaultContextId);
          }
        })
        .catch(() => {
          // Non-fatal: keep General fallback
        });
    }

    return () => {
      cancelled = true;
    };
  }, []);

  const buildRequest = (): WritingRequest => {
    switch (operation) {
      case 'rewrite':
        return { operation: 'rewrite', inputText, modelId, style: rewriteStyle };
      case 'tone':
        return { operation: 'tone', inputText, modelId, tone };
      case 'translate':
        return { operation: 'translate', inputText, modelId, targetLanguage };
      case 'summarize':
        return { operation: 'summarize', inputText, modelId, summaryStyle };
      case 'expand':
        return { operation: 'expand', inputText, modelId };
      case 'grammar':
      default:
        return { operation: 'grammar', inputText, modelId };
    }
  };

  const handleGenerate = async () => {
    const api = getVoiceflowApi();
    if (!api || !inputText.trim() || inputText.length > WRITING_LIMITS.maxInputChars) {
      return;
    }

    const requestId = `writing-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    activeRequestIdRef.current = requestId;
    setIsGenerating(true);
    setErrorMessage(null);
    setNoticeMessage(null);
    setCopySuccess(false);

    try {
      const result = await api.writing.execute({
        requestId,
        ...(contextId ? { contextId } : {}),
        payload: buildRequest(),
      });

      if (activeRequestIdRef.current !== requestId) {
        return;
      }

      if (result.status === 'completed' && result.outputText) {
        setSubmittedSource(inputText);
        setOutputText(result.outputText);
      } else {
        setErrorMessage(
          result.error?.message ?? 'Gemini could not complete this request.',
        );
      }
    } catch {
      if (activeRequestIdRef.current === requestId) {
        setErrorMessage('Unable to execute AI writing request.');
      }
    } finally {
      if (activeRequestIdRef.current === requestId) {
        activeRequestIdRef.current = null;
        setIsGenerating(false);
      }
    }
  };

  const handleCancel = async () => {
    const api = getVoiceflowApi();
    const requestId = activeRequestIdRef.current;
    if (!api || !requestId) {
      return;
    }
    await api.writing.cancel({ requestId });
  };

  const handleCopy = async () => {
    if (!outputText) {
      return;
    }
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(outputText);
        setCopySuccess(true);
        setNoticeMessage('Generated text copied to clipboard.');
        setTimeout(() => setCopySuccess(false), 2000);
      } else {
        setErrorMessage('Clipboard access is unavailable.');
      }
    } catch {
      setErrorMessage('Unable to copy text to clipboard.');
    }
  };

  const handleInsert = async () => {
    const api = getVoiceflowApi();
    if (!api || !outputText || isInserting) {
      return;
    }

    setIsInserting(true);
    setErrorMessage(null);
    setNoticeMessage(null);
    try {
      const result = await api.insertion.insertApprovedText({ text: outputText });
      if (result.ok) {
        setNoticeMessage('Paste dispatched to the target Windows application.');
      } else {
        setErrorMessage(
          result.status.error ??
            'Unable to insert text. Copy the result manually instead.',
        );
      }
    } catch {
      setErrorMessage('Unable to insert text. Copy the result manually instead.');
    } finally {
      setIsInserting(false);
    }
  };

  const isMissingKey = credStatus !== null && !credStatus.configured;
  const charCount = inputText.length;
  const isInputTooLong = charCount > WRITING_LIMITS.maxInputChars;
  const canGenerate =
    !isGenerating &&
    !isMissingKey &&
    inputText.trim().length > 0 &&
    !isInputTooLong;

  const selectedContext = contexts.find((ctx) => ctx.id === contextId) ?? null;

  return (
    <>
      {isMissingKey ? (
        <Card title="Gemini API Key Required">
          <p className="card-body">
            Connect your Gemini API key in Settings to use AI Writing.
          </p>
          <div className="shortcut-actions">
            <button
              type="button"
              className="button-secondary"
              onClick={() => setRoute('settings')}
            >
              Open Settings
            </button>
          </div>
        </Card>
      ) : null}

      <Card title="AI Writing Workspace">
        <div className="settings-row" style={{ marginBottom: 12 }}>
          <span className="card-body">
            Choose a writing operation, enter your text, and let Gemini help improve it.
          </span>
          {credStatus?.configured && credStatus.decryptable ? (
            <Badge variant="ok">Gemini: Connected</Badge>
          ) : (
            <Badge variant="neutral">Gemini: Not configured</Badge>
          )}
        </div>

        <div className="writing-grid">
          <div className="writing-ops" role="group" aria-label="Writing operations">
            {OPERATIONS.map((op) => (
              <button
                key={op.id}
                type="button"
                className="nav-item"
                aria-pressed={operation === op.id}
                aria-current={operation === op.id ? 'true' : undefined}
                onClick={() => setOperation(op.id)}
              >
                <span>{op.label}</span>
              </button>
            ))}
          </div>

          <div className="writing-editor">
            <div className="writing-options-row">
              <label className="settings-row" style={{ gap: 8 }}>
                <span>Model</span>
                <select
                  className="settings-select"
                  aria-label="Gemini model"
                  value={modelId}
                  disabled={isGenerating || models.length === 0}
                  onChange={(event) => setModelId(event.target.value as GeminiModelId)}
                >
                  {models.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.label}
                    </option>
                  ))}
                </select>
              </label>

              {contexts.length > 0 ? (
                <label className="settings-row" style={{ gap: 8 }}>
                  <span>Context</span>
                  <select
                    className="settings-select"
                    aria-label="Writing context"
                    value={contextId}
                    disabled={isGenerating}
                    onChange={(event) => setContextId(event.target.value)}
                  >
                    {contexts.map((ctx) => (
                      <option key={ctx.id} value={ctx.id}>
                        {ctx.name}
                      </option>
                    ))}
                  </select>
                </label>
              ) : null}

              {operation === 'rewrite' ? (
                <label className="settings-row" style={{ gap: 8 }}>
                  <span>Style</span>
                  <select
                    className="settings-select"
                    aria-label="Rewrite style"
                    value={rewriteStyle}
                    onChange={(e) =>
                      setRewriteStyle(e.target.value as WritingRewriteStyle)
                    }
                  >
                    <option value="natural">Natural</option>
                    <option value="concise">Concise</option>
                  </select>
                </label>
              ) : null}

              {operation === 'tone' ? (
                <label className="settings-row" style={{ gap: 8 }}>
                  <span>Tone</span>
                  <select
                    className="settings-select"
                    aria-label="Target tone"
                    value={tone}
                    onChange={(e) => setTone(e.target.value as WritingTone)}
                  >
                    {TONE_OPTIONS.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </label>
              ) : null}

              {operation === 'translate' ? (
                <label className="settings-row" style={{ gap: 8 }}>
                  <span>Target language</span>
                  <select
                    className="settings-select"
                    aria-label="Target language"
                    value={targetLanguage}
                    onChange={(e) =>
                      setTargetLanguage(e.target.value as WritingTargetLanguage)
                    }
                  >
                    {TARGET_LANGUAGES.map((lang) => (
                      <option key={lang.value} value={lang.value}>
                        {lang.label}
                      </option>
                    ))}
                  </select>
                </label>
              ) : null}

              {operation === 'summarize' ? (
                <label className="settings-row" style={{ gap: 8 }}>
                  <span>Length</span>
                  <select
                    className="settings-select"
                    aria-label="Summary style"
                    value={summaryStyle}
                    onChange={(e) =>
                      setSummaryStyle(e.target.value as WritingSummaryStyle)
                    }
                  >
                    <option value="short">Short</option>
                    <option value="detailed">Detailed</option>
                  </select>
                </label>
              ) : null}
            </div>

            {selectedContext ? (
              <p
                className="card-body"
                data-testid="selected-context-preview"
                style={{ fontSize: 12, marginTop: -4, marginBottom: 6 }}
              >
                Context: <strong>{selectedContext.name}</strong> ({selectedContext.tone}
                {' · '}
                {selectedContext.formality}
                {' · '}
                {selectedContext.writingStyle})
                {selectedContext.description ? ` — ${selectedContext.description}` : ''}
              </p>
            ) : null}

            <textarea
              className="writing-textarea"
              aria-label="Source text"
              placeholder="Enter or paste your text here..."
              value={inputText}
              onChange={(event) => setInputText(event.target.value)}
            />

            <div className="writing-meta-row">
              <span
                className={
                  isInputTooLong ? 'shortcut-error-text' : 'card-body'
                }
                style={{ margin: 0 }}
              >
                {charCount.toLocaleString()} /{' '}
                {WRITING_LIMITS.maxInputChars.toLocaleString()} characters
              </span>
              <span className="card-body" style={{ fontSize: 12 }}>
                Submitted text is sent to Google Gemini API only when you click Improve
                with AI.
              </span>
            </div>

            <div className="shortcut-actions">
              {isGenerating ? (
                <button
                  type="button"
                  className="button-danger"
                  onClick={() => void handleCancel()}
                >
                  Cancel
                </button>
              ) : (
                <button
                  type="button"
                  className="button-secondary"
                  disabled={!canGenerate}
                  onClick={() => void handleGenerate()}
                >
                  Improve with AI
                </button>
              )}
              <button
                type="button"
                className="button-secondary"
                disabled={isGenerating || !inputText}
                onClick={() => {
                  setInputText('');
                  setOutputText(null);
                  setSubmittedSource(null);
                  setErrorMessage(null);
                  setNoticeMessage(null);
                }}
              >
                Clear
              </button>
            </div>
          </div>
        </div>

        {errorMessage ? (
          <p className="shortcut-error-text" role="alert">
            {errorMessage}
          </p>
        ) : null}

        {noticeMessage ? (
          <p className="settings-ok-text" role="status">
            {noticeMessage}
          </p>
        ) : null}
      </Card>

      {outputText !== null ? (
        <Card title="Result Preview">
          <div className="grid-two">
            <div>
              <div className="card-title">Original Text</div>
              <div className="history-detail-text">{submittedSource ?? inputText}</div>
            </div>
            <div>
              <div className="card-title">Generated Text</div>
              <div
                className="history-detail-text"
                data-testid="writing-output-text"
              >
                {outputText}
              </div>
            </div>
          </div>

          <div className="shortcut-actions" style={{ marginTop: 14 }}>
            <button
              type="button"
              className="button-secondary"
              onClick={() => void handleCopy()}
            >
              {copySuccess ? 'Copied' : 'Copy'}
            </button>
            <button
              type="button"
              className="button-secondary"
              disabled={!canGenerate}
              onClick={() => void handleGenerate()}
            >
              Regenerate
            </button>
            <button
              type="button"
              className="button-secondary"
              disabled={isInserting}
              onClick={() => void handleInsert()}
            >
              {isInserting ? 'Inserting...' : 'Insert into Active App'}
            </button>
            <button
              type="button"
              className="button-secondary"
              onClick={() => {
                setOutputText(null);
                setSubmittedSource(null);
              }}
            >
              Clear Result
            </button>
          </div>
        </Card>
      ) : null}
    </>
  );
}
