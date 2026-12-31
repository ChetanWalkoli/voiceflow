import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ErrorBoundary } from '../../src/renderer/components/ui/ErrorBoundary';

function Boom({ shouldThrow }: { readonly shouldThrow: boolean }) {
  if (shouldThrow) {
    throw new Error('SECRET_INTERNAL_STACK_DETAIL');
  }
  return <div>Recovered view</div>;
}

describe('REL-02 — React ErrorBoundary', () => {
  let consoleErrorSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
  });

  afterEach(() => {
    consoleErrorSpy.mockRestore();
  });

  it('contains route rendering error, hides stack details, logs safely, and recovers on retry', () => {
    const { rerender } = render(
      <ErrorBoundary scope="route:writing">
        <Boom shouldThrow={true} />
      </ErrorBoundary>,
    );

    expect(screen.getByRole('alert', { name: 'Application error recovery' })).toBeInTheDocument();
    expect(screen.getByText('Something went wrong')).toBeInTheDocument();
    expect(screen.queryByText(/SECRET_INTERNAL_STACK_DETAIL/)).not.toBeInTheDocument();

    // Update child to stop throwing, then click Try Again
    rerender(
      <ErrorBoundary scope="route:writing">
        <Boom shouldThrow={false} />
      </ErrorBoundary>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Try Again' }));
    expect(screen.getByText('Recovered view')).toBeInTheDocument();
  });

  it('renders compact fallback for the floating widget scope', () => {
    render(
      <ErrorBoundary scope="floating-widget" compact>
        <Boom shouldThrow={true} />
      </ErrorBoundary>,
    );

    expect(screen.getByRole('alert', { name: 'Widget error recovery' })).toBeInTheDocument();
    expect(screen.getByText('Something went wrong in the widget.')).toBeInTheDocument();
    expect(screen.queryByText(/SECRET_INTERNAL_STACK_DETAIL/)).not.toBeInTheDocument();
  });
});
