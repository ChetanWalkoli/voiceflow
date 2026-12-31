import { useEffect } from 'react';
import { AppShell } from '../components/layout/AppShell';
import { ErrorBoundary } from '../components/ui/ErrorBoundary';
import { UpdateBanner } from '../components/updates/UpdateBanner';
import { useAppStore } from '../stores/use-app-store';
import { ThemeProvider } from './providers/ThemeProvider';
import { AppRouter } from './router';
import { getRouteMeta } from './route-meta';

export function App() {
  const route = useAppStore((state) => state.route);
  const toggleTheme = useAppStore((state) => state.toggleTheme);
  const theme = useAppStore((state) => state.theme);
  const isSavingSettings = useAppStore((state) => state.isSavingSettings);
  const loadSystemStatus = useAppStore((state) => state.loadSystemStatus);
  const loadSettings = useAppStore((state) => state.loadSettings);
  const loadShortcutStatus = useAppStore((state) => state.loadShortcutStatus);

  useEffect(() => {
    void Promise.all([loadSystemStatus(), loadSettings(), loadShortcutStatus()]);
  }, [loadSystemStatus, loadSettings, loadShortcutStatus]);

  const meta = getRouteMeta(route);

  return (
    <ThemeProvider>
      <AppShell
        title={meta.title}
        description={meta.description}
        headerAction={
          <button
            type="button"
            className="button-secondary"
            disabled={isSavingSettings}
            onClick={() => void toggleTheme()}
            aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
          >
            {theme === 'dark' ? 'Light mode' : 'Dark mode'}
          </button>
        }
      >
        <UpdateBanner />
        <ErrorBoundary scope={`route:${route}`} key={route}>
          <AppRouter />
        </ErrorBoundary>
      </AppShell>
    </ThemeProvider>
  );
}
