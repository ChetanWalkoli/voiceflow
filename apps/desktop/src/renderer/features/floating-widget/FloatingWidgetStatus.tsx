import type { FloatingWidgetState } from '@voiceflow/shared-types';

interface FloatingWidgetStatusProps {
  readonly state: FloatingWidgetState;
  readonly errorMessage: string | null;
}

export function FloatingWidgetStatus({
  state,
  errorMessage,
}: FloatingWidgetStatusProps) {
  if (state === 'unavailable') {
    return (
      <div className="widget-status" role="alert">
        <p className="widget-status-primary">Widget unavailable</p>
        <p className="widget-status-secondary">
          {errorMessage ?? 'Open the main window to continue.'}
        </p>
      </div>
    );
  }

  return (
    <div className="widget-status" role="status" aria-live="polite">
      <p className="widget-status-primary">
        {state === 'ready' ? 'Ready when you are' : 'Standing by'}
      </p>
      <p className="widget-status-secondary">
        Voice capture arrives in an upcoming feature
      </p>
    </div>
  );
}
