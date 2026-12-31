import { Component, type ErrorInfo, type ReactNode } from 'react';

export interface ErrorBoundaryProps {
  readonly scope: string;
  readonly children: ReactNode;
  readonly compact?: boolean;
}

interface ErrorBoundaryState {
  readonly hasError: boolean;
}

/**
 * Contains rendering exceptions so a single route or widget error never crashes
 * the Electron window. Intentionally omits stack traces, file paths, and user
 * content from both the fallback UI and logged error metadata.
 */
export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  override state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  override componentDidCatch(_error: Error, _info: ErrorInfo): void {
    // Log only non-sensitive scope metadata — never stack traces or user content.
    console.error(`[ErrorBoundary] Rendering failure contained in ${this.props.scope}`);
  }

  private readonly handleRetry = () => {
    this.setState({ hasError: false });
  };

  override render(): ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }

    if (this.props.compact) {
      return (
        <div
          className="floating-widget"
          role="alert"
          aria-label="Widget error recovery"
          style={{ padding: 12, gap: 8 }}
        >
          <p className="widget-error-text" style={{ margin: 0 }}>
            Something went wrong in the widget.
          </p>
          <button
            type="button"
            className="widget-capture-button"
            onClick={this.handleRetry}
          >
            Try Again
          </button>
        </div>
      );
    }

    return (
      <section className="card" role="alert" aria-label="Application error recovery">
        <h2 className="card-title">Something went wrong</h2>
        <p className="card-body">
          This view encountered an unexpected error. Your saved settings and data remain
          safe.
        </p>
        <div className="shortcut-actions">
          <button
            type="button"
            className="button-secondary"
            onClick={this.handleRetry}
          >
            Try Again
          </button>
        </div>
      </section>
    );
  }
}
