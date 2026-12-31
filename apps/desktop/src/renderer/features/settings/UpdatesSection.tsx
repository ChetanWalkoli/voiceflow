import { useEffect, useState } from 'react';
import type {
  UpdateChannel,
  UpdatePreferences,
  UpdatePreferencesInput,
  UpdateStateSnapshot,
} from '@voiceflow/shared-types';
import { Badge } from '../../components/ui/Badge';
import { Card } from '../../components/ui/Card';

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) {
    return '0 B';
  }
  const units = ['B', 'KB', 'MB', 'GB'];
  const idx = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  return `${(bytes / Math.pow(1024, idx)).toFixed(idx === 0 ? 0 : 1)} ${units[idx]}`;
}

function getStatusBadge(status: UpdateStateSnapshot['status']): {
  label: string;
  variant: 'neutral' | 'ok' | 'warn' | 'error';
} {
  switch (status) {
    case 'checking':
      return { label: 'Checking…', variant: 'neutral' };
    case 'up-to-date':
      return { label: 'Up to date', variant: 'ok' };
    case 'available':
      return { label: 'Update available', variant: 'warn' };
    case 'downloading':
      return { label: 'Downloading…', variant: 'neutral' };
    case 'downloaded':
      return { label: 'Ready to install', variant: 'ok' };
    case 'installing':
      return { label: 'Restarting…', variant: 'neutral' };
    case 'error':
      return { label: 'Update error', variant: 'error' };
    case 'idle':
    default:
      return { label: 'Idle', variant: 'neutral' };
  }
}

