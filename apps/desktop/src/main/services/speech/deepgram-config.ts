import type { SpeechLanguage } from '@voiceflow/shared-types';

export const DEEPGRAM_LISTEN_ENDPOINT = 'wss://api.deepgram.com/v1/listen';
export const DEEPGRAM_PROJECTS_ENDPOINT = 'https://api.deepgram.com/v1/projects';

export const DEEPGRAM_AUDIO_DEFAULTS = {
  model: 'nova-3',
  encoding: 'linear16',
  sampleRate: 16000,
  channels: 1,
  endpointingMs: 300,
} as const;

export const DEEPGRAM_LIMITS = {
  maxQueueBytes: 512 * 1024, // 512 KB (~16s of 16kHz PCM16 mono)
  connectTimeoutMs: 10000,
  finalizeTimeoutMs: 2500,
} as const;

export function buildDeepgramListenUrl(
  language: SpeechLanguage,
  keyterms?: readonly string[],
): string {
  const url = new URL(DEEPGRAM_LISTEN_ENDPOINT);
  url.searchParams.set('model', DEEPGRAM_AUDIO_DEFAULTS.model);
  url.searchParams.set('encoding', DEEPGRAM_AUDIO_DEFAULTS.encoding);
  url.searchParams.set('sample_rate', String(DEEPGRAM_AUDIO_DEFAULTS.sampleRate));
  url.searchParams.set('channels', String(DEEPGRAM_AUDIO_DEFAULTS.channels));
  url.searchParams.set('interim_results', 'true');
  url.searchParams.set('punctuate', 'true');
  url.searchParams.set('smart_format', 'true');
  url.searchParams.set('endpointing', String(DEEPGRAM_AUDIO_DEFAULTS.endpointingMs));
  url.searchParams.set('vad_events', 'true');
  url.searchParams.set('language', language);
  if (keyterms && keyterms.length > 0) {
    for (const term of keyterms.slice(0, 50)) {
      const trimmed = term.trim();
      if (trimmed) {
        url.searchParams.append('keyterm', trimmed);
      }
    }
  }
  return url.toString();
}

export function buildDeepgramAuthHeaders(apiKey: string): Record<string, string> {
  return {
    Authorization: `Token ${apiKey}`,
  };
}
