import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { VoiceflowApi } from '@voiceflow/shared-types';
import { WritingPage } from '../../src/renderer/features/writing';
import { useAppStore } from '../../src/renderer/stores/use-app-store';

describe('WritingPage', () => {
  let mockWritingApi: VoiceflowApi['writing'];
  let insertApprovedText: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    useAppStore.setState({ route: 'writing', writingDraftText: '' });
    insertApprovedText = vi.fn().mockResolvedValue({
      ok: true,
      status: { state: 'sent', target: null, lastSentAt: null, error: null },
      errorCode: null,
    });

    mockWritingApi = {
      getCredentialStatus: vi.fn().mockResolvedValue({
        configured: true,
        encryptionAvailable: true,
        decryptable: true,
      }),
      saveApiKey: vi.fn(),
      validateApiKey: vi.fn(),
      removeApiKey: vi.fn(),
      getModels: vi.fn().mockResolvedValue([
        {
          id: 'gemini-3.5-flash-lite',
          label: 'Gemini 3.5 Flash-Lite',
          description: 'Fast model',
          isDefault: true,
        },
        {
          id: 'gemini-3.6-flash',
          label: 'Gemini 3.6 Flash',
          description: 'Stable Flash model',
          isDefault: false,
        },
      ]),
      execute: vi.fn().mockResolvedValue({
        requestId: 'req-1',
        operation: 'tone',
        modelId: 'gemini-3.5-flash-lite',
        status: 'completed',
        outputText: 'Could you please send the report when you have a moment?',
        error: null,
      }),
      cancel: vi.fn().mockResolvedValue({ cancelled: true }),
    };

    Object.defineProperty(window, 'voiceflow', {
      value: {
        writing: mockWritingApi,
        insertion: {
          insertApprovedText,
        },
      } as unknown as VoiceflowApi,
      configurable: true,
      writable: true,
    });
  });

  it('switches operations, displays conditional tone options, previews result, and inserts on explicit click', async () => {
    render(<WritingPage />);

    await waitFor(() => {
      expect(screen.getByText('Gemini: Connected')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Tone' }));
    expect(screen.getByLabelText('Target tone')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Target tone'), {
      target: { value: 'polite' },
    });

    fireEvent.change(screen.getByLabelText('Source text'), {
      target: { value: 'Send report now.' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Improve with AI' }));

    await waitFor(() => {
      expect(screen.getByTestId('writing-output-text')).toHaveTextContent(
        'Could you please send the report when you have a moment?',
      );
    });

    fireEvent.click(screen.getByRole('button', { name: 'Insert into Active App' }));
    await waitFor(() => {
      expect(insertApprovedText).toHaveBeenCalledWith({
        text: 'Could you please send the report when you have a moment?',
      });
    });
  });

  it('shows missing credential banner and disables Improve with AI when unconfigured', async () => {
    mockWritingApi.getCredentialStatus = vi.fn().mockResolvedValue({
      configured: false,
      encryptionAvailable: true,
      decryptable: false,
    });

    render(<WritingPage />);

    await waitFor(() => {
      expect(screen.getByText('Gemini API Key Required')).toBeInTheDocument();
    });

    fireEvent.change(screen.getByLabelText('Source text'), {
      target: { value: 'Hello world' },
    });
    expect(screen.getByRole('button', { name: 'Improve with AI' })).toBeDisabled();
  });
});
