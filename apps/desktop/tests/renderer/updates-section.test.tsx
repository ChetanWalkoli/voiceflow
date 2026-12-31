import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { UpdatePreferences, UpdateStateSnapshot } from '@voiceflow/shared-types';
import { UpdateBanner } from '../../src/renderer/components/updates/UpdateBanner';
import { UpdatesSection } from '../../src/renderer/features/settings/UpdatesSection';

const baseState: UpdateStateSnapshot = {
  status: 'idle',
  currentVersion: '0.1.0',
  availableVersion: null,
  releaseNotes: null,
  releaseDate: null,
  downloadProgress: null,
  lastCheckedAt: null,
  channel: 'stable',
  error: null,
  errorCategory: null,
  isDevMode: false,
  cancellationSupported: false,
  codeSigningConfigured: false,
};

const basePrefs: UpdatePreferences = {
  autoCheckEnabled: true,
  channel: 'stable',
  notificationsEnabled: true,
  autoDownload: false,
  autoInstall: false,
  updatedAt: '2026-12-31T00:00:00.000Z',
};

function setVoiceflowApi(api: unknown): void {
  Object.defineProperty(window, 'voiceflow', {
    value: api,
    configurable: true,
    writable: true,
  });
}

describe('UpdatesSection & UpdateBanner', () => {
  const originalVoiceflow = window.voiceflow;

  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    setVoiceflowApi(originalVoiceflow);
  });

  it('renders version, triggers manual check, download, and install actions', async () => {
    const checkForUpdates = vi.fn(async () => ({
      ...baseState,
      status: 'available' as const,
      availableVersion: '0.2.0',
      releaseNotes: 'Performance improvements',
    }));
    const downloadUpdate = vi.fn(async () => ({
      ...baseState,
      status: 'downloaded' as const,
      availableVersion: '0.2.0',
    }));
    const quitAndInstall = vi.fn(async () => ({ started: true }));
    const updatePreferences = vi.fn(async (input) => ({ ...basePrefs, ...input }));

    setVoiceflowApi({
      updates: {
        getState: vi.fn(async () => baseState),
        getPreferences: vi.fn(async () => basePrefs),
        updatePreferences,
        checkForUpdates,
        downloadUpdate,
        quitAndInstall,
        onStateChanged: vi.fn(() => () => undefined),
      },
    });

    render(<UpdatesSection />);
    await waitFor(() => expect(screen.getByText(/v0\.1\.0/i)).toBeInTheDocument());

    fireEvent.click(screen.getByRole('button', { name: /Check for updates/i }));
    await waitFor(() => expect(checkForUpdates).toHaveBeenCalledTimes(1));
    expect(screen.getByText(/v0\.2\.0/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Download update/i }));
    await waitFor(() => expect(downloadUpdate).toHaveBeenCalledTimes(1));
    expect(screen.getByRole('button', { name: /Restart and install/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Restart and install/i }));
    await waitFor(() => expect(quitAndInstall).toHaveBeenCalledTimes(1));
  });

  it('shows UpdateBanner when available and dismisses per version', async () => {
    setVoiceflowApi({
      updates: {
        getState: vi.fn(async () => ({
          ...baseState,
          status: 'available',
          availableVersion: '0.2.0',
        })),
        getPreferences: vi.fn(async () => basePrefs),
        updatePreferences: vi.fn(),
        checkForUpdates: vi.fn(),
        downloadUpdate: vi.fn(),
        quitAndInstall: vi.fn(),
        onStateChanged: vi.fn(() => () => undefined),
      },
    });

    render(<UpdateBanner />);
    await waitFor(() =>
      expect(screen.getByText(/Voiceflow AI v0\.2\.0 is available/i)).toBeInTheDocument(),
    );
    fireEvent.click(screen.getByRole('button', { name: /Later/i }));
    expect(screen.queryByText(/Voiceflow AI v0\.2\.0 is available/i)).not.toBeInTheDocument();
  });
});
