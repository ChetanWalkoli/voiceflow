import { describe, expect, it, vi } from 'vitest';
import type { CredentialManager } from '../../src/main/services/speech/credential-manager.js';
import type {
  SpeechProvider,
  SpeechProviderConnection,
  SpeechProviderConnectOptions,
} from '../../src/main/services/speech/speech-provider.js';
import { SpeechSessionManager } from '../../src/main/services/speech/speech-session-manager.js';

function createFakeCreds(key: string | null) {
  return {
    getApiKey: vi.fn(() => key),
  } as unknown as CredentialManager;
}

function createFakeProvider(bufferedBytes = 0) {
  let capturedOptions: SpeechProviderConnectOptions | null = null;
  let open = true;

  const connection: SpeechProviderConnection = {
    sendAudio: vi.fn(() => open),
    finalizeAndClose: vi.fn(async () => {
      open = false;
    }),
    forceClose: vi.fn(() => {
      open = false;
    }),
    isOpen: () => open,
    getBufferedBytes: () => bufferedBytes,
  };

  const provider: SpeechProvider = {
    connect: vi.fn(async (options) => {
      capturedOptions = options;
      return connection;
    }),
  };

  return {
    provider,
    connection,
    emitTranscript: (text: string, isFinal: boolean, speechFinal = false) =>
      capturedOptions?.callbacks.onTranscript({
        text,
        isFinal,
        speechFinal,
        confidence: 0.95,
        start: 0,
        end: 1,
      }),
  };
}

describe('SpeechSessionManager', () => {
  it('returns clear error when API key is missing', async () => {
    const manager = new SpeechSessionManager({
      credentialManager: createFakeCreds(null),
      provider: createFakeProvider().provider,
      getDefaultLanguage: () => 'en',
    });

    const result = await manager.startSession();
    expect(result.ok).toBe(false);
    expect(result.status.state).toBe('error');
    expect(result.status.error).toContain('not configured');
  });

  it('streams ordered PCM chunks, emits transcripts, and finalizes cleanly', async () => {
    const fake = createFakeProvider();
    const transcripts: string[] = [];

    const manager = new SpeechSessionManager({
      credentialManager: createFakeCreds('dg_valid_key_12345678'),
      provider: fake.provider,
      getDefaultLanguage: () => 'en',
      onTranscript: (seg) => transcripts.push(`${seg.isFinal ? 'F' : 'I'}:${seg.text}`),
    });

    const started = await manager.startSession('en');
    expect(started.ok).toBe(true);
    const sid = started.status.sessionId ?? '';

    // Duplicate session start rejected
    const duplicate = await manager.startSession('en');
    expect(duplicate.ok).toBe(false);

    // Ordered chunks accepted; duplicate sequence rejected
    expect(manager.sendAudioChunk(sid, 0, new Uint8Array(100))).toBe(true);
    expect(manager.sendAudioChunk(sid, 0, new Uint8Array(100))).toBe(false);
    expect(manager.sendAudioChunk(sid, 1, new Uint8Array(100))).toBe(true);

    fake.emitTranscript('hel', false);
    fake.emitTranscript('hello world', true, true);
    expect(transcripts).toEqual(['I:hel', 'F:hello world']);

    const stopped = await manager.stopSession();
    expect(stopped.state).toBe('idle');
    expect(fake.connection.finalizeAndClose).toHaveBeenCalledTimes(1);
  });

  it('stops session when backpressure queue exceeds max buffer limit', async () => {
    const fake = createFakeProvider(600 * 1024);
    const manager = new SpeechSessionManager({
      credentialManager: createFakeCreds('dg_valid_key_12345678'),
      provider: fake.provider,
      getDefaultLanguage: () => 'en',
    });

    const started = await manager.startSession();
    const sid = started.status.sessionId ?? '';
    const sent = manager.sendAudioChunk(sid, 0, new Uint8Array(1024));

    expect(sent).toBe(false);
    expect(fake.connection.forceClose).toHaveBeenCalledTimes(1);
    expect(manager.getStatus().state).toBe('error');
  });

  it('validates Deepgram API key via projects endpoint', async () => {
    const fetchOk = vi.fn().mockResolvedValue({ ok: true, status: 200 });
    const managerOk = new SpeechSessionManager({
      credentialManager: createFakeCreds('dg_valid_key_12345678'),
      provider: createFakeProvider().provider,
      getDefaultLanguage: () => 'en',
      fetchImpl: fetchOk as unknown as typeof fetch,
    });
    expect(await managerOk.validateApiKey()).toEqual({ ok: true, error: null });

    const fetch401 = vi.fn().mockResolvedValue({ ok: false, status: 401 });
    const manager401 = new SpeechSessionManager({
      credentialManager: createFakeCreds('dg_invalid_key_12345678'),
      provider: createFakeProvider().provider,
      getDefaultLanguage: () => 'en',
      fetchImpl: fetch401 as unknown as typeof fetch,
    });
    const bad = await manager401.validateApiKey();
    expect(bad.ok).toBe(false);
    expect(bad.error).toContain('rejected');
  });
});
