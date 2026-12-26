import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { VoiceflowApi } from '@voiceflow/shared-types';
import { HistoryPage } from '../../src/renderer/features/history';

describe('HistoryPage', () => {
  let mockHistoryApi: VoiceflowApi['history'];

  beforeEach(() => {
    mockHistoryApi = {
      getPage: vi.fn().mockResolvedValue({
        items: [
          {
            id: 'entry-1',
            sessionId: 'sess-11112222',
            sequence: 0,
            preview: 'Hello from Voiceflow history',
            textLength: 28,
            language: 'en',
            createdAt: Date.UTC(2026, 11, 27, 10, 0),
            updatedAt: Date.UTC(2026, 11, 27, 10, 0),
          },
        ],
        total: 1,
        page: 1,
        pageSize: 20,
        totalPages: 1,
      }),
      search: vi.fn().mockResolvedValue({
        items: [],
        total: 0,
        page: 1,
        pageSize: 20,
        totalPages: 0,
      }),
      getById: vi.fn().mockResolvedValue({
        id: 'entry-1',
        sessionId: 'sess-11112222',
        sequence: 0,
        text: 'Hello from Voiceflow history full text',
        language: 'en',
        createdAt: Date.UTC(2026, 11, 27, 10, 0),
        updatedAt: Date.UTC(2026, 11, 27, 10, 0),
      }),
      delete: vi.fn().mockResolvedValue({ deleted: true, id: 'entry-1' }),
      onUpdated: vi.fn(() => () => undefined),
    };

    Object.defineProperty(window, 'voiceflow', {
      value: { history: mockHistoryApi } as unknown as VoiceflowApi,
      configurable: true,
      writable: true,
    });
  });

  it('loads entries, opens detail view, and supports confirmed delete', async () => {
    render(<HistoryPage />);

    await waitFor(() => {
      expect(screen.getByText('Hello from Voiceflow history')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByText('Hello from Voiceflow history'));
    await waitFor(() => {
      expect(screen.getByTestId('history-detail-text')).toHaveTextContent(
        'Hello from Voiceflow history full text',
      );
    });

    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    fireEvent.click(screen.getByRole('button', { name: 'Confirm delete' }));

    await waitFor(() => {
      expect(mockHistoryApi.delete).toHaveBeenCalledWith({ id: 'entry-1' });
    });
  });

  it('shows empty state when history search has no matches', async () => {
    render(<HistoryPage />);

    await waitFor(() => {
      expect(screen.getByText('Hello from Voiceflow history')).toBeInTheDocument();
    });

    fireEvent.change(screen.getByLabelText('Search transcription history'), {
      target: { value: 'nonexistent' },
    });

    await waitFor(() => {
      expect(mockHistoryApi.search).toHaveBeenCalledWith({
        query: 'nonexistent',
        page: 1,
        pageSize: 20,
      });
      expect(screen.getByText('No matching transcriptions found.')).toBeInTheDocument();
    });
  });
});
