import type { FloatingWidgetState } from '@voiceflow/shared-types';

interface FloatingWidgetHeaderProps {
  readonly state: FloatingWidgetState;
  readonly onOpenMain: () => void;
  readonly onHide: () => void;
}

export function FloatingWidgetHeader({
  state,
  onOpenMain,
  onHide,
}: FloatingWidgetHeaderProps) {
  const dotModifier =
    state === 'ready'
      ? 'widget-brand-dot--ready'
      : state === 'unavailable'
        ? 'widget-brand-dot--unavailable'
        : '';

  return (
    <header className="widget-header">
      <div className="widget-brand">
        <span className={`widget-brand-dot ${dotModifier}`} aria-hidden="true" />
        <span className="widget-title">Voiceflow AI</span>
      </div>

      <div className="widget-controls">
        <button
          type="button"
          className="widget-icon-button"
          aria-label="Open main application"
          title="Open Voiceflow AI"
          onClick={onOpenMain}
        >
          ↗
        </button>
        <button
          type="button"
          className="widget-icon-button"
          aria-label="Hide floating widget"
          title="Hide widget"
          onClick={onHide}
        >
          ×
        </button>
      </div>
    </header>
  );
}
