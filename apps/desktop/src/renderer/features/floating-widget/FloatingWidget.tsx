import { useEffect, useState } from 'react';
import {
  DEFAULT_ACTIVATION_SHORTCUT,
  type FloatingWidgetState,
  type ResolvedTheme,
  type ThemeMode,
} from '@voiceflow/shared-types';
import { getVoiceflowApi } from '../../lib/ipc-client';
import { formatAcceleratorForDisplay } from '../settings/shortcut-format';
import { FloatingWidgetHeader } from './FloatingWidgetHeader';
import { FloatingWidgetStatus } from './FloatingWidgetStatus';

function resolveTheme(mode: ThemeMode): ResolvedTheme {
  if (mode === 'system') {
    if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
      return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    }
    return 'light';
  }
  return mode;
}

export function FloatingWidget() {
  const [state, setState] = useState<FloatingWidgetState>(() =>
    getVoiceflowApi() ? 'ready' : 'unavailable',
  );
  const [errorMessage, setErrorMessage] = useState<string | null>(() =>
    getVoiceflowApi() ? null : 'Desktop IPC bridge unavailable.',
  );
  const [shortcut, setShortcut] = useState<string>(DEFAULT_ACTIVATION_SHORTCUT);
  const [themeMode, setThemeMode] = useState<ThemeMode>('system');

  useEffect(() => {
    const apply = () => {
      document.documentElement.setAttribute('data-theme', resolveTheme(themeMode));
    };

    apply();

    if (
      themeMode !== 'system' ||
      typeof window === 'undefined' ||
      typeof window.matchMedia !== 'function'
    ) {
      return;
    }

    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
    const handleChange = () => apply();
    mediaQuery.addEventListener('change', handleChange);
    return () => mediaQuery.removeEventListener('change', handleChange);
  }, [themeMode]);

  useEffect(() => {
    const api = getVoiceflowApi();
    if (!api) {
      return;
    }

    let cancelled = false;

    void Promise.all([api.settings.getAll(), api.widget.getStatus()])
      .then(([settings, status]) => {
        if (cancelled) {
          return;
        }
        setThemeMode(settings.theme);
        setShortcut(settings.activationShortcut);
        setState(status.state === 'idle' ? 'ready' : status.state);
        setErrorMessage(status.error);
      })
      .catch(() => {
        if (cancelled) {
          return;
        }
        setState('unavailable');
        setErrorMessage('Unable to load widget state.');
      });

    const unsubscribeTheme = api.widget.onThemeChanged((nextTheme) => {
      setThemeMode(nextTheme);
    });

    return () => {
      cancelled = true;
      unsubscribeTheme();
    };
  }, []);

  const handleHide = () => {
    const api = getVoiceflowApi();
    if (api) {
      void api.widget.hide();
    }
  };

  const handleOpenMain = () => {
    const api = getVoiceflowApi();
    if (api) {
      void api.widget.openMain();
    }
  };

  return (
    <div className="floating-widget" aria-label="Voiceflow AI Floating Widget">
      <FloatingWidgetHeader
        state={state}
        onOpenMain={handleOpenMain}
        onHide={handleHide}
      />
      <FloatingWidgetStatus state={state} errorMessage={errorMessage} />
      <footer className="widget-footer">
        <span className="widget-shortcut">
          {formatAcceleratorForDisplay(shortcut)}
        </span>
        <button
          type="button"
          className="widget-open-link"
          onClick={handleOpenMain}
        >
          Dashboard
        </button>
      </footer>
    </div>
  );
}
