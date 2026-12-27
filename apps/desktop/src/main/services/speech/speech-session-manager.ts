import { randomUUID } from 'node:crypto';
import type {
  SpeechLanguage,
  SpeechProviderId,
  SpeechSessionPurpose,
  SpeechSessionState,
  SpeechSessionStatus,
  StartSpeechSessionResult,
  TranscriptSegment,
  ValidateCredentialResult,
} from '@voiceflow/shared-types';
import { logger } from '../logger.js';
import type { CredentialManager } from './credential-manager.js';
import {
  buildDeepgramAuthHeaders,
  DEEPGRAM_LIMITS,
  DEEPGRAM_PROJECTS_ENDPOINT,
} from './deepgram-config.js';
import { DeepgramProvider } from './deepgram-provider.js';
import {
  classifyDeepgramHttpStatus,
  sanitizeProviderError,
  SPEECH_ERROR_MESSAGES,
} from './speech-errors.js';
import type {
  SpeechProvider,
  SpeechProviderConnection,
} from './speech-provider.js';

export interface SpeechSessionManagerOptions {
  readonly credentialManager: CredentialManager;
  readonly provider?: SpeechProvider;
  readonly whisperProvider?: SpeechProvider;
  readonly getDefaultLanguage: () => SpeechLanguage;
  readonly getActiveProvider?: () => SpeechProviderId;
  readonly getDeepgramKeyterms?: () => readonly string[];
  readonly getWhisperPrompt?: () => string;
  readonly onTranscript?: (segment: TranscriptSegment, purpose: SpeechSessionPurpose) => void;
  readonly onStatusChanged?: (status: SpeechSessionStatus) => void;
  readonly fetchImpl?: typeof fetch;
}

/**
 * Coordinates exactly one active real-time speech recognition session,
 * enforces bounded backpressure, tracks transcript sequences, validates BYOK
 * credentials, and guarantees idempotent teardown.
 */
export class SpeechSessionManager {
  private readonly credentialManager: CredentialManager;
  private readonly provider: SpeechProvider;
  private readonly whisperProvider: SpeechProvider | undefined;
  private readonly getDefaultLanguage: () => SpeechLanguage;
  private readonly getActiveProvider: () => SpeechProviderId;
  private readonly getDeepgramKeyterms: () => readonly string[];
  private readonly getWhisperPrompt: () => string;
  private readonly fetchImpl: typeof fetch;
  private onTranscript:
    | ((segment: TranscriptSegment, purpose: SpeechSessionPurpose) => void)
    | undefined;
  private onStatusChanged: ((status: SpeechSessionStatus) => void) | undefined;

  private state: SpeechSessionState = 'idle';
  private sessionId: string | null = null;
  private purpose: SpeechSessionPurpose | null = null;
  private language: SpeechLanguage = 'en';
  private error: string | null = null;
  private connection: SpeechProviderConnection | null = null;
  private lastAudioSequence = -1;
  private transcriptSequence = 0;
  private disposed = false;

  constructor(options: SpeechSessionManagerOptions) {
    this.credentialManager = options.credentialManager;
    this.provider = options.provider ?? new DeepgramProvider();
    this.whisperProvider = options.whisperProvider;
    this.getDefaultLanguage = options.getDefaultLanguage;
    this.getActiveProvider = options.getActiveProvider ?? (() => 'deepgram');
    this.getDeepgramKeyterms = options.getDeepgramKeyterms ?? (() => []);
    this.getWhisperPrompt = options.getWhisperPrompt ?? (() => '');
    this.fetchImpl = options.fetchImpl ?? fetch;
    this.onTranscript = options.onTranscript;
    this.onStatusChanged = options.onStatusChanged;
    this.language = options.getDefaultLanguage();
  }

  setEventListeners(listeners: {
    onTranscript: (segment: TranscriptSegment, purpose: SpeechSessionPurpose) => void;
    onStatusChanged: (status: SpeechSessionStatus) => void;
  }): void {
    this.onTranscript = listeners.onTranscript;
    this.onStatusChanged = listeners.onStatusChanged;
  }

