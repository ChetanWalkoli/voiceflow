import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { VoiceflowApi } from '@voiceflow/shared-types';
import { DictionaryPage } from '../../src/renderer/features/dictionary';
import { useAppStore } from '../../src/renderer/stores/use-app-store';

describe('DictionaryPage', () => {
  let mockDictionaryApi: VoiceflowApi['dictionary'];

  beforeEach(() => {
    useAppStore.setState({ route: 'dictionary', dictionaryDraftTerm: '' });

    mockDictionaryApi = {
      list: vi.fn().mockResolvedValue({
        items: [
          {
            id: 'entry-1',
            term: 'LangGraph',
            normalizedTerm: 'langgraph',
            category: 'technical',
            description: null,
            pronunciation: null,
            aliases: ['lang graph'],
            preferredReplacement: null,
            caseSensitive: false,
            enabled: true,
            createdAt: 1000,
            updatedAt: 1000,
          },
        ],
        total: 1,
        page: 1,
        pageSize: 25,
        totalPages: 1,
      }),
      get: vi.fn(),
      add: vi.fn().mockResolvedValue({}),
      update: vi.fn().mockResolvedValue({}),
      delete: vi.fn().mockResolvedValue({ deleted: true, id: 'entry-1' }),
      getStats: vi.fn().mockResolvedValue({
        total: 1,
        enabled: 1,
        disabled: 0,
        byCategory: {
          personal: 0,
          technical: 1,
          abbreviation: 0,
          organization: 0,
          product: 0,
          custom: 0,
        },
      }),
      exportToFile: vi.fn().mockResolvedValue({ ok: true, cancelled: false, error: null }),
      importFromFile: vi.fn().mockResolvedValue({
        ok: true,
        cancelled: false,
        imported: 1,
        skippedDuplicates: 0,
        invalidCount: 0,
        error: null,
      }),
    };

    Object.defineProperty(window, 'voiceflow', {
      value: { dictionary: mockDictionaryApi } as unknown as VoiceflowApi,
      configurable: true,
      writable: true,
    });
  });

  it('renders entries, adds a word, and deletes with confirmation', async () => {
    render(<DictionaryPage />);

    await waitFor(() => {
      expect(screen.getByText('LangGraph')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Add Word' }));
    fireEvent.change(screen.getByLabelText('Dictionary term'), {
      target: { value: 'Voiceflow' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save Word' }));

    await waitFor(() => {
      expect(mockDictionaryApi.add).toHaveBeenCalledWith(
        expect.objectContaining({ term: 'Voiceflow' }),
      );
    });

    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    fireEvent.click(screen.getByRole('button', { name: 'Confirm' }));

    await waitFor(() => {
      expect(mockDictionaryApi.delete).toHaveBeenCalledWith({ id: 'entry-1' });
    });
  });
});
