import { describe, expect, it } from 'vitest';
import {
  buildDeepgramAuthHeaders,
  buildDeepgramListenUrl,
} from '../../src/main/services/speech/deepgram-config.js';
import { parseDeepgramMessage } from '../../src/main/services/speech/deepgram-message-parser.js';

describe('Deepgram config and message parser', () => {
  it('builds a valid live listen URL and Token auth header', () => {
    const url = new URL(buildDeepgramListenUrl('hi'));
    expect(url.protocol).toBe('wss:');
    expect(url.searchParams.get('model')).toBe('nova-3');
    expect(url.searchParams.get('encoding')).toBe('linear16');
    expect(url.searchParams.get('sample_rate')).toBe('16000');
    expect(url.searchParams.get('channels')).toBe('1');
    expect(url.searchParams.get('interim_results')).toBe('true');
    expect(url.searchParams.get('language')).toBe('hi');

    expect(buildDeepgramAuthHeaders('secret-token')).toEqual({
      Authorization: 'Token secret-token',
    });
  });

  it('parses interim and final Results messages safely', () => {
    const parsed = parseDeepgramMessage(
      JSON.stringify({
        type: 'Results',
        is_final: true,
        speech_final: false,
        start: 1.5,
        duration: 2.0,
        channel: { alternatives: [{ transcript: 'hello world', confidence: 0.98 }] },
      }),
    );

    expect(parsed.kind).toBe('results');
    if (parsed.kind === 'results') {
      expect(parsed.event.text).toBe('hello world');
      expect(parsed.event.isFinal).toBe(true);
      expect(parsed.event.speechFinal).toBe(false);
      expect(parsed.event.confidence).toBe(0.98);
      expect(parsed.event.end).toBeCloseTo(3.5);
    }
  });

  it('handles Metadata, Error, and malformed JSON without throwing', () => {
    expect(parseDeepgramMessage(JSON.stringify({ type: 'Metadata' }))).toEqual({
      kind: 'event',
      eventType: 'Metadata',
    });

    const err = parseDeepgramMessage(
      JSON.stringify({ type: 'Error', err_msg: 'Bad request' }),
    );
    expect(err).toEqual({ kind: 'error', message: 'Bad request' });

    expect(parseDeepgramMessage('not-json{')).toEqual({ kind: 'ignored' });
  });
});
