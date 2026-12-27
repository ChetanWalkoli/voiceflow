import type { SpeechLanguage } from '@voiceflow/shared-types';

export interface ParsedTranscriptEvent {
  readonly text: string;
  readonly isFinal: boolean;
  readonly speechFinal: boolean;
  readonly confidence: number | null;
  readonly start: number | null;
  readonly end: number | null;
}

export interface SpeechProviderCallbacks {
  readonly onTranscript: (event: ParsedTranscriptEvent) => void;
  readonly onError: (message: string) => void;
  readonly onClose: (code: number, reason: string) => void;
}

export interface SpeechProviderConnectOptions {
  readonly apiKey: string;
  readonly language: SpeechLanguage;
  readonly vocabularyTerms?: readonly string[];
  readonly vocabularyPrompt?: string;
  readonly callbacks: SpeechProviderCallbacks;
}

export interface SpeechProviderConnection {
  sendAudio: (chunk: Uint8Array) => boolean;
  finalizeAndClose: (timeoutMs?: number) => Promise<void>;
  forceClose: () => void;
  isOpen: () => boolean;
  getBufferedBytes: () => number;
}

export interface SpeechProvider {
  connect: (options: SpeechProviderConnectOptions) => Promise<SpeechProviderConnection>;
}
