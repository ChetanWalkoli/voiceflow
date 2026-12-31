import { Badge } from '../../components/ui/Badge';
import { Card } from '../../components/ui/Card';
import { useAppStore } from '../../stores/use-app-store';
import { DeepgramSection } from './DeepgramSection';
import { DictionarySettingsSection } from './DictionarySettingsSection';
import { GeminiSection } from './GeminiSection';
import { GlobalShortcutSection } from './GlobalShortcutSection';
import { MicrophoneSection } from './MicrophoneSection';
import { OfflineWhisperSection } from './OfflineWhisperSection';
import { PersonalizationSection } from './PersonalizationSection';
import { SpeechIntelligenceSection } from './SpeechIntelligenceSection';
import { TextInsertionSection } from './TextInsertionSection';
import { UpdatesSection } from './UpdatesSection';
import { VoiceCommandsSection } from './VoiceCommandsSection';
import type { InterfaceLanguage, ThemeMode } from '@voiceflow/shared-types';

const THEME_OPTIONS: readonly { readonly value: ThemeMode; readonly label: string }[] = [
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
  { value: 'system', label: 'System' },
];

const LANGUAGE_OPTIONS: readonly {
  readonly value: InterfaceLanguage;
  readonly label: string;
}[] = [
  { value: 'en', label: 'English' },
  { value: 'hi', label: 'Hindi' },
];

export function SettingsPage() {
  const settings = useAppStore((state) => state.settings);
  const isLoadingSettings = useAppStore((state) => state.isLoadingSettings);
  const isSavingSettings = useAppStore((state) => state.isSavingSettings);
  const settingsError = useAppStore((state) => state.settingsError);
  const setTheme = useAppStore((state) => state.setTheme);
  const updateSettings = useAppStore((state) => state.updateSettings);
  const resetSettings = useAppStore((state) => state.resetSettings);

  const isBusy = isLoadingSettings || isSavingSettings;

  return (
    <>
      {settingsError ? (
        <Card title="Settings Sync Notice">
          <Badge variant="error">Error</Badge>
          <p className="card-body" style={{ marginTop: 10 }}>
            {settingsError}
          </p>
        </Card>
      ) : null}

      <Card title="Appearance">
        <p className="card-body">
          Choose the interface theme. Changes are persisted locally in SQLite and restored
          automatically on restart.
        </p>
        <div className="theme-toggle-group" role="group" aria-label="Theme selection">
          {THEME_OPTIONS.map((option) => (
            <button
              key={option.value}
              type="button"
              className="theme-option"
              disabled={isBusy}
              aria-pressed={settings.theme === option.value}
              onClick={() => void setTheme(option.value)}
            >
              {option.label}
            </button>
          ))}
        </div>
      </Card>

      <GlobalShortcutSection />

      <MicrophoneSection />

      <DeepgramSection />

      <OfflineWhisperSection />

      <SpeechIntelligenceSection />

      <TextInsertionSection />

      <GeminiSection />

      <DictionarySettingsSection />

      <PersonalizationSection />

      <VoiceCommandsSection />

      <UpdatesSection />

      <Card title="General Preferences">
        <p className="card-body">
          Preferences below are saved locally. OS-level startup behavior will be connected
          in a future feature.
        </p>

        <div className="settings-rows">
          <label className="settings-row">
            <span>Interface language</span>
            <select
              className="settings-select"
              aria-label="Interface language"
              disabled={isBusy}
              value={settings.language}
              onChange={(event) =>
                void updateSettings({
                  language: event.target.value as InterfaceLanguage,
                })
              }
            >
              {LANGUAGE_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>

          <label className="settings-row">
            <span>Launch at startup (preference only)</span>
            <input
              type="checkbox"
              disabled={isBusy}
              checked={settings.launchAtStartup}
              onChange={(event) =>
                void updateSettings({ launchAtStartup: event.target.checked })
              }
            />
          </label>

          <label className="settings-row">
            <span>Minimize to tray</span>
            <input
              type="checkbox"
              disabled={isBusy}
              checked={settings.minimizeToTray}
              onChange={(event) =>
                void updateSettings({ minimizeToTray: event.target.checked })
              }
            />
          </label>

          <label className="settings-row">
            <span>Start minimized</span>
            <input
              type="checkbox"
              disabled={isBusy}
              checked={settings.startMinimized}
              onChange={(event) =>
                void updateSettings({ startMinimized: event.target.checked })
              }
            />
          </label>
        </div>

        <div style={{ marginTop: 16 }}>
          <button
            type="button"
            className="button-secondary"
            disabled={isBusy}
            onClick={() => void resetSettings()}
          >
            Reset to defaults
          </button>
        </div>
      </Card>

      <Card title="AI Writing Intelligence">
        <Badge variant="neutral">Coming in Future Features</Badge>
        <p className="card-body" style={{ marginTop: 10 }}>
          Gemini writing assistance, grammar correction, and rewriting will appear here
          when the backend phase begins.
        </p>
      </Card>
    </>
  );
}
