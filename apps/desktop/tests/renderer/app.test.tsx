import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { VoiceflowApi } from '@voiceflow/shared-types';
import { App } from '../../src/renderer/app/App';
import { useAppStore } from '../../src/renderer/stores/use-app-store';

function installMockBridge(): void {
  const mockApi: VoiceflowApi = {
    app: {
      getInfo: vi.fn().mockResolvedValue({
        name: 'Voiceflow AI',
        version: '0.1.0',
        platform: 'win32',
        arch: 'x64',
        electronVersion: '45.8.2',
        chromeVersion: '134.0.0',
        nodeVersion: '22.0.0',
      }),
      getStatus: vi.fn().mockResolvedValue({
        ready: true,
        phase: 'Phase 0 — Architecture Foundation',
        mode: 'test',
        uptimeSeconds: 1.2,
      }),
      ping: vi.fn().mockResolvedValue({
        ok: true,
        echo: 'test',
        timestamp: new Date().toISOString(),
      }),
    },
  };

  Object.defineProperty(window, 'voiceflow', {
    value: mockApi,
    configurable: true,
    writable: true,
  });
}

describe('Voiceflow AI Desktop Shell', () => {
  beforeEach(() => {
    useAppStore.setState({
      route: 'dashboard',
      theme: 'light',
      appInfo: null,
      appStatus: null,
      statusError: null,
      isLoadingStatus: false,
    });
    installMockBridge();
  });

  it('renders branding, sidebar navigation, and loads application status via IPC', async () => {
    render(<App />);

    expect(screen.getByText('Voiceflow AI')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Dashboard' })).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText('Foundation Ready')).toBeInTheDocument();
    });

    expect(screen.getByText('win32 (x64)')).toBeInTheDocument();
    expect(screen.getByText('45.8.2')).toBeInTheDocument();
  });

  it('navigates to Settings and toggles light/dark theme', async () => {
    render(<App />);

    fireEvent.click(screen.getByRole('button', { name: 'Settings' }));

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Settings' })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Dark' }));
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');

    fireEvent.click(screen.getByRole('button', { name: 'Light' }));
    expect(document.documentElement.getAttribute('data-theme')).toBe('light');
  });
});
