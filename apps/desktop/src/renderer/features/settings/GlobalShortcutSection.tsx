import { useEffect, useState } from 'react';
import type { ShortcutStatus } from '@voiceflow/shared-types';
import { Badge } from '../../components/ui/Badge';
import { Card } from '../../components/ui/Card';
import { useAppStore } from '../../stores/use-app-store';
import {
  formatAcceleratorForDisplay,
  keyboardEventToAccelerator,
} from './shortcut-format';

function getStatusBadge(status: ShortcutStatus | null): {
  variant: 'ok' | 'warn' | 'error' | 'neutral';
  label: string;
} {
  if (!status) {
    return { variant: 'neutral', label: 'Unavailable' };
  }

  switch (status.state) {
    case 'active':
      return { variant: 'ok', label: 'Active' };
    case 'disabled':
      return { variant: 'neutral', label: 'Disabled' };
    case 'conflict':
      return { variant: 'error', label: 'Conflict' };
    case 'invalid':
      return { variant: 'error', label: 'Invalid' };
  }
}

export function GlobalShortcutSection() {
  const settings = useAppStore((state) => state.settings);
  const shortcutStatus = useAppStore((state) => state.shortcutStatus);
  const isUpdatingShortcut = useAppStore((state) => state.isUpdatingShortcut);
  const shortcutError = useAppStore((state) => state.shortcutError);
  const updateShortcut = useAppStore((state) => state.updateShortcut);
  const resetShortcut = useAppStore((state) => state.resetShortcut);

  const [isCapturing, setIsCapturing] = useState(false);
  const [capturedAccelerator, setCapturedAccelerator] = useState<string | null>(null);
  const [captureHint, setCaptureHint] = useState<string | null>(null);

  useEffect(() => {
    if (!isCapturing) {
      return;
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      event.preventDefault();
      event.stopPropagation();

      if (event.key === 'Escape' && !event.ctrlKey && !event.altKey && !event.shiftKey) {
        setIsCapturing(false);
        setCapturedAccelerator(null);
        setCaptureHint(null);
        return;
      }

      const accelerator = keyboardEventToAccelerator(event);
      if (!accelerator) {
        setCaptureHint(
          'Press a combination with at least one modifier (Ctrl, Alt, or Shift) and a key.',
        );
        return;
      }

      setCapturedAccelerator(accelerator);
      setCaptureHint(null);
    };

    window.addEventListener('keydown', handleKeyDown, true);
    return () => {
      window.removeEventListener('keydown', handleKeyDown, true);
    };
  }, [isCapturing]);

  const badge = getStatusBadge(shortcutStatus);
  const displayShortcut = formatAcceleratorForDisplay(
    shortcutStatus?.configuredAccelerator ?? settings.activationShortcut,
  );
  const errorMessage = shortcutError ?? shortcutStatus?.error ?? null;

  const handleSaveCaptured = async () => {
    if (!capturedAccelerator) {
      return;
    }

    const ok = await updateShortcut({
      enabled: true,
      accelerator: capturedAccelerator,
    });

    if (ok) {
      setIsCapturing(false);
      setCapturedAccelerator(null);
      setCaptureHint(null);
    }
  };

  return (
    <Card title="Global Keyboard Shortcut">
      <p className="card-body">
        Open, restore, or focus Voiceflow AI from any Windows application. This shortcut
        does not start audio recording.
      </p>

      <div className="settings-rows">
        <label className="settings-row">
          <span>Enable global shortcut</span>
          <input
            type="checkbox"
            disabled={isUpdatingShortcut}
            checked={shortcutStatus?.enabled ?? settings.activationShortcutEnabled}
            onChange={(event) =>
              void updateShortcut({ enabled: event.target.checked })
            }
          />
        </label>

        <div className="settings-row">
          <span>Current shortcut</span>
          <span className="shortcut-kbd" aria-label={`Current shortcut ${displayShortcut}`}>
            {displayShortcut}
          </span>
        </div>

        <div className="settings-row">
          <span>Registration status</span>
          <Badge variant={badge.variant}>{badge.label}</Badge>
        </div>
      </div>

      {isCapturing ? (
        <div className="shortcut-capture-box" role="status" aria-live="polite">
          <p className="card-body">
            {capturedAccelerator
              ? `Detected: ${formatAcceleratorForDisplay(capturedAccelerator)}`
              : 'Press your desired key combination now (Esc to cancel)...'}
          </p>
          {captureHint ? <p className="shortcut-error-text">{captureHint}</p> : null}
          <div className="shortcut-actions">
            <button
              type="button"
              className="button-secondary"
              disabled={!capturedAccelerator || isUpdatingShortcut}
              onClick={() => void handleSaveCaptured()}
            >
              Save Shortcut
            </button>
            <button
              type="button"
              className="button-secondary"
              disabled={isUpdatingShortcut}
              onClick={() => {
                setIsCapturing(false);
                setCapturedAccelerator(null);
                setCaptureHint(null);
              }}
            >
              Cancel
            </button>
          </div>
        </div>
      ) : (
        <div className="shortcut-actions">
          <button
            type="button"
            className="button-secondary"
            disabled={isUpdatingShortcut}
            onClick={() => {
              setIsCapturing(true);
              setCapturedAccelerator(null);
              setCaptureHint(null);
            }}
          >
            Change Shortcut
          </button>
          <button
            type="button"
            className="button-secondary"
            disabled={isUpdatingShortcut}
            onClick={() => void resetShortcut()}
          >
            Restore Default
          </button>
        </div>
      )}

      {errorMessage ? (
        <p className="shortcut-error-text" role="alert">
          Error: {errorMessage}
        </p>
      ) : null}
    </Card>
  );
}
