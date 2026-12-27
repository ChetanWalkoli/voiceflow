import { useEffect, useState } from 'react';
import type {
  GeminiCredentialStatus,
  GeminiModelDescriptor,
} from '@voiceflow/shared-types';
import { Badge } from '../../components/ui/Badge';
import { Card } from '../../components/ui/Card';
import { getVoiceflowApi } from '../../lib/ipc-client';

export function GeminiSection() {
  const [credStatus, setCredStatus] = useState<GeminiCredentialStatus | null>(null);
  const [models, setModels] = useState<readonly GeminiModelDescriptor[]>([]);
  const [selectedModelId, setSelectedModelId] = useState<string>('gemini-3.5-flash-lite');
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
          setSelectedModelId(defaultModel.id);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setFeedback({
            kind: 'error',
            message: 'Unable to load Gemini configuration status.',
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
      const next = await api.writing.saveApiKey(apiKeyInput.trim());
      setCredStatus(next);
      setApiKeyInput('');
      setFeedback({
        kind: 'ok',
        message: 'Gemini API key encrypted and saved securely via OS storage.',
      });
    } catch (error) {
      setFeedback({
        kind: 'error',
        message:
          error instanceof Error ? error.message : 'Unable to save Gemini API key.',
      });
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
      const result = await api.writing.validateApiKey({
        modelId: selectedModelId as GeminiModelDescriptor['id'],
      });
      setFeedback(
        result.ok
          ? { kind: 'ok', message: 'Gemini connection validated successfully.' }
          : {
              kind: 'error',
              message: result.error?.message ?? 'Gemini API key validation failed.',
            },
      );
    } catch {
      setFeedback({ kind: 'error', message: 'Unable to validate Gemini API key.' });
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
      const next = await api.writing.removeApiKey();
      setCredStatus(next);
      setFeedback({ kind: 'ok', message: 'Stored Gemini API key removed.' });
    } catch {
      setFeedback({ kind: 'error', message: 'Unable to remove stored Gemini API key.' });
    } finally {
      setIsBusy(false);
    }
  };

  return (
    <Card title="AI Writing (Google Gemini)">
      <p className="card-body">
        Bring your own Gemini API key for user-triggered writing assistance. Keys are
        encrypted with Windows DPAPI in the main process (`gemini.enc`) and are never
        returned to the UI or logged. Text is only sent to Google when you explicitly
        click Improve with AI.
      </p>

      <div className="settings-rows">
        <div className="settings-row">
          <span>API key status</span>
          {credStatus?.configured && credStatus.decryptable ? (
            <Badge variant="ok">Configured</Badge>
          ) : credStatus?.configured ? (
            <Badge variant="error">Decryption Failed</Badge>
          ) : (
            <Badge variant="neutral">Not configured</Badge>
          )}
        </div>

        <label className="settings-row">
          <span>Validation model</span>
          <select
            className="settings-select"
            aria-label="Gemini validation model"
            disabled={isBusy || models.length === 0}
            value={selectedModelId}
            onChange={(event) => setSelectedModelId(event.target.value)}
          >
            {models.map((model) => (
              <option key={model.id} value={model.id}>
                {model.label}
                {model.isDefault ? ' (Default)' : ''}
              </option>
            ))}
          </select>
        </label>

        <div className="settings-row">
          <input
            type="password"
            className="settings-select"
            style={{ flex: 1 }}
            aria-label="Gemini API key"
            placeholder={
              credStatus?.configured
                ? 'Enter a new key to replace the saved key'
                : 'Enter your Gemini API key'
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
          Secure OS credential encryption is unavailable on this system. Plaintext storage
          is disabled.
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
          {feedback.message}
        </p>
      ) : null}
    </Card>
  );
}
