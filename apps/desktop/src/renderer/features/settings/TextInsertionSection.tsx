import { Card } from '../../components/ui/Card';
import { useAppStore } from '../../stores/use-app-store';

export function TextInsertionSection() {
  const settings = useAppStore((state) => state.settings);
  const isSavingSettings = useAppStore((state) => state.isSavingSettings);
  const updateSettings = useAppStore((state) => state.updateSettings);

  return (
    <Card title="System-wide Text Insertion">
      <p className="card-body">
        Automatically paste finalized Deepgram transcripts into the active Windows
        application via controlled in-process Win32 input (Ctrl+V). Only finalized
        segments are sent. Elevated (Administrator) apps may block synthetic input under
        Windows UIPI.
      </p>

      <div className="settings-rows">
        <label className="settings-row">
          <span>Automatic text insertion</span>
          <input
            type="checkbox"
            disabled={isSavingSettings}
            checked={settings.autoInsertEnabled}
            onChange={(event) =>
              void updateSettings({ autoInsertEnabled: event.target.checked })
            }
          />
        </label>

        <label className="settings-row">
          <span>Lock target window for session</span>
          <input
            type="checkbox"
            disabled={isSavingSettings || !settings.autoInsertEnabled}
            checked={settings.lockTargetWindow}
            onChange={(event) =>
              void updateSettings({ lockTargetWindow: event.target.checked })
            }
          />
        </label>

        <label className="settings-row">
          <span>Restore previous clipboard after paste</span>
          <input
            type="checkbox"
            disabled={isSavingSettings || !settings.autoInsertEnabled}
            checked={settings.restoreClipboardAfterInsert}
            onChange={(event) =>
              void updateSettings({
                restoreClipboardAfterInsert: event.target.checked,
              })
            }
          />
        </label>
      </div>
    </Card>
  );
}