export function UpdatesSection() {
  const [state, setState] = useState<UpdateStateSnapshot | null>(null);
  const [prefs, setPrefs] = useState<UpdatePreferences | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    const api = window.voiceflow?.updates;
    if (!api) {
      return;
    }

    let mounted = true;
    void Promise.all([api.getState(), api.getPreferences()])
      .then(([nextState, nextPrefs]) => {
        if (!mounted) return;
        setState(nextState);
        setPrefs(nextPrefs);
      })
      .catch(() => {
        // Ignore IPC unavailable in isolated tests
      });

    const unsubscribe = api.onStateChanged((nextState) => {
      if (mounted) {
        setState(nextState);
      }
    });

    return () => {
      mounted = false;
      unsubscribe();
    };
  }, []);

  const updatePrefs = async (patch: UpdatePreferencesInput) => {
    const api = window.voiceflow?.updates;
    if (!api) return;
    setIsSaving(true);
    try {
      const updated = await api.updatePreferences(patch);
      setPrefs(updated);
    } finally {
      setIsSaving(false);
    }
  };

  const handleCheck = async () => {
    const api = window.voiceflow?.updates;
    if (!api) return;
    const next = await api.checkForUpdates();
    setState(next);
  };

  const handleDownload = async () => {
    const api = window.voiceflow?.updates;
    if (!api) return;
    const next = await api.downloadUpdate();
    setState(next);
  };

  const handleInstall = async () => {
    const api = window.voiceflow?.updates;
    if (!api) return;
    await api.quitAndInstall();
  };

  if (!window.voiceflow?.updates) {
    return null;
  }

  const badge = getStatusBadge(state?.status ?? 'idle');
  const isBusy =
    state?.status === 'checking' ||
    state?.status === 'downloading' ||
    state?.status === 'installing';

  return (
    <Card title="Updates & Release Management">
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 10 }}>
        <Badge variant={badge.variant}>{badge.label}</Badge>
        {state ? (
          <span className="card-body" style={{ margin: 0 }}>
            Current version: <strong>v{state.currentVersion}</strong>
          </span>
        ) : null}
      </div>

      {state?.isDevMode ? (
        <p className="card-body" style={{ marginBottom: 10 }}>
          Automatic update checks are disabled in development mode.
        </p>
      ) : null}

      {state && !state.codeSigningConfigured ? (
        <p className="card-body" style={{ marginBottom: 10 }}>
          Note: Windows code signing is not yet configured for this build. Public
          auto-updates require a signed release certificate.
        </p>
      ) : null}

      {state?.status === 'available' && state.availableVersion ? (
        <div style={{ marginBottom: 12 }}>
          <p className="card-body" style={{ margin: '0 0 8px 0' }}>
            Version <strong>v{state.availableVersion}</strong> is available.
          </p>
          {state.releaseNotes ? (
            <p className="card-body" style={{ margin: '0 0 8px 0', whiteSpace: 'pre-wrap' }}>
              {state.releaseNotes}
            </p>
          ) : null}
          <button
            type="button"
            className="button-primary"
            onClick={() => void handleDownload()}
          >
            Download update
          </button>
        </div>
      ) : null}

      {state?.status === 'downloading' && state.downloadProgress ? (
        <div style={{ marginBottom: 12 }} aria-live="polite">
          <p className="card-body" style={{ margin: '0 0 6px 0' }}>
            Downloading update: {state.downloadProgress.percent.toFixed(0)}%
            {state.downloadProgress.totalBytes > 0
              ? ` (${formatBytes(state.downloadProgress.transferredBytes)} / ${formatBytes(state.downloadProgress.totalBytes)})`
              : ''}
          </p>
          <div
            role="progressbar"
            aria-valuenow={Math.round(state.downloadProgress.percent)}
            aria-valuemin={0}
            aria-valuemax={100}
            style={{
              height: 6,
              borderRadius: 999,
              background: 'var(--border-subtle, rgba(128,128,128,0.25))',
              overflow: 'hidden',
            }}
          >
            <div
              style={{
                width: `${Math.min(100, Math.max(0, state.downloadProgress.percent))}%`,
                height: '100%',
                background: 'var(--accent-primary, #1f5eff)',
              }}
            />
          </div>
        </div>
      ) : null}

      {state?.status === 'downloaded' && state.availableVersion ? (
        <div style={{ marginBottom: 12 }}>
          <p className="card-body" style={{ margin: '0 0 8px 0' }}>
            Version <strong>v{state.availableVersion}</strong> is downloaded and ready to
            install. Voiceflow AI will close active sessions safely before restarting.
          </p>
          <button
            type="button"
            className="button-primary"
            onClick={() => void handleInstall()}
          >
            Restart and install
          </button>
        </div>
      ) : null}

      {state?.status === 'error' && state.error ? (
        <p className="card-body" role="alert" style={{ marginBottom: 10 }}>
          {state.error}
        </p>
      ) : null}

      <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 14 }}>
        <button
          type="button"
          className="button-secondary"
          disabled={isBusy}
          onClick={() => void handleCheck()}
        >
          {state?.status === 'checking'
            ? 'Checking…'
            : state?.status === 'error'
              ? 'Retry check'
              : 'Check for updates'}
        </button>
        {state?.lastCheckedAt ? (
          <span className="card-body" style={{ margin: 0 }}>
            Last checked: {new Date(state.lastCheckedAt).toLocaleString()}
          </span>
        ) : null}
      </div>

      {prefs ? (
        <div className="settings-rows">
          <label className="settings-row">
            <span>Release channel</span>
            <select
              className="settings-select"
              aria-label="Release channel"
              disabled={isSaving || isBusy}
              value={prefs.channel}
              onChange={(event) =>
                void updatePrefs({ channel: event.target.value as UpdateChannel })
              }
            >
              <option value="stable">Stable</option>
              <option value="beta">Beta</option>
            </select>
          </label>

          <label className="settings-row">
            <span>Check for updates automatically</span>
            <input
              type="checkbox"
              disabled={isSaving}
              checked={prefs.autoCheckEnabled}
              onChange={(event) =>
                void updatePrefs({ autoCheckEnabled: event.target.checked })
              }
            />
          </label>

          <label className="settings-row">
            <span>Show update notifications</span>
            <input
              type="checkbox"
              disabled={isSaving}
              checked={prefs.notificationsEnabled}
              onChange={(event) =>
                void updatePrefs({ notificationsEnabled: event.target.checked })
              }
            />
          </label>

          <label className="settings-row">
            <span>Download updates automatically</span>
            <input
              type="checkbox"
              disabled={isSaving}
              checked={prefs.autoDownload}
              onChange={(event) =>
                void updatePrefs({ autoDownload: event.target.checked })
              }
            />
          </label>

          <label className="settings-row">
            <span>Install downloaded updates automatically</span>
            <input
              type="checkbox"
              disabled={isSaving}
              checked={prefs.autoInstall}
              onChange={(event) =>
                void updatePrefs({ autoInstall: event.target.checked })
              }
            />
          </label>
        </div>
      ) : null}
    </Card>
  );
}
