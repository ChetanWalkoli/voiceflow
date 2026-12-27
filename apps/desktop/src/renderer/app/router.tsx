import { DashboardPage } from '../features/dashboard';
import { DictionaryPage } from '../features/dictionary';
import { HistoryPage } from '../features/history';
import { SettingsPage } from '../features/settings';
import { WritingPage } from '../features/writing';
import { useAppStore } from '../stores/use-app-store';

export function AppRouter() {
  const route = useAppStore((state) => state.route);

  switch (route) {
    case 'writing':
      return <WritingPage />;
    case 'history':
      return <HistoryPage />;
    case 'dictionary':
      return <DictionaryPage />;
    case 'settings':
      return <SettingsPage />;
    case 'dashboard':
    default:
      return <DashboardPage />;
  }
}
