import { useEffect, useState } from 'react';
import type { UpdateStateSnapshot } from '@voiceflow/shared-types';

/**
 * Non-intrusive, deduplicated banner shown in the main window when an update is
 * available, downloading, or ready to install.
 */
export function UpdateBanner() {
  const [state, setState] = useState<UpdateStateSnapshot | null>(null);
  const [notificationsEnabled, setNotificationsEnabled] = useState(true);
  const [dismissedVersion, setDismissedVersion] = useState<string | null>(null);

  useEffect(() => {
    const api = window.voiceflow?.updates;
    if (!api) {
      return;
    }

    let mounted = true;
    void Promise.all([api.getState(), api.getPreferences()])
      .then(([nextState, prefs]) => {
        if (!mounted) return;
        setState(nextState);
        setNotificationsEnabled(prefs.notificationsEnabled);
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

  if (!notificationsEnabled || !state || !state.availableVersion) {
    return null;
  }

  if (
    state.status !== 'available' &&
    state.status !== 'downloading' &&
    state.status !== 'downloaded'
  ) {
    return null;
  }

  if (
    dismissedVersion === state.availableVersion &&
    (state.status === 'available' || state.status === 'downloaded')
  ) {
    return null;
  }

  const version = state.availableVersion;

  return (
    <div
      role="status"
      aria-live="polite"
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 12,
        padding: '10px 14px',
        marginBottom: 14,
        borderRadius: 8,
        border: '1px solid var(--border-subtle, rgba(128,128,128,0.28))',
        background: 'var(--bg-surface, transparent)',
      }}
    >
      <span style={{ fontSize: 13 }}>
        {state.status === 'available' && `Voiceflow AI v${version} is available.`}
        {state.status === 'downloading' &&
          `Downloading Voiceflow AI v${version} (${Math.round(state.downloadProgress?.percent ?? 0)}%)…`}
        {state.status === 'downloaded' &&
          `Voiceflow AI v${version} is ready to install.`}
      </span>
      <div style={{ display: 'flex', gap: 8 }}>
        {state.status === 'available' ? (
          <>
            <button
              type="button"
              className="button-primary"
              onClick={() => void window.voiceflow?.updates?.downloadUpdate()}
            >
              Download
            </button>
            <button
              type="button"
              className="button-secondary"
              onClick={() => setDismissedVersion(version)}
            >
              Later
            </button>
          </>
        ) : null}
        {state.status === 'downloaded' ? (
          <>
            <button
              type="button"
              className="button-primary"
              onClick={() => void window.voiceflow?.updates?.quitAndInstall()}
            >
              Restart &amp; install
            </button>
            <button
              type="button"
              className="button-secondary"
              onClick={() => setDismissedVersion(version)}
            >
              Later
            </button>
          </>
        ) : null}
      </div>
    </div>
  );
}
