import { Badge } from '../../components/ui/Badge';
import { Card } from '../../components/ui/Card';
import { useAppStore } from '../../stores/use-app-store';

const PLANNED_CAPABILITIES = [
  { name: 'Local SQLite Database & Persistent Settings', phase: 'Phase 1' },
  { name: 'Microphone & Audio Management', phase: 'Phase 2' },
  { name: 'Global Shortcuts, Tray & Floating Widget', phase: 'Phase 3' },
  { name: 'Deepgram Cloud STT & Text Insertion', phase: 'Phase 4' },
  { name: 'Transcription History & Personal Dictionary', phase: 'Phase 5' },
  { name: 'Offline STT (whisper.cpp)', phase: 'Phase 6' },
  { name: 'Gemini AI Writing Intelligence (Backend)', phase: 'Phase 7' },
] as const;

export function DashboardPage() {
  const appInfo = useAppStore((state) => state.appInfo);
  const appStatus = useAppStore((state) => state.appStatus);
  const statusError = useAppStore((state) => state.statusError);
  const isLoadingStatus = useAppStore((state) => state.isLoadingStatus);

  return (
    <>
      <div className="grid-two">
        <Card title="Application Status">
          {statusError ? (
            <Badge variant="error">IPC Unavailable</Badge>
          ) : appStatus?.ready ? (
            <Badge variant="ok">Foundation Ready</Badge>
          ) : (
            <Badge variant="warn">
              {isLoadingStatus ? 'Checking...' : 'Initializing'}
            </Badge>
          )}
          <p className="card-body" style={{ marginTop: 10 }}>
            {statusError
              ? statusError
              : (appStatus?.phase ??
                'Voiceflow AI desktop shell is running in Phase 0 foundation mode.')}
          </p>
        </Card>

        <Card title="Security Isolation">
          <Badge variant="ok">Enforced</Badge>
          <dl className="kv-list">
            <dt className="kv-key">contextIsolation</dt>
            <dd className="kv-value">true</dd>
            <dt className="kv-key">nodeIntegration</dt>
            <dd className="kv-value">false</dd>
            <dt className="kv-key">sandbox</dt>
            <dd className="kv-value">true</dd>
          </dl>
        </Card>
      </div>

      <Card title="Runtime Information">
        <dl className="kv-list">
          <dt className="kv-key">Platform</dt>
          <dd className="kv-value">
            {appInfo ? `${appInfo.platform} (${appInfo.arch})` : 'Unavailable'}
          </dd>
          <dt className="kv-key">Electron</dt>
          <dd className="kv-value">{appInfo?.electronVersion ?? 'Unavailable'}</dd>
          <dt className="kv-key">Chromium</dt>
          <dd className="kv-value">{appInfo?.chromeVersion ?? 'Unavailable'}</dd>
          <dt className="kv-key">Node.js</dt>
          <dd className="kv-value">{appInfo?.nodeVersion ?? 'Unavailable'}</dd>
        </dl>
      </Card>

      <Card title="Planned Capabilities (Not Yet Implemented)">
        <p className="card-body">
          Voiceflow AI is developed feature by feature. The items below are scheduled for
          upcoming phases and are intentionally omitted from Phase 0.
        </p>
        <ul className="planned-list">
          {PLANNED_CAPABILITIES.map((cap) => (
            <li key={cap.name} className="planned-item">
              <span>{cap.name}</span>
              <Badge variant="neutral">{cap.phase}</Badge>
            </li>
          ))}
        </ul>
      </Card>
    </>
  );
}
