import { useEffect, useState } from 'react';
import type {
  VoiceCommandDefinition,
  VoiceCommandExecutionResult,
  VoiceCommandSettings,
} from '@voiceflow/shared-types';
import { Badge } from '../../components/ui/Badge';
import { Card } from '../../components/ui/Card';
import { getVoiceflowApi } from '../../lib/ipc-client';
import { useAppStore } from '../../stores/use-app-store';

export function VoiceCommandsSection() {
  const setRoute = useAppStore((state) => state.setRoute);
  const setTheme = useAppStore((state) => state.setTheme);

  const [settings, setSettings] = useState<VoiceCommandSettings | null>(null);
  const [catalog, setCatalog] = useState<readonly VoiceCommandDefinition[]>([]);
  const [commandInput, setCommandInput] = useState('');
  const [lastResult, setLastResult] = useState<VoiceCommandExecutionResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const api = getVoiceflowApi();
    if (!api) {
      return;
    }

    let cancelled = false;
    void Promise.all([
      api.commands.getSettings(),
      api.commands.getCatalog(),
    ])
      .then(([loadedSettings, loadedCatalog]) => {
        if (!cancelled) {
          setSettings(loadedSettings);
          setCatalog(loadedCatalog);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setError('Unable to load voice command settings.');
        }
      });

    const unsub = api.commands.onResultEvent((result) => {
      if (cancelled) {
        return;
      }
      setLastResult(result);
      if (result.ok && result.action?.type === 'navigate') {
        setRoute(result.action.route);
      } else if (result.ok && result.action?.type === 'set-theme') {
        void setTheme(result.action.theme);
      }
    });

    return () => {
      cancelled = true;
      unsub();
    };
  }, [setRoute, setTheme]);

  const handleUpdate = async (patch: Partial<VoiceCommandSettings>) => {
    const api = getVoiceflowApi();
    if (!api) {
      return;
    }
    setError(null);
    try {
      const updated = await api.commands.updateSettings(patch);
      setSettings(updated);
    } catch {
      setError('Unable to save voice command settings.');
    }
  };

  const handleRunCommand = async () => {
    const api = getVoiceflowApi();
    const transcript = commandInput.trim();
    if (!api || !transcript) {
      return;
    }
    setError(null);
    try {
      const result = await api.commands.execute({
        requestId: `cmd-ui-${Date.now()}`,
        transcript,
      });
      setLastResult(result);
      if (result.ok) {
        setCommandInput('');
      }
    } catch {
      setError('Unable to execute command.');
    }
  };

  return (
    <Card title="Voice Commands">
      <p className="card-body">
        Control Voiceflow AI using deterministic spoken commands. Command mode only
        starts when explicitly activated, never listens in the background, and never
        saves commands to transcription history or inserts them into other apps.
      </p>

      {error ? (
        <p className="shortcut-error-text" role="alert">
          {error}
        </p>
      ) : null}

      {settings ? (
        <div className="settings-rows">
          <label className="settings-row">
            <span>Enable voice commands</span>
            <input
              type="checkbox"
              aria-label="Enable voice commands"
              checked={settings.enabled}
              onChange={(e) => void handleUpdate({ enabled: e.target.checked })}
            />
          </label>

          <label className="settings-row">
            <span>Spoken feedback for command results</span>
            <input
              type="checkbox"
              aria-label="Spoken feedback for command results"
              checked={settings.spokenFeedbackEnabled}
              onChange={(e) =>
                void handleUpdate({ spokenFeedbackEnabled: e.target.checked })
              }
            />
          </label>

          <div className="settings-row" style={{ marginTop: 8 }}>
            <input
              type="text"
              className="settings-select"
              style={{ flex: 1 }}
              aria-label="Test voice command"
              placeholder='Try a command (e.g. "Open history", "Switch to dark mode")'
              disabled={!settings.enabled}
              value={commandInput}
              onChange={(e) => setCommandInput(e.target.value)}
            />
            <button
              type="button"
              className="button-secondary"
              disabled={!settings.enabled || !commandInput.trim()}
              onClick={() => void handleRunCommand()}
            >
              Run Command
            </button>
          </div>

          {lastResult ? (
            <p
              className={lastResult.ok ? 'settings-ok-text' : 'shortcut-error-text'}
              role="status"
            >
              {lastResult.message}
            </p>
          ) : null}

          {catalog.length > 0 ? (
            <ul className="history-list" aria-label="Supported voice commands">
              {catalog.map((cmd) => (
                <li key={cmd.id} className="history-item">
                  <div>
                    <strong style={{ fontSize: 13 }}>{cmd.label}</strong>{' '}
                    <Badge variant="neutral">{cmd.category}</Badge>{' '}
                    <Badge variant="neutral">{cmd.riskLevel}</Badge>
                    <div className="card-body" style={{ fontSize: 12 }}>
                      {cmd.description}
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}
    </Card>
  );
}
