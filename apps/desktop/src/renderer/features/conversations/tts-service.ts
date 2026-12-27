export interface TtsVoiceInfo {
  readonly voiceURI: string;
  readonly name: string;
  readonly lang: string;
}

export interface TtsService {
  readonly isAvailable: () => boolean;
  readonly getVoices: () => readonly TtsVoiceInfo[];
  readonly setVoice: (voiceUri: string | null) => void;
  readonly setRate: (rate: number) => void;
  readonly setPitch: (pitch: number) => void;
  readonly speak: (
    text: string,
    callbacks?: {
      readonly onStart?: () => void;
      readonly onEnd?: () => void;
      readonly onError?: () => void;
    },
  ) => boolean;
  readonly cancel: () => void;
  readonly pause: () => void;
  readonly resume: () => void;
}

/**
 * Browser-native SpeechSynthesis adapter (renderer-side only).
 * Never throws when SpeechSynthesis is unavailable or voices are missing.
 */
export class BrowserTtsService implements TtsService {
  private voiceUri: string | null = null;
  private rate = 1.0;
  private pitch = 1.0;
  private utteranceToken = 0;

  isAvailable(): boolean {
    return (
      typeof window !== 'undefined' &&
      'speechSynthesis' in window &&
      typeof window.speechSynthesis?.speak === 'function'
    );
  }

  getVoices(): readonly TtsVoiceInfo[] {
    if (!this.isAvailable()) {
      return [];
    }
    try {
      return window.speechSynthesis.getVoices().map((v) => ({
        voiceURI: v.voiceURI,
        name: v.name,
        lang: v.lang,
      }));
    } catch {
      return [];
    }
  }

  setVoice(voiceUri: string | null): void {
    this.voiceUri = voiceUri;
  }

  setRate(rate: number): void {
    this.rate = Math.min(2.0, Math.max(0.5, rate));
  }

  setPitch(pitch: number): void {
    this.pitch = Math.min(2.0, Math.max(0.5, pitch));
  }

  speak(
    text: string,
    callbacks?: {
      readonly onStart?: () => void;
      readonly onEnd?: () => void;
      readonly onError?: () => void;
    },
  ): boolean {
    const trimmed = text.trim();
    if (!trimmed || !this.isAvailable() || typeof SpeechSynthesisUtterance === 'undefined') {
      return false;
    }

    try {
      // Prevent overlapping or duplicate utterances and invalidate any stale callbacks
      const token = ++this.utteranceToken;
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(trimmed);
      utterance.rate = this.rate;
      utterance.pitch = this.pitch;

      if (this.voiceUri) {
        const match = window.speechSynthesis
          .getVoices()
          .find((v) => v.voiceURI === this.voiceUri);
        if (match) {
          utterance.voice = match;
        }
      }

      utterance.onstart = () => {
        if (this.utteranceToken === token) {
          callbacks?.onStart?.();
        }
      };
      utterance.onend = () => {
        if (this.utteranceToken === token) {
          callbacks?.onEnd?.();
        }
      };
      utterance.onerror = () => {
        if (this.utteranceToken === token) {
          callbacks?.onError?.();
        }
      };
      window.speechSynthesis.speak(utterance);
      return true;
    } catch {
      callbacks?.onError?.();
      return false;
    }
  }

  cancel(): void {
    this.utteranceToken += 1;
    if (!this.isAvailable()) {
      return;
    }
    try {
      window.speechSynthesis.cancel();
    } catch {
      // Ignore browser teardown errors
    }
  }

  pause(): void {
    if (!this.isAvailable()) {
      return;
    }
    try {
      window.speechSynthesis.pause();
    } catch {
      // Ignore
    }
  }

  resume(): void {
    if (!this.isAvailable()) {
      return;
    }
    try {
      window.speechSynthesis.resume();
    } catch {
      // Ignore
    }
  }
}