  getActivePurpose(): SpeechSessionPurpose | null {
    return this.purpose;
  }

  getStatus(): SpeechSessionStatus {
    return {
      state: this.state,
      sessionId: this.sessionId,
      purpose: this.purpose,
      language: this.language,
      error: this.error,
      queuedBytes: this.connection?.getBufferedBytes() ?? 0,
    };
  }

  async validateApiKey(): Promise<ValidateCredentialResult> {
    const apiKey = this.credentialManager.getApiKey();
    if (!apiKey) {
      return { ok: false, error: SPEECH_ERROR_MESSAGES.missingApiKey };
    }

    try {
      const response = await this.fetchImpl(DEEPGRAM_PROJECTS_ENDPOINT, {
        method: 'GET',
        headers: buildDeepgramAuthHeaders(apiKey),
      });

      if (response.ok) {
        return { ok: true, error: null };
      }

      return { ok: false, error: classifyDeepgramHttpStatus(response.status) };
    } catch (error) {
      return { ok: false, error: sanitizeProviderError(error) };
    }
  }

  async startSession(
    requestedLanguage?: SpeechLanguage,
    requestedPurpose: SpeechSessionPurpose = 'voice_typing',
  ): Promise<StartSpeechSessionResult> {
    if (this.disposed) {
      return { ok: false, status: this.getStatus() };
    }

    if (
      this.state === 'connecting' ||
      this.state === 'listening' ||
      this.state === 'finalizing'
    ) {
      if (this.purpose && this.purpose !== requestedPurpose) {
        const ownerLabel =
          this.purpose === 'conversation'
            ? 'an AI conversation'
            : this.purpose === 'voice_command'
              ? 'voice command mode'
              : 'voice typing';
        return {
          ok: false,
          status: {
            ...this.getStatus(),
            error: `Microphone is currently in use by ${ownerLabel}. Stop it before starting another session.`,
          },
        };
      }
      return { ok: false, status: this.getStatus() };
    }

    const providerId = this.getActiveProvider();
    const activeProvider =
      providerId === 'whisper-local' ? this.whisperProvider : this.provider;

    if (providerId === 'whisper-local' && !activeProvider) {
      this.setState(
        'error',
        null,
        this.language,
        'Offline Whisper provider is unavailable in this session.',
      );
      return { ok: false, status: this.getStatus() };
    }

    const apiKey =
      providerId === 'deepgram' ? this.credentialManager.getApiKey() : 'local';
    if (providerId === 'deepgram' && !apiKey) {
      this.setState('error', null, this.language, SPEECH_ERROR_MESSAGES.missingApiKey);
      return { ok: false, status: this.getStatus() };
    }

    const language = requestedLanguage ?? this.getDefaultLanguage();
    const sessionId = randomUUID();
    this.lastAudioSequence = -1;
    this.transcriptSequence = 0;
    this.purpose = requestedPurpose;
    this.setState('connecting', sessionId, language, null);

    try {
      const vocabularyTerms =
        providerId === 'deepgram' ? this.getDeepgramKeyterms() : undefined;
      const vocabularyPrompt =
        providerId === 'whisper-local' ? this.getWhisperPrompt() : undefined;
      const connection = await activeProvider!.connect({
        apiKey: apiKey ?? '',
        language,
        ...(vocabularyTerms && vocabularyTerms.length > 0 ? { vocabularyTerms } : {}),
        ...(vocabularyPrompt ? { vocabularyPrompt } : {}),
        callbacks: {
          onTranscript: (event) => {
            if (this.sessionId !== sessionId) {
              return;
            }
            if (!event.text && !event.speechFinal) {
              return;
            }
            const segment: TranscriptSegment = {
              sessionId,
              sequence: this.transcriptSequence++,
              text: event.text,
              isFinal: event.isFinal,
              speechFinal: event.speechFinal,
              confidence: event.confidence,
              start: event.start,
              end: event.end,
              timestamp: new Date().toISOString(),
            };
            this.onTranscript?.(segment, this.purpose ?? requestedPurpose);
          },
          onError: (message) => {
            if (this.sessionId !== sessionId) {
              return;
            }
            this.setState('error', sessionId, language, message);
          },
          onClose: () => {
            if (this.sessionId !== sessionId) {
              return;
            }
            this.connection = null;
            if (this.state === 'listening' || this.state === 'finalizing') {
              this.setState('idle', null, language, null);
            }
          },
        },
      });

      if (this.disposed || this.sessionId !== sessionId) {
        connection.forceClose();
        return { ok: false, status: this.getStatus() };
      }

      this.connection = connection;
      this.setState('listening', sessionId, language, null);
      logger.info({ sessionId, language }, 'Deepgram transcription session started');
      return { ok: true, status: this.getStatus() };
    } catch (error) {
      const message =
        error instanceof Error ? error.message : sanitizeProviderError(error);
      this.connection = null;
      this.setState('error', null, language, message);
      logger.warn({ err: error, language }, 'Failed to start Deepgram session');
      return { ok: false, status: this.getStatus() };
    }
  }

