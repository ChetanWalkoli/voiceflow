import { Card } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';
import { useAppStore } from '../../stores/use-app-store';

export function SettingsPage() {
  const theme = useAppStore((state) => state.theme);
  const setTheme = useAppStore((state) => state.setTheme);

  return (
    <>
      <Card title="Appearance">
        <p className="card-body">
          Choose the interface theme for the desktop shell. Persistence in SQLite will be
          added in Phase 1.
        </p>
        <div className="theme-toggle-group" role="group" aria-label="Theme selection">
          <button
            type="button"
            className="theme-option"
            aria-pressed={theme === 'light'}
            onClick={() => setTheme('light')}
          >
            Light
          </button>
          <button
            type="button"
            className="theme-option"
            aria-pressed={theme === 'dark'}
            onClick={() => setTheme('dark')}
          >
            Dark
          </button>
        </div>
      </Card>

      <Card title="Audio, Shortcuts & AI Providers">
        <Badge variant="neutral">Coming in Phase 1–7</Badge>
        <p className="card-body" style={{ marginTop: 10 }}>
          Microphone selection, global keyboard shortcuts, Deepgram cloud speech
          recognition, offline whisper.cpp configuration, and Gemini writing preferences
          will appear here as each phase is implemented.
        </p>
      </Card>
    </>
  );
}
