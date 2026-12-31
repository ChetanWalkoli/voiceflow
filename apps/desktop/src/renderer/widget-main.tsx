import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { ErrorBoundary } from './components/ui/ErrorBoundary';
import { FloatingWidget } from './features/floating-widget';
import './styles/tokens.css';
import './styles/global.css';
import './features/floating-widget/floating-widget.css';

const rootElement = document.getElementById('widget-root');

if (!rootElement) {
  throw new Error('Root element #widget-root not found in widget document.');
}

createRoot(rootElement).render(
  <StrictMode>
    <ErrorBoundary scope="floating-widget" compact>
      <FloatingWidget />
    </ErrorBoundary>
  </StrictMode>,
);
