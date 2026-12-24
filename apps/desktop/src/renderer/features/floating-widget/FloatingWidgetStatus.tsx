import type { AudioCaptureState, FloatingWidgetState } from '@voiceflow/shared-types';

interface FloatingWidgetStatusProps {
  readonly state: FloatingWidgetState;
  readonly captureState: AudioCaptureState;
  readonly audioLevel: number;
  readonly errorMessage: string | null;
}

export function FloatingWidgetStatus({
  state,
  captureState,
  audioLevel,
  errorMessage,
}: FloatingWidgetStatusProps) {
  if (captureState === 'error' || state === 'unavailable') {
    return (
      <div className="widget-status" role="alert">
        <p className="widget-status-primary">
          {captureState === 'error' ? 'Microphone error' : 'Widget unavailable'}
        </p>
        <p className="widget-status-secondary">
          {errorMessage ?? 'Open the main window to continue.'}
        </p>
      </div>
    );
  }

  if (captureState === 'capturing') {
    const pct = Math.round(Math.max(0, Math.min(1, audioLevel)) * 100);
    return (
      <div className="widget-status" role="status" aria-live="polite">
        <p className="widget-status-primary">Capturing audio</p>
        <div
          className="widget-level-track"
          role="progressbar"
          aria-label="Microphone input level"
          aria-valuenow={pct}
          aria-valuemin={0}
          aria-valuemax={100}
        >
          <div className="widget-level-fill" style={{ width: `${pct}%` }} />
        </div>
      </div>
    );
  }

  if (captureState === 'requesting-permission') {
    return (
      <div className="widget-status" role="status" aria-live="polite">
        <p className="widget-status-primary">Requesting microphone...</p>
        <p className="widget-status-secondary">Waiting for audio permission</p>
      </div>
    );
  }

  return (
    <div className="widget-status" role="status" aria-live="polite">
      <p className="widget-status-primary">
        {state === 'ready' ? 'Ready to capture' : 'Standing by'}
      </p>
      <p className="widget-status-secondary">Audio only — transcription coming soon</p>
    </div>
  );
}
