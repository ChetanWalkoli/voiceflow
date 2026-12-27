import type { AppRoute } from '@voiceflow/shared-types';
import { useAppStore } from '../../stores/use-app-store';
import { Badge } from '../ui/Badge';

interface NavEntry {
  route: AppRoute;
  label: string;
}

const NAV_ITEMS: readonly NavEntry[] = [
  { route: 'dashboard', label: 'Dashboard' },
  { route: 'conversations', label: 'Conversations' },
  { route: 'writing', label: 'AI Writing' },
  { route: 'commands', label: 'Commands' },
  { route: 'history', label: 'History' },
  { route: 'dictionary', label: 'Dictionary' },
  { route: 'settings', label: 'Settings' },
];

export function Sidebar() {
  const route = useAppStore((state) => state.route);
  const setRoute = useAppStore((state) => state.setRoute);
  const appStatus = useAppStore((state) => state.appStatus);
  const statusError = useAppStore((state) => state.statusError);
  const appInfo = useAppStore((state) => state.appInfo);

  const isReady = Boolean(appStatus?.ready && !statusError);

  return (
    <aside className="sidebar" aria-label="Primary navigation">
      <div>
        <div className="brand">
          <div className="brand-mark" aria-hidden="true">
            V
          </div>
          <div>
            <div className="brand-name">Voiceflow AI</div>
            <div className="brand-subtitle">Windows Desktop</div>
          </div>
        </div>

        <nav className="nav-section">
          {NAV_ITEMS.map((item) => (
            <button
              key={item.route}
              type="button"
              className="nav-item"
              aria-current={route === item.route ? 'page' : undefined}
              onClick={() => setRoute(item.route)}
            >
              <span>{item.label}</span>
            </button>
          ))}
        </nav>
      </div>

      <div className="sidebar-footer">
        <div className="status-row">
          <span className="status-indicator">
            <span
              className={`status-dot ${isReady ? 'status-dot--ok' : statusError ? 'status-dot--error' : ''}`}
              aria-hidden="true"
            />
            {isReady ? 'Ready' : statusError ? 'Disconnected' : 'Checking...'}
          </span>
          <Badge variant="neutral">Phase 0</Badge>
        </div>
        <div className="status-row">
          <span>Version</span>
          <span>{appInfo ? `v${appInfo.version}` : 'v0.1.0'}</span>
        </div>
      </div>
    </aside>
  );
}