  sendAudioChunk(sessionId: string, sequence: number, chunk: Uint8Array): boolean {
    if (
      this.state !== 'listening' ||
      !this.connection ||
      this.sessionId !== sessionId
    ) {
      return false;
    }

    if (sequence <= this.lastAudioSequence) {
      return false;
    }

    const buffered = this.connection.getBufferedBytes();
    if (buffered + chunk.byteLength > DEEPGRAM_LIMITS.maxQueueBytes) {
      logger.warn(
        { buffered, chunkBytes: chunk.byteLength },
        'Deepgram audio queue overflowed; stopping session',
      );
      this.connection.forceClose();
      this.connection = null;
      this.setState(
        'error',
        null,
        this.language,
        SPEECH_ERROR_MESSAGES.backpressureOverflow,
      );
      return false;
    }

    this.lastAudioSequence = sequence;
    return this.connection.sendAudio(chunk);
  }

  async stopSession(): Promise<SpeechSessionStatus> {
    if (!this.connection) {
      if (this.state !== 'idle') {
        this.setState('idle', null, this.language, null);
      }
      return this.getStatus();
    }

    const activeConnection = this.connection;
    const activeSessionId = this.sessionId;
    this.setState('finalizing', activeSessionId, this.language, null);

    try {
      await activeConnection.finalizeAndClose(DEEPGRAM_LIMITS.finalizeTimeoutMs);
    } catch (error) {
      logger.warn({ err: error }, 'Error finalizing Deepgram session');
      activeConnection.forceClose();
    } finally {
      if (this.connection === activeConnection) {
        this.connection = null;
      }
      if (this.sessionId === activeSessionId) {
        this.setState('idle', null, this.language, null);
      }
      logger.info({ sessionId: activeSessionId }, 'Deepgram session stopped');
    }

    return this.getStatus();
  }

  dispose(): void {
    if (this.disposed) {
      return;
    }
    this.disposed = true;
    if (this.connection) {
      this.connection.forceClose();
      this.connection = null;
    }
    this.sessionId = null;
    this.purpose = null;
    this.state = 'idle';
    this.error = null;
    this.onTranscript = undefined;
    this.onStatusChanged = undefined;
    logger.info('SpeechSessionManager disposed');
  }

  private setState(
    state: SpeechSessionState,
    sessionId: string | null,
    language: SpeechLanguage,
    error: string | null,
  ): void {
    this.state = state;
    this.sessionId = sessionId;
    if (state === 'idle' || state === 'error') {
      this.purpose = null;
    }
    this.language = language;
    this.error = error;
    this.onStatusChanged?.(this.getStatus());
  }
}
