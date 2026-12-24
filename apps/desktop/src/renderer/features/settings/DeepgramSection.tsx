import { useEffect, useState } from 'react';
import type {
  DeepgramCredentialStatus,
  SpeechLanguage,
} from '@voiceflow/shared-types';
import { Badge } from '../../components/ui/Badge';
import { Card } from '../../components/ui/Card';
import { getVoiceflowApi } from '../../lib/ipc-client';
import { useAppStore } from '../../stores/use-app-store';

const SPEECH_LANGUAGE_OPTIONS: readonly {
  readonly value: SpeechLanguage;
  readonly label: string;
}[] = [
  { value: 'en', label: 'English (Nova-3)' },
  { value: 'hi', label: 'Hindi (Nova-3)' },
  { value: 'multi', label: 'Multilingual / Hinglish (Nova-3, beta)' },
];

export function DeepgramSection() {
  const settings = useAppStore((state) => state.settings);
  const isSavingSettings = useAppStore((state) => state.isSavingSettings);
  const updateSettings = useAppStore((state) => state.updateSettings);

  const [credStatus, setCredStatus] = useState<DeepgramCredentialStatus | null>(null);
  const [apiKeyInput, setApiKeyInput] = useState('');
  const [isBusy, setIsBusy] = useState(false);
  const [feedback, setFeedback] = useState<{
    kind: 'ok' | 'error';
    message: string;
  } | null>(null);

  useEffect(() => {
    const api = getVoiceflowApi();
    if (!api) {
      return;
    }

    let cancelled = false;
    void api.speech
      .getCredentialStatus()
      .then((status) => {
        if (!cancelled) {
          setCredStatus(status);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setFeedback({
            kind: 'error',
            message: 'Unable to check Deepgram credential status.',
          });
        }
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const handleSaveKey = async () => {
    const api = getVoiceflowApi();
    if (!api || !apiKeyInput.trim()) {
      return;
    }

    setIsBusy(true);
    setFeedback(null);
    try {
      const next = await api.speech.saveApiKey(apiKeyInput.trim());
      setCredStatus(next);
      setApiKeyInput('');
      setFeedback({
        kind: 'ok',
        message: 'API key encrypted and saved securely via OS storage.',
      });
    } catch (error) {
      setFeedback({
        kind: 'error',
        message:
          error instanceof Error ? error.message : 'Unable to save Deepgram API key.',
      });
    } finally {
      setIsBusy(false);
    }
  };

  const handleRemoveKey = async () => {
    const api = getVoiceflowApi();
    if (!api) {
      return;
    }

    setIsBusy(true);
    setFeedback(null);
    try {
      const next = await api.speech.removeApiKey();
      setCredStatus(next);
      setFeedback({ kind: 'ok', message: 'Stored Deepgram API key removed.' });
    } catch {
      setFeedback({ kind: 'error', message: 'Unable to remove stored API key.' });
    } finally {
      setIsBusy(false);
    }
  };

  const handleValidateKey = async () => {
    const api = getVoiceflowApi();
    if (!api) {
      return;
    }

    setIsBusy(true);
    setFeedback(null);
    try {
      const result = await api.speech.validateApiKey();
      setFeedback(
        result.ok
          ? { kind: 'ok', message: 'Deepgram connection validated successfully.' }
          : {
              kind: 'error',
              message: result.error ?? 'Deepgram API key validation failed.',
            },
      );
    } catch {
      setFeedback({ kind: 'error', message: 'Unable to validate Deepgram API key.' });
    } finally {
      setIsBusy(false);
    }
  };

  return (
    <Card title="Speech Recognition (Deepgram)">
      <p className="card-body">
        Bring your own Deepgram API key for real-time cloud transcription. Keys are
        encrypted with OS-backed storage (Windows DPAPI) in the main process and are never
        returned to the UI after saving.
      </p>

      <div className="settings-rows">
        <div className="settings-row">
          <span>API key status</span>
          {credStatus?.configured ? (
            <Badge variant="ok">Configured</Badge>
          ) : (
            <Badge variant="neutral">Not configured</Badge>
          )}
        </div>

        <label className="settings-row">
          <span>Transcription language</span>
          <select
            className="settings-select"
            aria-label="Transcription language"
            disabled={isBusy || isSavingSettings}
            value={settings.speechLanguage}
            onChange={(event) =>
              void updateSettings({
                speechLanguage: event.target.value as SpeechLanguage,
              })
            }
          >
            {SPEECH_LANGUAGE_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>

        <div className="settings-row">
          <input
            type="password"
            className="settings-select"
            style={{ flex: 1 }}
            aria-label="Deepgram API key"
            placeholder={
              credStatus?.configured
                ? 'Enter a new key to replace the saved key'
                : 'Enter your Deepgram API key'
            }
            autoComplete="off"
            value={apiKeyInput}
            disabled={isBusy || credStatus?.encryptionAvailable === false}
            onChange={(event) => setApiKeyInput(event.target.value)}
          />
          <button
            type="button"
            className="button-secondary"
            disabled={
              isBusy ||
              !apiKeyInput.trim() ||
              credStatus?.encryptionAvailable === false
            }
            onClick={() => void handleSaveKey()}
          >
            {credStatus?.configured ? 'Replace Key' : 'Save Key'}
          </button>
        </div>
      </div>

      {credStatus?.encryptionAvailable === false ? (
        <p className="shortcut-error-text" role="alert">
          Error: Secure OS credential encryption is unavailable on this system. Plaintext
          storage is disabled.
        </p>
      ) : null}

      <div className="shortcut-actions">
        <button
          type="button"
          className="button-secondary"
          disabled={isBusy || !credStatus?.configured}
          onClick={() => void handleValidateKey()}
        >
          Validate Connection
        </button>
        <button
          type="button"
          className="button-secondary"
          disabled={isBusy || !credStatus?.configured}
          onClick={() => void handleRemoveKey()}
        >
          Remove Key
        </button>
      </div>

      {feedback ? (
        <p
          className={
            feedback.kind === 'error' ? 'shortcut-error-text' : 'settings-ok-text'
          }
          role={feedback.kind === 'error' ? 'alert' : 'status'}
        >
          {feedback.kind === 'error' ? `Error: ${feedback.message}` : feedback.message}
        </p>
      ) : null}
    </Card>
  );
}
