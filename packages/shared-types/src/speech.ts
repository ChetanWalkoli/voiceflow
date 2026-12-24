export type SpeechLanguage = 'en' | 'hi' | 'multi';

export type SpeechSessionState =
  | 'idle'
  | 'connecting'
  | 'listening'
  | 'finalizing'
  | 'error';

export interface TranscriptSegment {
  readonly sessionId: string;
  readonly sequence: number;
  readonly text: string;
  readonly isFinal: boolean;
  readonly speechFinal: boolean;
  readonly confidence: number | null;
  readonly start: number | null;
  readonly end: number | null;
  readonly timestamp: string;
}

export interface SpeechSessionStatus {
  readonly state: SpeechSessionState;
  readonly sessionId: string | null;
  readonly language: SpeechLanguage;
  readonly error: string | null;
  readonly queuedBytes: number;
}

export interface DeepgramCredentialStatus {
  readonly configured: boolean;
  readonly encryptionAvailable: boolean;
}

export interface ValidateCredentialResult {
  readonly ok: boolean;
  readonly error: string | null;
}

export interface StartSpeechSessionRequest {
  readonly language?: SpeechLanguage | undefined;
}

export interface StartSpeechSessionResult {
  readonly ok: boolean;
  readonly status: SpeechSessionStatus;
}

export interface SendAudioChunkRequest {
  readonly sessionId: string;
  readonly sequence: number;
  readonly data: Uint8Array;
}
