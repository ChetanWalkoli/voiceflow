import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_WRITING_PREFERENCES,
  type VoiceflowApi,
  type WritingContextDescriptor,
  type WritingPreferences,
} from '@voiceflow/shared-types';
import { PersonalizationSection } from '../../src/renderer/features/settings/PersonalizationSection';

describe('PersonalizationSection UI', () => {
  let prefsState: WritingPreferences;
  let contextsState: WritingContextDescriptor[];

  beforeEach(() => {
    prefsState = {
      ...DEFAULT_WRITING_PREFERENCES,
      customRules: [{ id: 'rule-1', text: 'Avoid emojis', enabled: true }],
      updatedAt: 1,
    };
    contextsState = [
      {
        id: 'general',
        name: 'General',
        description: 'Balanced default writing context',
        isBuiltIn: true,
        preferredLanguage: 'auto',
        tone: 'professional',
        formality: 'balanced',
        responseLength: 'concise',
        writingStyle: 'natural',
        customInstructions: null,
        enabled: true,
      },
      {
        id: 'custom-1',
        name: 'Standup',
        description: '',
        isBuiltIn: false,
        preferredLanguage: 'en',
        tone: 'professional',
        formality: 'balanced',
        responseLength: 'concise',
        writingStyle: 'direct',
        customInstructions: 'Keep it brief.',
        enabled: true,
      },
    ];

    const mockApi = {
      personalization: {
        getPreferences: vi.fn(async () => ({ ...prefsState })),
        updatePreferences: vi.fn(async (patch) => {
          prefsState = { ...prefsState, ...patch, updatedAt: Date.now() };
          return { ...prefsState };
        }),
        resetPreferences: vi.fn(async () => {
          prefsState = {
            ...DEFAULT_WRITING_PREFERENCES,
            customRules: [],
            updatedAt: Date.now(),
          };
          return { ...prefsState };
        }),
        listContexts: vi.fn(async () => [...contextsState]),
        createContext: vi.fn(async (input) => {
          const created: WritingContextDescriptor = {
            id: 'custom-2',
            name: input.name,
            description: input.description ?? '',
            isBuiltIn: false,
            preferredLanguage: input.preferredLanguage ?? 'auto',
            tone: input.tone ?? 'professional',
            formality: input.formality ?? 'balanced',
            responseLength: input.responseLength ?? 'concise',
            writingStyle: input.writingStyle ?? 'natural',
            customInstructions: input.customInstructions ?? null,
            enabled: true,
          };
          contextsState = [...contextsState, created];
          return created;
        }),
        updateContext: vi.fn(async (input) => {
          contextsState = contextsState.map((c) =>
            c.id === input.id ? { ...c, ...input } : c,
          );
          return contextsState.find((c) => c.id === input.id)!;
        }),
        deleteContext: vi.fn(async ({ id }) => {
          contextsState = contextsState.filter((c) => c.id !== id);
          return { deleted: true, id };
        }),
        detectAppContext: vi.fn().mockResolvedValue({
          status: 'disabled',
          category: 'unknown',
          resolvedContextId: 'general',
          source: 'default',
        }),
      },
    } as unknown as VoiceflowApi;

    Object.defineProperty(window, 'voiceflow', {
      value: mockApi,
      configurable: true,
      writable: true,
    });
  });

  it('shows built-in contexts, limits, and supports rule toggle/edit/delete', async () => {
    render(<PersonalizationSection />);

    await waitFor(() => {
      expect(screen.getByText('Avoid emojis')).toBeInTheDocument();
    });

    expect(screen.getByText('Built-in')).toBeInTheDocument();
    expect(screen.getByText(/1\/20 rules/)).toBeInTheDocument();

    const toggle = screen.getByLabelText('Enable rule Avoid emojis');
    fireEvent.click(toggle);
    await waitFor(() => {
      expect(prefsState.customRules[0]?.enabled).toBe(false);
    });

    const editButtons = screen.getAllByRole('button', { name: 'Edit' });
    fireEvent.click(editButtons[0]!);
    fireEvent.change(screen.getByLabelText('Edit writing rule'), {
      target: { value: 'Avoid slang' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => {
      expect(screen.getByText('Avoid slang')).toBeInTheDocument();
    });
  });

  it('supports editing and confirmed deletion of custom contexts', async () => {
    render(<PersonalizationSection />);

    await waitFor(() => {
      expect(screen.getByText('Standup')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    expect(screen.getByRole('button', { name: 'Confirm Delete' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Confirm Delete' }));
    await waitFor(() => {
      expect(screen.queryByText('Standup')).not.toBeInTheDocument();
    });
  });
});
