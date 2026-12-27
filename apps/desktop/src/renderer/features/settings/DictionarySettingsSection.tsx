import { Card } from '../../components/ui/Card';
import { useAppStore } from '../../stores/use-app-store';

export function DictionarySettingsSection() {
  const settings = useAppStore((state) => state.settings);
  const isSavingSettings = useAppStore((state) => state.isSavingSettings);
  const updateSettings = useAppStore((state) => state.updateSettings);

  return (
    <Card title="Personal Dictionary Integration">
      <p className="card-body">
        Control which providers receive bounded terms from your local Personal
        Dictionary. Cloud options are disabled by default for privacy — enabling them
        sends selected enabled terms only during active requests.
      </p>

      <div className="settings-rows">
        <label className="settings-row">
          <span>Use dictionary for local Whisper (offline)</span>
          <input
            type="checkbox"
            disabled={isSavingSettings}
            checked={settings.useDictionaryForWhisper}
            onChange={(event) =>
              void updateSettings({
                useDictionaryForWhisper: event.target.checked,
              })
            }
          />
        </label>

        <label className="settings-row">
          <span>Send keyterms to Deepgram Nova-3 (cloud)</span>
          <input
            type="checkbox"
            disabled={isSavingSettings}
            checked={settings.useDictionaryForDeepgram}
            onChange={(event) =>
              void updateSettings({
                useDictionaryForDeepgram: event.target.checked,
              })
            }
          />
        </label>

        <label className="settings-row">
          <span>Include terminology context in Gemini AI Writing (cloud)</span>
          <input
            type="checkbox"
            disabled={isSavingSettings}
            checked={settings.useDictionaryForGemini}
            onChange={(event) =>
              void updateSettings({
                useDictionaryForGemini: event.target.checked,
              })
            }
          />
        </label>
      </div>
    </Card>
  );
}
