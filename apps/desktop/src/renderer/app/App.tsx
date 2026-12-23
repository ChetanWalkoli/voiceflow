import { useEffect } from 'react';
import { AppShell } from '../components/layout/AppShell';
import { useAppStore } from '../stores/use-app-store';
import { ThemeProvider } from './providers/ThemeProvider';
import { AppRouter } from './router';
import { getRouteMeta } from './route-meta';

export function App() {
  const route = useAppStore((state) => state.route);
  const toggleTheme = useAppStore((state) => state.toggleTheme);
  const theme = useAppStore((state) => state.theme);
  const loadSystemStatus = useAppStore((state) => state.loadSystemStatus);

  useEffect(() => {
    void loadSystemStatus();
  }, [loadSystemStatus]);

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
            onClick={toggleTheme}
            aria-label={`Switch to ${theme === 'light' ? 'dark' : 'light'} theme`}
          >
            {theme === 'light' ? 'Dark mode' : 'Light mode'}
          </button>
        }
      >
        <AppRouter />
      </AppShell>
    </ThemeProvider>
  );
}
