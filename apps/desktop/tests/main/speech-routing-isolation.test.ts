import { describe, expect, it, vi } from 'vitest';
import type { SpeechSessionPurpose, TranscriptSegment } from '@voiceflow/shared-types';
import { SpeechSessionManager } from '../../src/main/services/speech/speech-session-manager.js';
import type {
  SpeechProvider,
  SpeechProviderCallbacks,
} from '../../src/main/services/speech/speech-provider.js';
import type { CredentialManager } from '../../src/main/services/speech/credential-manager.js';

function createFakeProvider() {
  let activeCallbacks: SpeechProviderCallbacks | null = null;
  const forceClose = vi.fn();
  const finalizeAndClose = vi.fn(async () => undefined);
  const sendAudio = vi.fn(() => true);

  const provider: SpeechProvider = {
    connect: vi.fn(async (params) => {
      activeCallbacks = params.callbacks;
      return {
        sendAudio,
        getBufferedBytes: () => 0,
        isOpen: () => true,
        finalizeAndClose,
        forceClose,
      };
    }),
  };

  return {
    provider,
    emitTranscript: (text: string, isFinal = true) => {
      activeCallbacks?.onTranscript({
        text,
        isFinal,
        speechFinal: isFinal,
        confidence: 0.99,
        start: 0,
        end: 1,
      });
    },
    forceClose,
    finalizeAndClose,
    sendAudio,
  };
}

describe('SpeechSessionManager — routing isolation & single microphone ownership', () => {
  const fakeCreds = {
    getApiKey: () => 'fake-deepgram-key-123456',
  } as unknown as CredentialManager;

  it('rejects conflicting conversation start while voice_typing owns the microphone', async () => {
    const fake = createFakeProvider();
    const manager = new SpeechSessionManager({
      credentialManager: fakeCreds,
      provider: fake.provider,
      getDefaultLanguage: () => 'en',
    });

    const first = await manager.startSession('en', 'voice_typing');
    expect(first.ok).toBe(true);
    expect(manager.getActivePurpose()).toBe('voice_typing');

    const conflict = await manager.startSession('en', 'conversation');
    expect(conflict.ok).toBe(false);
    expect(conflict.status.error).toMatch(/voice typing/i);
    expect(manager.getActivePurpose()).toBe('voice_typing');

    await manager.stopSession();
    expect(manager.getActivePurpose()).toBeNull();

    // Safe handoff after release
    const second = await manager.startSession('en', 'conversation');
    expect(second.ok).toBe(true);
    expect(manager.getActivePurpose()).toBe('conversation');
  });

  it('rejects conflicting voice_typing start while conversation owns the microphone', async () => {
    const fake = createFakeProvider();
    const manager = new SpeechSessionManager({
      credentialManager: fakeCreds,
      provider: fake.provider,
      getDefaultLanguage: () => 'en',
    });

    const first = await manager.startSession('en', 'conversation');
    expect(first.ok).toBe(true);

    const conflict = await manager.startSession('en', 'voice_typing');
    expect(conflict.ok).toBe(false);
    expect(conflict.status.error).toMatch(/AI conversation/i);
    expect(manager.getActivePurpose()).toBe('conversation');

    await manager.stopSession();
    expect(manager.getActivePurpose()).toBeNull();
  });

  it('tags transcripts with the active session purpose and never leaks across workflows', async () => {
    const fake = createFakeProvider();
    const manager = new SpeechSessionManager({
      credentialManager: fakeCreds,
      provider: fake.provider,
      getDefaultLanguage: () => 'en',
    });

    const received: Array<{ segment: TranscriptSegment; purpose: SpeechSessionPurpose }> = [];
    const insertMock = vi.fn();
    const historyMock = vi.fn();

    manager.setEventListeners({
      onTranscript: (segment, purpose) => {
        received.push({ segment, purpose });
        if (purpose === 'voice_typing' && segment.isFinal) {
          insertMock(segment.text);
          historyMock(segment.text);
        }
      },
      onStatusChanged: () => undefined,
    });

    // Conversation session must NEVER trigger insertion or history
    await manager.startSession('en', 'conversation');
    fake.emitTranscript('What is the weather?', true);
    expect(received).toHaveLength(1);
    expect(received[0]?.purpose).toBe('conversation');
    expect(insertMock).not.toHaveBeenCalled();
    expect(historyMock).not.toHaveBeenCalled();

    await manager.stopSession();

    // Voice typing session routes to insertion and history
    await manager.startSession('en', 'voice_typing');
    fake.emitTranscript('Hello Notepad', true);
    expect(received).toHaveLength(2);
    expect(received[1]?.purpose).toBe('voice_typing');
    expect(insertMock).toHaveBeenCalledWith('Hello Notepad');
    expect(historyMock).toHaveBeenCalledWith('Hello Notepad');
  });

  it('rejects audio chunks after session stops and is safe on repeated dispose()', async () => {
    const fake = createFakeProvider();
    const manager = new SpeechSessionManager({
      credentialManager: fakeCreds,
      provider: fake.provider,
      getDefaultLanguage: () => 'en',
    });

    const started = await manager.startSession('en', 'conversation');
    const sid = started.status.sessionId!;
    await manager.stopSession();

    expect(manager.sendAudioChunk(sid, 0, new Uint8Array([1, 2, 3]))).toBe(false);
    expect(fake.sendAudio).not.toHaveBeenCalled();

    expect(() => manager.dispose()).not.toThrow();
    expect(() => manager.dispose()).not.toThrow();
    expect(manager.getActivePurpose()).toBeNull();
  });
});
