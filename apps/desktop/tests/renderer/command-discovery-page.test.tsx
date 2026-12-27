import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { CommandAlias, VoiceflowApi } from '@voiceflow/shared-types';
import { CommandDiscoveryPage } from '../../src/renderer/features/commands/CommandDiscoveryPage';

describe('CommandDiscoveryPage', () => {
  let aliases: CommandAlias[];

  beforeEach(() => {
    aliases = [];
    const mockApi = {
      commands: {
        getCatalog: vi.fn().mockResolvedValue([
          {
            id: 'nav.settings',
            label: 'Open Settings',
            description: 'Navigate to application settings.',
            aliases: ['open settings', 'settings kholo'],
            category: 'navigation',
            riskLevel: 'low',
            requiresConfirmation: false,
            enabled: true,
          },
          {
            id: 'settings.dark_mode',
            label: 'Switch to Dark Mode',
            description: 'Set theme to dark.',
            aliases: ['switch to dark mode'],
            category: 'settings',
            riskLevel: 'low',
            requiresConfirmation: false,
            enabled: true,
          },
        ]),
        execute: vi.fn().mockResolvedValue({
          ok: true,
          requestId: 'r1',
          state: 'success',
          status: 'matched',
          commandId: 'nav.settings',
          action: { type: 'navigate', route: 'settings' },
          candidates: [],
          message: 'Opening settings.',
          spokenFeedback: 'Opening settings.',
        }),
      },
      commandDiscovery: {
        getSettings: vi.fn().mockResolvedValue({
          contextualSuggestionsEnabled: true,
          personalAliasesEnabled: true,
          usageBasedSuggestionsEnabled: false,
          updatedAt: 0,
        }),
        updateSettings: vi.fn().mockResolvedValue({
          contextualSuggestionsEnabled: true,
          personalAliasesEnabled: true,
          usageBasedSuggestionsEnabled: true,
          updatedAt: 1,
        }),
        listAliases: vi.fn(async () => [...aliases]),
        createAlias: vi.fn(async (input) => {
          const created: CommandAlias = {
            id: 'alias-1',
            commandId: input.commandId,
            phrase: input.phrase,
            normalizedPhrase: input.phrase.toLowerCase(),
            enabled: true,
            createdAt: 1,
            updatedAt: 1,
          };
          aliases = [created, ...aliases];
          return created;
        }),
        updateAlias: vi.fn(),
        deleteAlias: vi.fn(async ({ id }) => {
          aliases = aliases.filter((a) => a.id !== id);
          return { deleted: true, id };
        }),
        getSuggestions: vi.fn().mockResolvedValue([
          {
            commandId: 'nav.settings',
            title: 'Open Settings',
            description: 'Navigate to application settings.',
            category: 'navigation',
            riskLevel: 'low',
            examplePhrase: 'open settings',
            relevanceReason: 'Suggested for dashboard',
            score: 100,
          },
        ]),
        getUsage: vi.fn().mockResolvedValue([]),
        clearUsage: vi.fn().mockResolvedValue({ cleared: true }),
      },
    } as unknown as VoiceflowApi;

    Object.defineProperty(window, 'voiceflow', {
      value: mockApi,
      configurable: true,
      writable: true,
    });
  });

  it('filters commands by search and category and shows empty state', async () => {
    render(<CommandDiscoveryPage />);

    await waitFor(() => {
      expect(screen.getByText('Set theme to dark.')).toBeInTheDocument();
    });

    fireEvent.change(screen.getByLabelText('Search commands'), {
      target: { value: 'dark' },
    });
    expect(screen.getByText('Set theme to dark.')).toBeInTheDocument();
    expect(screen.queryByText('Navigate to application settings.')).not.toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Search commands'), {
      target: { value: 'zzzz-none' },
    });
    expect(screen.getByText('No commands match your search.')).toBeInTheDocument();
  });

  it('creates and confirm-deletes a personal alias', async () => {
    render(<CommandDiscoveryPage />);

    await waitFor(() => {
      expect(screen.getByLabelText('Personal alias phrase')).toBeInTheDocument();
    });

    fireEvent.change(screen.getByLabelText('Personal alias phrase'), {
      target: { value: 'Meri settings kholo' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Add Alias' }));

    await waitFor(() => {
      expect(screen.getByText('Meri settings kholo')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    fireEvent.click(screen.getByRole('button', { name: 'Confirm Delete' }));

    await waitFor(() => {
      expect(screen.queryByText('Meri settings kholo')).not.toBeInTheDocument();
    });
  });
});
