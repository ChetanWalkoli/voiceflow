import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  AudioInputDevice,
  MicrophonePermissionState,
} from '@voiceflow/shared-types';
import { Badge } from '../../components/ui/Badge';
import { Card } from '../../components/ui/Card';
import { useAppStore } from '../../stores/use-app-store';
import { AudioEngine } from '../audio';

function getPermissionBadge(state: MicrophonePermissionState): {
  variant: 'ok' | 'warn' | 'error' | 'neutral';
  label: string;
} {
  switch (state) {
    case 'granted':
      return { variant: 'ok', label: 'Granted' };
    case 'denied':
      return { variant: 'error', label: 'Denied' };
    case 'prompt':
      return { variant: 'warn', label: 'Prompt' };
    case 'unknown':
    default:
      return { variant: 'neutral', label: 'Not checked' };
  }
}

export function MicrophoneSection() {
  const settings = useAppStore((state) => state.settings);
  const isSavingSettings = useAppStore((state) => state.isSavingSettings);
  const updateSettings = useAppStore((state) => state.updateSettings);

  const engineRef = useRef<AudioEngine | null>(null);
  const [devices, setDevices] = useState<readonly AudioInputDevice[]>([]);
  const [permission, setPermission] = useState<MicrophonePermissionState>('unknown');
  const [isBusy, setIsBusy] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const refreshDevices = useCallback(async () => {
    const engine = engineRef.current;
    if (!engine) {
      return;
    }

    try {
      const list = await engine.getInputDevices();
      setDevices(list);
      setErrorMessage(null);
    } catch {
      setErrorMessage('Unable to enumerate microphone devices.');
    }
  }, []);

  useEffect(() => {
    const engine = new AudioEngine();
    engineRef.current = engine;

    const unsubscribe = engine.onDeviceChange(() => {
      void refreshDevices();
    });

    void refreshDevices();

    return () => {
      unsubscribe();
      void engine.dispose();
      engineRef.current = null;
    };
  }, [refreshDevices]);

  const handleRequestPermission = async () => {
    const engine = engineRef.current;
    if (!engine) {
      return;
    }

    setIsBusy(true);
    setErrorMessage(null);
    const nextState = await engine.requestPermission();
    setPermission(nextState);
    if (nextState === 'granted') {
      await refreshDevices();
    } else {
      setErrorMessage(engine.getLastError());
    }
    setIsBusy(false);
  };

  const badge = getPermissionBadge(permission);

  return (
    <Card title="Microphone">
      <p className="card-body">
        Select the input device used for audio capture. Speech recognition and AI
        transcription are not enabled in this feature.
      </p>

      <div className="settings-rows">
        <div className="settings-row">
          <span>Microphone permission</span>
          <Badge variant={badge.variant}>{badge.label}</Badge>
        </div>

        <label className="settings-row">
          <span>Input device</span>
          <select
            className="settings-select"
            aria-label="Microphone input device"
            disabled={isBusy || isSavingSettings}
            value={settings.selectedMicrophoneId ?? ''}
            onChange={(event) => {
              const value = event.target.value;
              void updateSettings({ selectedMicrophoneId: value || null });
            }}
          >
            <option value="">System default</option>
            {devices.map((device) => (
              <option key={device.deviceId} value={device.deviceId}>
                {device.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="shortcut-actions">
        <button
          type="button"
          className="button-secondary"
          disabled={isBusy}
          onClick={() => void handleRequestPermission()}
        >
          Request Permission
        </button>
        <button
          type="button"
          className="button-secondary"
          disabled={isBusy}
          onClick={() => void refreshDevices()}
        >
          Refresh Devices
        </button>
      </div>

      {errorMessage ? (
        <p className="shortcut-error-text" role="alert">
          Error: {errorMessage}
        </p>
      ) : null}
    </Card>
  );
}
