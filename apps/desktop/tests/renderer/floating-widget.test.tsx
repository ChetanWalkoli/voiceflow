import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_ACTIVATION_SHORTCUT,
  DEFAULT_APP_SETTINGS,
  type ThemeMode,
  type VoiceflowApi,
} from '@voiceflow/shared-types';
import { FloatingWidget } from '../../src/renderer/features/floating-widget';

describe('FloatingWidget UI', () => {
  let themeListener: ((theme: ThemeMode) => void) | null = null;
  let mockApi: VoiceflowApi;

  beforeEach(() => {
    themeListener = null;
    document.documentElement.removeAttribute('data-theme');

    mockApi = {
      app: {
        getInfo: vi.fn(),
        getStatus: vi.fn(),
        ping: vi.fn(),
      },
      settings: {
        getAll: vi.fn().mockResolvedValue({
          ...DEFAULT_APP_SETTINGS,
          theme: 'light',
          updatedAt: new Date().toISOString(),
        }),
        update: vi.fn(),
        reset: vi.fn(),
      },
      shortcuts: {
        getStatus: vi.fn(),
        update: vi.fn(),
        reset: vi.fn(),
      },
      widget: {
        getStatus: vi.fn().mockResolvedValue({
          visible: true,
          state: 'ready',
          error: null,
        }),
        hide: vi.fn().mockResolvedValue(undefined),
        openMain: vi.fn().mockResolvedValue(undefined),
        onThemeChanged: vi.fn((cb: (theme: ThemeMode) => void) => {
          themeListener = cb;
          return () => {
            themeListener = null;
          };
        }),
      },
    };

    Object.defineProperty(window, 'voiceflow', {
      value: mockApi,
      configurable: true,
      writable: true,
    });
  });

  it('renders ready state, shortcut hint, and wires hide and open-main controls', async () => {
    render(<FloatingWidget />);

    await waitFor(() => {
      expect(screen.getByText('Ready to capture')).toBeInTheDocument();
    });

    expect(screen.getByText('Voiceflow AI')).toBeInTheDocument();
    expect(screen.getByText('Ctrl + Shift + Space')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Start Mic' })).toBeInTheDocument();
    expect(screen.queryByText(/recording/i)).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Hide floating widget' }));
    expect(mockApi.widget.hide).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: 'Open main application' }));
    expect(mockApi.widget.openMain).toHaveBeenCalledTimes(1);

    expect(DEFAULT_ACTIVATION_SHORTCUT).toBe('CommandOrControl+Shift+Space');
  });

  it('synchronizes theme changes pushed from main process', async () => {
    render(<FloatingWidget />);

    await waitFor(() => {
      expect(document.documentElement.getAttribute('data-theme')).toBe('light');
    });

    themeListener?.('dark');
    await waitFor(() => {
      expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
    });
  });
});
