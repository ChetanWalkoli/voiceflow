import { useEffect, useState } from 'react';
import type {
  SpeechProviderId,
  WhisperModelId,
  WhisperRuntimeStatus,
} from '@voiceflow/shared-types';
import { Badge } from '../../components/ui/Badge';
import { Card } from '../../components/ui/Card';
import { getVoiceflowApi } from '../../lib/ipc-client';
import { useAppStore } from '../../stores/use-app-store';

function formatMb(bytes: number): string {
  return `${Math.round(bytes / (1024 * 1024))} MB`;
}

export function OfflineWhisperSection() {
  const settings = useAppStore((state) => state.settings);
  const isSavingSettings = useAppStore((state) => state.isSavingSettings);
  const updateSettings = useAppStore((state) => state.updateSettings);

  const [runtimeStatus, setRuntimeStatus] = useState<WhisperRuntimeStatus | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [pendingDeleteId, setPendingDeleteId] = useState<WhisperModelId | null>(null);

  useEffect(() => {
    const api = getVoiceflowApi();
    if (!api) {
      return;
    }

    let cancelled = false;
    void api.whisper
      .getStatus()
      .then((status) => {
        if (!cancelled) {
          setRuntimeStatus(status);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setErrorMessage('Unable to read local Whisper status.');
        }
      });

    const unsubscribe = api.whisper.onDownloadProgress((progress) => {
      setRuntimeStatus((prev) => {
        if (!prev) {
          return prev;
        }
        return {
          ...prev,
          models: prev.models.map((model) =>
            model.id === progress.modelId
              ? {
                  ...model,
                  state: progress.state,
                  downloadedBytes: progress.downloadedBytes,
                  totalBytes: progress.totalBytes,
                  error: progress.error,
                }
              : model,
          ),
        };
      });
    });

    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, []);

  const handleDownload = async (modelId: WhisperModelId) => {
    const api = getVoiceflowApi();
    if (!api) {
      return;
    }
    setErrorMessage(null);
    try {
      const nextStatus = await api.whisper.downloadModel({ modelId });
      setRuntimeStatus(nextStatus);
    } catch {
      setErrorMessage('Failed to download Whisper model.');
    }
  };

  const handleCancel = async (modelId: WhisperModelId) => {
    const api = getVoiceflowApi();
    if (!api) {
      return;
    }
    await api.whisper.cancelDownload({ modelId });
  };

  const handleDelete = async (modelId: WhisperModelId) => {
    const api = getVoiceflowApi();
    if (!api) {
      return;
    }
    setErrorMessage(null);
    try {
      const nextStatus = await api.whisper.deleteModel({ modelId });
      setRuntimeStatus(nextStatus);
      setPendingDeleteId(null);
    } catch {
      setErrorMessage('Failed to delete Whisper model.');
    }
  };

  return (
    <Card title="Speech Provider & Offline Whisper">
      <p className="card-body">
        Choose between cloud Deepgram streaming or offline whisper.cpp transcription.
        Voiceflow never switches providers silently or uploads audio in local mode.
      </p>

      <div className="settings-rows">
        <label className="settings-row">
          <span>Active speech provider</span>
          <select
            className="settings-select"
            aria-label="Active speech provider"
            disabled={isSavingSettings}
            value={settings.speechProvider}
            onChange={(event) =>
              void updateSettings({
                speechProvider: event.target.value as SpeechProviderId,
              })
            }
          >
            <option value="deepgram">Deepgram (Cloud Real-Time)</option>
            <option value="whisper-local">Whisper Local (Offline)</option>
          </select>
        </label>

        <div className="settings-row">
          <span>whisper-cli.exe status</span>
          {runtimeStatus?.binaryAvailable ? (
            <Badge variant="ok">Available</Badge>
          ) : (
            <Badge variant="warn">Not Installed</Badge>
          )}
        </div>
      </div>

      {runtimeStatus && !runtimeStatus.binaryAvailable ? (
        <p className="card-body" style={{ marginTop: 10 }}>
          Offline transcription requires the official Windows{' '}
          <code>whisper-cli.exe</code> binary in{' '}
          <code>userData\bin\whisper\whisper-cli.exe</code>.
        </p>
      ) : null}

      {errorMessage ? (
        <p className="shortcut-error-text" role="alert">
          {errorMessage}
        </p>
      ) : null}

      {runtimeStatus ? (
        <div className="settings-rows" style={{ marginTop: 16 }}>
          {runtimeStatus.models.map((model) => {
            const pct =
              model.totalBytes > 0
                ? Math.min(100, Math.round((model.downloadedBytes / model.totalBytes) * 100))
                : 0;
            const isActive = settings.whisperModelId === model.id;

            return (
              <div key={model.id} className="history-item">
                <div className="history-item-main">
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <strong style={{ fontSize: 13 }}>{model.name}</strong>
                    <Badge variant="neutral">{model.sizeLabel}</Badge>
                    {model.multilingual ? (
                      <Badge variant="neutral">EN / HI / Auto</Badge>
                    ) : null}
                    {isActive ? <Badge variant="ok">Active</Badge> : null}
                  </div>
                  <div className="history-item-meta">
                    {model.state === 'downloading' ? (
                      <span>
                        Downloading: {formatMb(model.downloadedBytes)} /{' '}
                        {formatMb(model.totalBytes)} ({pct}%)
                      </span>
                    ) : model.state === 'installed' ? (
                      <span>Installed ({formatMb(model.downloadedBytes)})</span>
                    ) : model.state === 'error' ? (
                      <span className="shortcut-error-text" style={{ margin: 0 }}>
                        {model.error ?? 'Download failed.'}
                      </span>
                    ) : (
                      <span>Not installed</span>
                    )}
                  </div>
                </div>

                <div className="history-item-actions">
                  {model.state === 'downloading' ? (
                    <button
                      type="button"
                      className="button-secondary"
                      onClick={() => void handleCancel(model.id)}
                    >
                      Cancel
                    </button>
                  ) : model.state === 'installed' ? (
                    <>
                      {!isActive ? (
                        <button
                          type="button"
                          className="button-secondary"
                          disabled={isSavingSettings}
                          onClick={() =>
                            void updateSettings({ whisperModelId: model.id })
                          }
                        >
                          Use model
                        </button>
                      ) : null}
                      {pendingDeleteId === model.id ? (
                        <>
                          <button
                            type="button"
                            className="button-danger"
                            onClick={() => void handleDelete(model.id)}
                          >
                            Confirm
                          </button>
                          <button
                            type="button"
                            className="button-secondary"
                            onClick={() => setPendingDeleteId(null)}
                          >
                            Cancel
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          className="button-secondary"
                          onClick={() => setPendingDeleteId(model.id)}
                        >
                          Delete
                        </button>
                      )}
                    </>
                  ) : (
                    <button
                      type="button"
                      className="button-secondary"
                      onClick={() => void handleDownload(model.id)}
                    >
                      Download
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : null}
    </Card>
  );
}
