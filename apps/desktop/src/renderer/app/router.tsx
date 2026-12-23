import { DashboardPage } from '../features/dashboard';
import { SettingsPage } from '../features/settings';
import { useAppStore } from '../stores/use-app-store';

export function AppRouter() {
  const route = useAppStore((state) => state.route);

  switch (route) {
    case 'settings':
      return <SettingsPage />;
    case 'dashboard':
    default:
      return <DashboardPage />;
  }
}
